import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { formatCode, isoDate } from '../auth/presenters.js';
import { Department, Prisma, RequestStatus, RequestType, RoomStatus, type Room, type Staff, type Stay } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CheckInDto } from './dto.js';

export const MAX_GUESTS = 6;
export const MAX_NIGHTS = 60;
const MAX_NAME = 80;
/** Bỏ 0/O, 1/I dễ nhầm khi khách gõ mã. */
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateAccessCode() {
  return Array.from(randomBytes(6), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
}

/** Ngày theo giờ máy chủ (giờ khách sạn), dạng YYYY-MM-DD. */
const localDate = (d = new Date()) => d.toLocaleDateString('en-CA');
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
/** Cột @db.Date lưu nửa đêm UTC của ngày đó. */
const dateColumn = (date: string) => new Date(`${date}T00:00:00Z`);

const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

@Injectable()
export class RoomsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Lưới phòng: trạng thái + lượt lưu trú đang mở, không kèm mã phòng. */
  async list() {
    const rooms = await this.prisma.room.findMany({ include: { stays: { where: { active: true } } } });
    return rooms
      .sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }))
      .map((room) => this.present(room, room.stays[0] ?? null, false));
  }

  /** Chi tiết phòng; mã phòng chỉ trả cho Lễ tân / Quản lý. */
  async get(number: string, actor: Staff) {
    const room = await this.requireRoom(number);
    const stay = await this.prisma.stay.findFirst({ where: { roomNumber: room.number, active: true } });
    return this.present(room, stay, this.canSeeCode(actor));
  }

  /**
   * Nhận phòng:
   *  1. Phòng phải đang Trống và chưa có lượt lưu trú mở
   *  2. Tạo lượt lưu trú mới, sinh mã phòng 6 ký tự không trùng với phòng nào đang có khách
   *  3. Phòng chuyển sang Có khách
   */
  async checkIn(number: string, body: CheckInDto, actor: Staff) {
    const guestName = String(body.guestName ?? '').trim().replace(/\s+/g, ' ');
    if (!guestName) throw new BadRequestException('Enter the guest name.');
    if (guestName.length > MAX_NAME) throw new BadRequestException(`Guest name is limited to ${MAX_NAME} characters.`);
    if (!Number.isInteger(body.guests) || body.guests < 1 || body.guests > MAX_GUESTS) {
      throw new BadRequestException(`Number of guests must be from 1 to ${MAX_GUESTS}.`);
    }
    const today = localDate();
    const checkOut = String(body.checkOut ?? '');
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(checkOut) && addDays(checkOut, 0) === checkOut;
    if (!valid || checkOut <= today || checkOut > addDays(today, MAX_NIGHTS)) {
      throw new BadRequestException(`Choose a check-out date from tomorrow up to ${MAX_NIGHTS} nights.`);
    }

    for (let attempt = 0; ; attempt++) {
      try {
        const stay = await this.prisma.$transaction(async (tx) => {
          const room = await tx.room.findUnique({ where: { number } });
          if (!room) throw new NotFoundException('Room not found');
          // Chỉ đổi trạng thái khi phòng còn Trống: chặn hai lễ tân check-in cùng lúc
          const claimed = await tx.room.updateMany({ where: { number, status: RoomStatus.VACANT }, data: { status: RoomStatus.OCCUPIED } });
          if (!claimed.count) {
            throw new ConflictException(
              room.status === RoomStatus.CLEANING ? `Room ${number} still needs cleaning.` : `Room ${number} is already occupied.`,
            );
          }
          return tx.stay.create({
            data: {
              roomNumber: number,
              guestName,
              guests: body.guests,
              checkIn: dateColumn(today),
              checkOut: dateColumn(checkOut),
              accessCode: generateAccessCode(),
              checkedInById: actor.id,
            },
            include: { room: true },
          });
        });
        return this.present(stay.room, stay, true);
      } catch (e) {
        if (isUniqueViolation(e) && attempt < 5) continue; // mã trùng (rất hiếm) -> sinh mã khác
        throw e;
      }
    }
  }

  /** Đổi mã phòng (khách báo lộ mã): mọi thiết bị khách đang đăng nhập bằng mã cũ bị đăng xuất. */
  async rotateCode(number: string) {
    await this.requireRoom(number);
    const stay = await this.prisma.stay.findFirst({ where: { roomNumber: number, active: true } });
    if (!stay) throw new NotFoundException('No active stay in this room.');
    for (let attempt = 0; ; attempt++) {
      try {
        const [updated] = await this.prisma.$transaction([
          this.prisma.stay.update({
            where: { id: stay.id, active: true },
            data: { accessCode: generateAccessCode(), codeVersion: { increment: 1 } },
          }),
          this.prisma.pushDevice.deleteMany({ where: { stayId: stay.id } }),
        ]);
        return { accessCode: formatCode(updated.accessCode!) };
      } catch (e) {
        if (isUniqueViolation(e) && attempt < 5) continue;
        throw e;
      }
    }
  }

  /**
   * Trả phòng (SCRUM-48), chạy trong một transaction:
   *  1. Đóng lượt lưu trú, xoá mã phòng -> mã cũ không đăng nhập được, mọi token khách hết hiệu lực
   *  2. Huỷ các yêu cầu còn mở của lượt lưu trú này
   *  3. Phòng chuyển sang Cần dọn và tạo việc dọn phòng (turnover) cho buồng phòng
   * Hoá đơn (folio) do SCRUM-33 làm.
   */
  async checkOut(number: string, actor: Staff) {
    await this.requireRoom(number);
    const at = new Date();
    return this.prisma.$transaction(async (tx) => {
      const stay = await tx.stay.findFirst({ where: { roomNumber: number, active: true } });
      if (!stay) throw new NotFoundException('No active stay in this room.');
      // Chỉ đóng khi lượt còn mở: chặn hai lễ tân trả phòng cùng lúc
      const closed = await tx.stay.updateMany({
        where: { id: stay.id, active: true },
        data: { active: false, accessCode: null, checkoutRequested: false, checkedOutAt: at, checkedOutById: actor.id },
      });
      if (!closed.count) throw new NotFoundException('No active stay in this room.');
      await tx.pushDevice.deleteMany({ where: { stayId: stay.id } });

      const open = await tx.serviceRequest.findMany({
        where: { stayId: stay.id, status: { in: [RequestStatus.PENDING, RequestStatus.IN_PROGRESS] } },
        select: { id: true },
      });
      if (open.length) {
        await tx.serviceRequest.updateMany({ where: { id: { in: open.map((r) => r.id) } }, data: { status: RequestStatus.CANCELLED } });
        await tx.requestHistory.createMany({
          data: open.map((r) => ({ requestId: r.id, status: RequestStatus.CANCELLED, at, byId: actor.id, reason: 'Guest checked out' })),
        });
      }

      await tx.room.update({ where: { number }, data: { status: RoomStatus.CLEANING } });
      const turnover = await tx.serviceRequest.create({
        data: {
          roomNumber: number,
          stayId: stay.id,
          type: RequestType.HOUSEKEEPING,
          kind: 'turnover',
          title: 'Turnover clean',
          note: `Checked out by ${actor.name}`,
          items: { create: [{ name: 'Full Linen & Bath Reset', qty: 1 }] },
          history: { create: { status: RequestStatus.PENDING, at } },
        },
      });

      return {
        number,
        status: RoomStatus.CLEANING,
        guestName: stay.guestName,
        checkedOutAt: at.toISOString(),
        cancelledRequests: open.length,
        turnoverRequestId: turnover.id,
      };
    });
  }

  private canSeeCode(actor: Staff) {
    return actor.department === Department.RECEPTION || actor.department === Department.MANAGER;
  }

  private async requireRoom(number: string) {
    const room = await this.prisma.room.findUnique({ where: { number } });
    if (!room) throw new NotFoundException('Room not found');
    return room;
  }

  private present(room: Room, stay: Stay | null, withCode: boolean) {
    return {
      number: room.number,
      floor: room.floor,
      type: room.type,
      status: room.status,
      stay: stay && {
        id: stay.id,
        guestName: stay.guestName,
        guests: stay.guests,
        checkIn: isoDate(stay.checkIn),
        checkOut: isoDate(stay.checkOut),
        checkoutRequested: stay.checkoutRequested,
        ...(withCode && stay.accessCode ? { accessCode: formatCode(stay.accessCode) } : {}),
      },
    };
  }
}
