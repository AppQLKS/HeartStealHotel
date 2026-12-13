import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { Prisma, RequestStatus, RequestType } from '../generated/prisma/client.js';
import type { GuestStay } from '../auth/auth.types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AMENITY_IDS, type CreateGuestRequestDto, HOUSEKEEPING_SERVICES, SLOTS } from './dto.js';

export const MAX_NOTE = 200;

type AmenityId = (typeof AMENITY_IDS)[number];
type Service = (typeof HOUSEKEEPING_SERVICES)[number];

/** Vật dụng khách được xin và số lượng mặc định mỗi lần. */
export const AMENITIES: Record<AmenityId, { name: string; qty: number }> = {
  towels: { name: 'Fresh Bath Towels', qty: 2 },
  water: { name: 'Bottled Water', qty: 2 },
  toiletries: { name: 'Toiletries Kit', qty: 1 },
};

const OPEN = [RequestStatus.PENDING, RequestStatus.IN_PROGRESS];

/** Lần tới của khung giờ theo giờ máy chủ (giờ khách sạn): hôm nay nếu chưa qua, ngược lại ngày mai. */
export function nextSlotTime(slot: string, now = new Date()) {
  const [h, m] = slot.split(':').map(Number);
  const at = new Date(now);
  at.setHours(h, m, 0, 0);
  if (at <= now) at.setDate(at.getDate() + 1);
  return at;
}

const requestInclude = {
  items: { orderBy: { id: 'asc' } },
  history: { orderBy: { id: 'asc' } },
  assignedTo: { select: { name: true } },
} satisfies Prisma.ServiceRequestInclude;

type RequestWithDetails = Prisma.ServiceRequestGetPayload<{ include: typeof requestInclude }>;

/** Yêu cầu trả cho app khách: chỉ tên nhân viên, không lộ thông tin nội bộ. */
export function presentGuestRequest(r: RequestWithDetails) {
  return {
    id: r.id,
    type: r.type,
    title: r.title,
    note: r.note,
    status: r.status,
    scheduledFor: r.scheduledFor?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    completedAt: r.completedAt?.toISOString() ?? null,
    assignee: r.assignedTo?.name ?? null,
    items: r.items.map((i) => ({ name: i.name, qty: i.qty, amenity: i.amenity, price: i.price === null ? null : Number(i.price) })),
    history: r.history.map((h) => ({ status: h.status, at: h.at.toISOString() })),
  };
}

@Injectable()
export class GuestRequestsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Lịch sử yêu cầu của lượt lưu trú hiện tại (mới nhất trước), không gồm của khách trước ở cùng phòng. */
  async list(stay: GuestStay) {
    const requests = await this.prisma.serviceRequest.findMany({
      where: { stayId: stay.id },
      include: requestInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return requests.map(presentGuestRequest);
  }

  async create(stay: GuestStay, body: CreateGuestRequestDto) {
    const type = body?.type;
    if (type === RequestType.HOUSEKEEPING) return this.createHousekeeping(stay, body);
    throw new BadRequestException(`Unsupported request type: ${String(type)}`);
  }

  /**
   * Dọn phòng và/hoặc xin vật dụng (SCRUM-25):
   *  - có service (dọn ngay / hẹn giờ) -> yêu cầu HOUSEKEEPING, kèm vật dụng nếu có
   *  - chỉ xin vật dụng -> yêu cầu AMENITY
   * Cả hai đều vào hàng chờ của bộ phận Buồng phòng.
   */
  private async createHousekeeping(stay: GuestStay, body: CreateGuestRequestDto) {
    const service = body.service ?? null;
    if (service !== null && !HOUSEKEEPING_SERVICES.includes(service as Service)) {
      throw new BadRequestException(`Unknown housekeeping service: ${String(service)}`);
    }
    const slot = body.slot;
    if (service === 'scheduled' && !SLOTS.includes(slot as (typeof SLOTS)[number])) {
      throw new BadRequestException(`Pick one of these times: ${SLOTS.join(', ')}.`);
    }
    const amenities = body.amenities ?? [];
    if (!Array.isArray(amenities)) throw new BadRequestException('Amenities must be a list.');
    const extras = [...new Set(amenities)];
    const unknown = extras.find((a) => !(AMENITY_IDS as readonly unknown[]).includes(a));
    if (unknown !== undefined) throw new BadRequestException(`Unknown amenity: ${String(unknown)}`);
    if (!service && extras.length === 0) throw new BadRequestException('Choose a cleaning option or at least one amenity.');

    if (body.note !== undefined && body.note !== null && typeof body.note !== 'string') {
      throw new BadRequestException('Note must be text.');
    }
    const note = (body.note ?? '').trim();
    if (note.length > MAX_NOTE) throw new BadRequestException(`Notes are limited to ${MAX_NOTE} characters.`);

    const items = [
      ...(service ? [{ name: 'Full room tidying & bed making', qty: 1 }] : []),
      ...extras.map((a) => ({ ...AMENITIES[a as AmenityId], amenity: a })),
    ];
    const title = service === 'clean_now' ? 'Clean Room Now' : service === 'scheduled' ? `Scheduled Cleaning · ${slot}` : 'Amenity Request';

    // Tạo từng bảng tuần tự: tạo lồng nhiều quan hệ trong transaction khiến adapter pg chạy song song trên một kết nối
    const id = await this.prisma.$transaction(async (tx) => {
      if (service) {
        // Khoá lượt lưu trú: hai lần bấm gửi cùng lúc không tạo ra hai yêu cầu dọn
        await tx.$queryRaw`SELECT id FROM stays WHERE id = ${stay.id} FOR UPDATE`;
        const open = await tx.serviceRequest.findFirst({
          where: { stayId: stay.id, type: RequestType.HOUSEKEEPING, status: { in: OPEN } },
          select: { id: true },
        });
        if (open) throw new ConflictException(`Cleaning is already on its way (#${open.id}).`);
      }
      const created = await tx.serviceRequest.create({
        data: {
          roomNumber: stay.roomNumber,
          stayId: stay.id,
          type: service ? RequestType.HOUSEKEEPING : RequestType.AMENITY,
          title,
          note: note || null,
          scheduledFor: service === 'scheduled' ? nextSlotTime(slot!) : null,
        },
        select: { id: true },
      });
      await tx.requestItem.createMany({ data: items.map((i) => ({ ...i, requestId: created.id })) });
      await tx.requestHistory.create({ data: { requestId: created.id, status: RequestStatus.PENDING } });
      return created.id;
    });
    const request = await this.prisma.serviceRequest.findUniqueOrThrow({ where: { id }, include: requestInclude });

    const etaMinutes = request.scheduledFor ? null : request.type === RequestType.HOUSEKEEPING ? 20 : 10;
    return { ...presentGuestRequest(request), etaMinutes };
  }
}
