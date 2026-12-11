import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { presentStaff } from '../auth/presenters.js';
import { hashPassword } from '../common/passwords.js';
import { Department, Prisma, RequestStatus, type Staff } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateStaffDto, ResetPasswordDto, SetActiveDto, UpdateStaffDto } from './dto.js';

export const DEPARTMENT_ORDER: Department[] = [Department.RECEPTION, Department.KITCHEN, Department.HOUSEKEEPING, Department.MANAGER];
const PREFIX: Record<Department, string> = { RECEPTION: 'RC', KITCHEN: 'KT', HOUSEKEEPING: 'HK', MANAGER: 'MG' };
export const MIN_PASSWORD = 8;
const MAX_NAME = 80;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Tx = Prisma.TransactionClient;

/** Quản lý tài khoản nhân viên (chỉ quản lý gọi). */
@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async list() {
    const [staff, tasks] = await Promise.all([
      this.prisma.staff.findMany(),
      this.prisma.serviceRequest.groupBy({ by: ['assignedToId'], where: { status: RequestStatus.IN_PROGRESS }, _count: true }),
    ]);
    const counts = new Map(tasks.map((t) => [t.assignedToId, t._count]));
    return staff
      .sort((a, b) => DEPARTMENT_ORDER.indexOf(a.department) - DEPARTMENT_ORDER.indexOf(b.department) || a.id.localeCompare(b.id))
      .map((s) => ({ ...presentStaff(s), activeTasks: counts.get(s.id) ?? 0 }));
  }

  async create(body: CreateStaffDto) {
    const name = cleanName(body.name);
    const email = await this.cleanEmail(body.email);
    const passwordHash = hashPassword(cleanPassword(body.password));
    const staff = await this.prisma.$transaction(async (tx) => {
      const id = await nextStaffId(tx, body.department);
      return tx.staff.create({ data: { id, name, email, department: body.department, passwordHash } });
    });
    return this.present(staff);
  }

  /** Sửa tên / email / bộ phận. Không tự đổi bộ phận của chính mình. */
  async update(id: string, body: UpdateStaffDto, actor: Staff) {
    const staff = await this.requireMember(id);
    const next = {
      name: body.name === undefined ? staff.name : cleanName(body.name),
      email: body.email === undefined ? staff.email : await this.cleanEmail(body.email, staff.id),
      department: body.department ?? staff.department,
    };
    const updated = await this.prisma.$transaction(async (tx) => {
      if (next.department !== staff.department) {
        if (staff.id === actor.id) throw new ConflictException('You cannot change your own department.');
        await assertKeepsAManager(tx, staff, { department: next.department });
        await releaseTasksOf(tx, staff.id, actor.id, 'Moved to another department');
      }
      return tx.staff.update({
        where: { id: staff.id },
        // Đổi bộ phận -> token cũ (mang bộ phận cũ) hết hiệu lực
        data: { ...next, ...(next.department !== staff.department && { tokenVersion: { increment: 1 } }) },
      });
    });
    return this.present(updated);
  }

  /** Đặt lại mật khẩu: mọi thiết bị của người đó bị đăng xuất. */
  async resetPassword(id: string, body: ResetPasswordDto) {
    const staff = await this.requireMember(id);
    const updated = await this.prisma.staff.update({
      where: { id: staff.id },
      data: { passwordHash: hashPassword(cleanPassword(body.password)), tokenVersion: { increment: 1 } },
    });
    return this.present(updated);
  }

  /** Khoá / mở khoá. Khoá thì đăng xuất ngay và trả việc đang làm về hàng chờ. */
  async setActive(id: string, body: SetActiveDto, actor: Staff) {
    const staff = await this.requireMember(id);
    const updated = await this.prisma.$transaction(async (tx) => {
      if (!body.active) {
        if (staff.id === actor.id) throw new ConflictException('You cannot deactivate your own account.');
        await assertKeepsAManager(tx, staff, { active: false });
        await releaseTasksOf(tx, staff.id, actor.id, 'Staff account deactivated');
      }
      return tx.staff.update({
        where: { id: staff.id },
        data: { active: body.active, ...(!body.active && { tokenVersion: { increment: 1 } }) },
      });
    });
    return this.present(updated);
  }

  // ---- helpers ----

  private async present(staff: Staff) {
    const activeTasks = await this.prisma.serviceRequest.count({ where: { assignedToId: staff.id, status: RequestStatus.IN_PROGRESS } });
    return { ...presentStaff(staff), activeTasks };
  }

  private async requireMember(id: string) {
    const staff = await this.prisma.staff.findUnique({ where: { id: id.toUpperCase() } });
    if (!staff) throw new NotFoundException('Staff member not found.');
    return staff;
  }

  private async cleanEmail(value: string, exceptId?: string) {
    const email = value.trim().toLowerCase();
    if (!EMAIL_RE.test(email) || email.length > 120) throw new BadRequestException('Enter a valid email address.');
    const taken = await this.prisma.staff.findFirst({ where: { email: { equals: email, mode: 'insensitive' }, NOT: { id: exceptId } } });
    if (taken) throw new ConflictException('This email is already used by another staff member.');
    return email;
  }
}

function cleanName(value: string) {
  const name = value.trim().replace(/\s+/g, ' ');
  if (!name) throw new BadRequestException('Enter the staff member’s name.');
  if (name.length > MAX_NAME) throw new BadRequestException(`Name is limited to ${MAX_NAME} characters.`);
  return name;
}

function cleanPassword(password: string) {
  if (password.length < MIN_PASSWORD || password.length > 128) {
    throw new BadRequestException(`Password must be at least ${MIN_PASSWORD} characters.`);
  }
  return password;
}

/** Mã tiếp theo theo bộ phận: HK-06, RC-02... (không dùng lại mã cũ). */
async function nextStaffId(tx: Tx, department: Department) {
  const prefix = PREFIX[department];
  const ids = await tx.staff.findMany({ where: { id: { startsWith: `${prefix}-` } }, select: { id: true } });
  const max = ids.reduce((m, s) => Math.max(m, Number(s.id.slice(prefix.length + 1)) || 0), 0);
  return `${prefix}-${String(max + 1).padStart(2, '0')}`;
}

/** Luôn còn ít nhất một quản lý đang hoạt động, để không ai bị khoá ngoài trang quản lý. */
async function assertKeepsAManager(tx: Tx, target: Staff, change: { department?: Department; active?: boolean }) {
  const department = change.department ?? target.department;
  const active = change.active ?? target.active;
  const losesManager = target.department === Department.MANAGER && target.active && !(department === Department.MANAGER && active);
  if (!losesManager) return;
  const others = await tx.staff.count({ where: { id: { not: target.id }, department: Department.MANAGER, active: true } });
  if (others === 0) throw new ConflictException('At least one active manager is required.');
}

/** Trả các việc đang làm của nhân viên về hàng chờ, có ghi lịch sử. */
async function releaseTasksOf(tx: Tx, staffId: string, byId: string, reason: string) {
  const tasks = await tx.serviceRequest.findMany({ where: { assignedToId: staffId, status: RequestStatus.IN_PROGRESS }, select: { id: true } });
  for (const { id } of tasks) {
    await tx.serviceRequest.update({
      where: { id },
      data: { status: RequestStatus.PENDING, assignedToId: null, claimedAt: null, history: { create: { status: RequestStatus.PENDING, byId, reason } } },
    });
  }
  // TODO(feature/realtime-push): phát sự kiện Socket.IO cho các yêu cầu vừa trả về hàng chờ
  return tasks.map((t) => t.id);
}
