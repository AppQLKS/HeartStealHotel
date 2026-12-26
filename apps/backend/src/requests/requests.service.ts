import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Department, Prisma, RequestStatus, RequestType, RoomStatus, type Staff } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TrackingGateway } from './tracking.gateway.js';
import type { UpdateRequestStatusDto } from './dto.js';

export const MAX_REASON = 200;

const KITCHEN_TYPES: RequestType[] = [RequestType.FOOD];
const HOUSEKEEPING_TYPES: RequestType[] = [RequestType.HOUSEKEEPING, RequestType.AMENITY];
const SUPERVISORS: Department[] = [Department.RECEPTION, Department.MANAGER];
const ALL_STATUSES = Object.values(RequestStatus);

const requestInclude = {
  items: { orderBy: { id: 'asc' } },
  history: {
    orderBy: { id: 'asc' },
    include: { by: { select: { id: true, name: true } } },
  },
  assignedTo: { select: { id: true, name: true, department: true } },
} satisfies Prisma.ServiceRequestInclude;

type RequestWithDetails = Prisma.ServiceRequestGetPayload<{ include: typeof requestInclude }>;

export function departmentForType(type: RequestType): Department {
  return type === RequestType.FOOD ? Department.KITCHEN : Department.HOUSEKEEPING;
}

function isSupervisor(department: Department) {
  return SUPERVISORS.includes(department);
}

function canAccessType(actor: Staff, type: RequestType) {
  return isSupervisor(actor.department) || actor.department === departmentForType(type);
}

function typesForDepartment(department: Department): RequestType[] {
  if (department === Department.KITCHEN) return KITCHEN_TYPES;
  if (department === Department.HOUSEKEEPING) return HOUSEKEEPING_TYPES;
  return [...KITCHEN_TYPES, ...HOUSEKEEPING_TYPES];
}

export function presentStaffRequest(r: RequestWithDetails) {
  return {
    id: r.id,
    roomNumber: r.roomNumber,
    type: r.type,
    department: departmentForType(r.type),
    kind: r.kind,
    title: r.title,
    note: r.note,
    status: r.status,
    assignedTo: r.assignedTo
      ? { id: r.assignedTo.id, name: r.assignedTo.name, department: r.assignedTo.department }
      : null,
    scheduledFor: r.scheduledFor?.toISOString() ?? null,
    claimedAt: r.claimedAt?.toISOString() ?? null,
    completedAt: r.completedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    items: r.items.map((i) => ({
      id: i.id,
      menuItemId: i.menuItemId,
      amenity: i.amenity,
      name: i.name,
      qty: i.qty,
      price: i.price === null ? null : Number(i.price),
    })),
    history: r.history.map((h) => ({
      status: h.status,
      at: h.at.toISOString(),
      by: h.by ? { id: h.by.id, name: h.by.name } : null,
      reason: h.reason,
    })),
  };
}

/** Hàng chờ yêu cầu dịch vụ cho Bếp, Buồng phòng, Lễ tân và Quản lý (SCRUM-26). */
@Injectable()
export class RequestsService {
  constructor(private readonly prisma: PrismaService, private readonly tracking: TrackingGateway) {}

  /**
   * Danh sách yêu cầu lọc theo quyền bộ phận:
   *  - KITCHEN -> chỉ FOOD
   *  - HOUSEKEEPING -> HOUSEKEEPING & AMENITY
   *  - RECEPTION / MANAGER -> tất cả (có thể lọc thêm theo department)
   */
  async list(actor: Staff, query?: { status?: string; department?: string; room?: string }) {
    let allowedTypes = typesForDepartment(actor.department);

    if (query?.department !== undefined && query.department !== '') {
      const dept = query.department.toUpperCase();
      if (dept !== Department.KITCHEN && dept !== Department.HOUSEKEEPING) {
        throw new BadRequestException('Invalid department filter.');
      }
      const requestedTypes = typesForDepartment(dept);
      allowedTypes = allowedTypes.filter((t) => requestedTypes.includes(t));
    }

    const where: Prisma.ServiceRequestWhereInput = { type: { in: allowedTypes } };

    if (query?.status !== undefined && query.status !== '') {
      const status = query.status.toUpperCase() as RequestStatus;
      if (!ALL_STATUSES.includes(status)) {
        throw new BadRequestException('Invalid request status.');
      }
      where.status = status;
    }

    if (query?.room !== undefined && query.room.trim() !== '') {
      where.roomNumber = query.room.trim();
    }

    if (allowedTypes.length === 0) return [];

    const rows = await this.prisma.serviceRequest.findMany({
      where,
      include: requestInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map(presentStaffRequest);
  }

  async get(rawId: string, actor: Staff) {
    const id = parseRequestId(rawId);
    const request = await this.prisma.serviceRequest.findUnique({ where: { id }, include: requestInclude });
    if (!request) throw new NotFoundException('Request not found.');
    assertCanHandle(actor, request.type);
    return presentStaffRequest(request);
  }

  /**
   * Nhận xử lý (Claim): chỉ thành công khi yêu cầu đang PENDING.
   * Dùng updateMany có điều kiện status=PENDING để chống hai nhân viên nhận trùng; người đến sau nhận 409.
   */
  async claim(rawId: string, actor: Staff) {
    const id = parseRequestId(rawId);
    const now = new Date();

    const event = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.serviceRequest.findUnique({
        where: { id },
        include: { assignedTo: { select: { id: true, name: true } } },
      });
      if (!existing) throw new NotFoundException('Request not found.');
      assertCanHandle(actor, existing.type);

      const claimed = await tx.serviceRequest.updateMany({
        where: { id, status: RequestStatus.PENDING },
        data: { status: RequestStatus.IN_PROGRESS, assignedToId: actor.id, claimedAt: now },
      });

      if (claimed.count === 0) {
        const latest = await tx.serviceRequest.findUnique({
          where: { id },
          include: { assignedTo: { select: { id: true, name: true } } },
        });
        throw alreadyTaken(latest ?? existing);
      }

      return tx.requestHistory.create({
        data: { requestId: id, status: RequestStatus.IN_PROGRESS, at: now, byId: actor.id },
      });
    });

    await this.tracking.publish(event);
    return this.loadPresented(id);
  }

  /**
   * Cập nhật trạng thái yêu cầu:
   *  - COMPLETED: chỉ người đã nhận việc hoặc quản lý (khi đang IN_PROGRESS).
   *    Nếu là dọn sau trả phòng (kind='turnover'), phòng tự chuyển từ CLEANING về VACANT.
   *  - PENDING: trả việc về hàng chờ (chỉ người đã nhận việc hoặc quản lý, khi đang IN_PROGRESS).
   *  - CANCELLED: chỉ Lễ tân hoặc Quản lý (khi đang PENDING hoặc IN_PROGRESS).
   */
  async updateStatus(rawId: string, body: UpdateRequestStatusDto, actor: Staff) {
    const id = parseRequestId(rawId);
    const reason = cleanReason(body.reason);
    const now = new Date();

    const event = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.serviceRequest.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('Request not found.');

      const isOwner = existing.assignedToId === actor.id;
      const isManager = actor.department === Department.MANAGER;

      if (body.status === RequestStatus.COMPLETED) {
        assertCanHandle(actor, existing.type);
        if (existing.status !== RequestStatus.IN_PROGRESS) {
          throw new ConflictException('Only a task in progress can be completed.');
        }
        if (!isOwner && !isManager) {
          throw new ForbiddenException('Only the assigned staff member can complete this task.');
        }
        const updated = await tx.serviceRequest.updateMany({
          where: { id, status: RequestStatus.IN_PROGRESS },
          data: { status: RequestStatus.COMPLETED, completedAt: now },
        });
        if (updated.count === 0) {
          throw new ConflictException('Only a task in progress can be completed.');
        }
        const history = await tx.requestHistory.create({
          data: { requestId: id, status: RequestStatus.COMPLETED, at: now, byId: actor.id, reason: reason || null },
        });

        // Dọn phòng sau trả phòng (turnover) xong -> đổi phòng từ CLEANING về VACANT
        if (existing.kind === 'turnover') {
          await tx.room.updateMany({
            where: { number: existing.roomNumber, status: RoomStatus.CLEANING },
            data: { status: RoomStatus.VACANT },
          });
        }
        return history;
      }

      if (body.status === RequestStatus.PENDING) {
        assertCanHandle(actor, existing.type);
        if (existing.status !== RequestStatus.IN_PROGRESS) {
          throw new ConflictException('Only a task in progress can be released.');
        }
        if (!isOwner && !isManager) {
          throw new ForbiddenException('Only the assigned staff member can release this task.');
        }
        const updated = await tx.serviceRequest.updateMany({
          where: { id, status: RequestStatus.IN_PROGRESS },
          data: { status: RequestStatus.PENDING, assignedToId: null, claimedAt: null },
        });
        if (updated.count === 0) {
          throw new ConflictException('Only a task in progress can be released.');
        }
        const history = await tx.requestHistory.create({
          data: { requestId: id, status: RequestStatus.PENDING, at: now, byId: actor.id, reason: reason || null },
        });
        return history;
      }

      if (body.status === RequestStatus.CANCELLED) {
        if (!isSupervisor(actor.department)) {
          throw new ForbiddenException('Only reception or a manager can cancel a request.');
        }
        if (existing.status !== RequestStatus.PENDING && existing.status !== RequestStatus.IN_PROGRESS) {
          throw new ConflictException('Only an open request can be cancelled.');
        }
        const updated = await tx.serviceRequest.updateMany({
          where: { id, status: { in: [RequestStatus.PENDING, RequestStatus.IN_PROGRESS] } },
          data: { status: RequestStatus.CANCELLED },
        });
        if (updated.count === 0) {
          throw new ConflictException('Only an open request can be cancelled.');
        }
        const history = await tx.requestHistory.create({
          data: { requestId: id, status: RequestStatus.CANCELLED, at: now, byId: actor.id, reason: reason || null },
        });
        return history;
      }

      throw new BadRequestException('Invalid request status.');
    });

    await this.tracking.publish(event);
    return this.loadPresented(id);
  }

  private async loadPresented(id: number) {
    const request = await this.prisma.serviceRequest.findUniqueOrThrow({ where: { id }, include: requestInclude });
    return presentStaffRequest(request);
  }
}

function parseRequestId(raw: string) {
  if (!/^\d+$/.test(raw)) throw new NotFoundException('Request not found.');
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id < 1) throw new NotFoundException('Request not found.');
  return id;
}

function assertCanHandle(actor: Staff, type: RequestType) {
  if (!canAccessType(actor, type)) {
    const dept = departmentForType(type) === Department.KITCHEN ? 'kitchen' : 'housekeeping';
    throw new ForbiddenException(`This is a ${dept} task.`);
  }
}

function alreadyTaken(request: { status: RequestStatus; assignedTo?: { id: string; name: string } | null }) {
  if (request.status === RequestStatus.IN_PROGRESS && request.assignedTo) {
    return new ConflictException(`Already claimed by ${request.assignedTo.name}.`);
  }
  return new ConflictException(`This request is already ${request.status.toLowerCase().replace('_', ' ')}.`);
}

function cleanReason(value?: string) {
  if (value === undefined || value === null) return '';
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (trimmed.length > MAX_REASON) {
    throw new BadRequestException(`Reason is limited to ${MAX_REASON} characters.`);
  }
  return trimmed;
}
