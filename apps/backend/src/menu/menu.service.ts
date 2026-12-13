import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type MenuItem } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MENU_CATEGORIES, type CreateMenuItemDto, type MenuCategory, type SetAvailableDto, type UpdateMenuItemDto } from './dto.js';

export const MAX_NAME = 80;
export const MAX_DESCRIPTION = 240;
export const MAX_PRICE = 100_000;
export const MAX_PREP_MINUTES = 240;
const MAX_IMAGE_URL = 1000;

type Tx = Prisma.TransactionClient;

const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

export function presentMenuItem(item: MenuItem) {
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    price: Number(item.price),
    prepMinutes: item.prepMinutes,
    category: item.category as MenuCategory,
    image: item.image,
    available: item.available,
  };
}

/** Quản lý thực đơn phòng (SCRUM-23): đọc cho khách & nhân viên; chỉnh sửa cho Quản lý & Lễ tân. */
@Injectable()
export class MenuService {
  constructor(private readonly prisma: PrismaService) {}

  /** Danh sách món sắp theo danh mục (breakfast -> local -> drinks), rồi theo mã món. */
  async list(query?: { category?: string; available?: string }) {
    const where: Prisma.MenuItemWhereInput = {};
    if (query?.category !== undefined && query.category !== '') {
      where.category = cleanCategory(query.category);
    }
    if (query?.available !== undefined && query.available !== '') {
      if (query.available !== 'true' && query.available !== 'false') {
        throw new BadRequestException('Send available: true or false.');
      }
      where.available = query.available === 'true';
    }

    const items = await this.prisma.menuItem.findMany({ where });
    return items
      .sort((a, b) => categoryRank(a.category) - categoryRank(b.category) || a.id.localeCompare(b.id, undefined, { numeric: true }))
      .map(presentMenuItem);
  }

  async get(id: string) {
    const item = await this.requireItem(id);
    return presentMenuItem(item);
  }

  async create(body: CreateMenuItemDto) {
    const data = {
      name: cleanName(body.name),
      description: cleanDescription(body.description ?? ''),
      price: cleanPrice(body.price),
      prepMinutes: cleanPrepMinutes(body.prepMinutes),
      category: cleanCategory(body.category),
      image: cleanImage(body.image),
      available: body.available ?? true,
    };

    for (let attempt = 0; ; attempt++) {
      try {
        const created = await this.prisma.$transaction(async (tx) => {
          const id = await nextMenuId(tx);
          return tx.menuItem.create({ data: { id, ...data } });
        });
        return presentMenuItem(created);
      } catch (e) {
        if (isUniqueViolation(e) && attempt < 5) continue;
        throw e;
      }
    }
  }

  async update(id: string, body: UpdateMenuItemDto) {
    const existing = await this.requireItem(id);
    const data: Prisma.MenuItemUpdateInput = {
      ...(body.name !== undefined && { name: cleanName(body.name) }),
      ...(body.description !== undefined && { description: cleanDescription(body.description) }),
      ...(body.price !== undefined && { price: cleanPrice(body.price) }),
      ...(body.prepMinutes !== undefined && { prepMinutes: cleanPrepMinutes(body.prepMinutes) }),
      ...(body.category !== undefined && { category: cleanCategory(body.category) }),
      ...(body.image !== undefined && { image: cleanImage(body.image) }),
      ...(body.available !== undefined && { available: body.available }),
    };

    const updated = await this.prisma.menuItem.update({ where: { id: existing.id }, data });
    return presentMenuItem(updated);
  }

  async setAvailable(id: string, body: SetAvailableDto) {
    const existing = await this.requireItem(id);
    const updated = await this.prisma.menuItem.update({
      where: { id: existing.id },
      data: { available: body.available },
    });
    return presentMenuItem(updated);
  }

  /**
   * Xoá món khỏi thực đơn.
   * Nếu món đã xuất hiện trong đơn cũ (RequestItem), chỉ ẩn (available = false) để không hỏng lịch sử đơn.
   */
  async remove(id: string) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.menuItem.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('Menu item not found.');

      const usedCount = await tx.requestItem.count({ where: { menuItemId: id } });
      if (usedCount > 0) {
        const updated = await tx.menuItem.update({ where: { id }, data: { available: false } });
        return { action: 'hidden' as const, item: presentMenuItem(updated) };
      }

      await tx.menuItem.delete({ where: { id } });
      return { action: 'deleted' as const, item: presentMenuItem(existing) };
    });
  }

  // ---- helpers ----

  private async requireItem(id: string) {
    const item = await this.prisma.menuItem.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Menu item not found.');
    return item;
  }
}

function categoryRank(category: string) {
  const index = MENU_CATEGORIES.indexOf(category as MenuCategory);
  return index === -1 ? MENU_CATEGORIES.length : index;
}

function cleanName(value: string) {
  const name = value.trim().replace(/\s+/g, ' ');
  if (!name) throw new BadRequestException('Enter the item name.');
  if (name.length > MAX_NAME) throw new BadRequestException(`Item name is limited to ${MAX_NAME} characters.`);
  return name;
}

function cleanDescription(value: string) {
  const description = value.trim().replace(/\s+/g, ' ');
  if (description.length > MAX_DESCRIPTION) {
    throw new BadRequestException(`Description is limited to ${MAX_DESCRIPTION} characters.`);
  }
  return description;
}

function cleanPrice(value: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new BadRequestException('Price must be greater than 0.');
  }
  const rounded = Math.round(value * 100) / 100;
  if (rounded <= 0) throw new BadRequestException('Price must be greater than 0.');
  if (rounded > MAX_PRICE) throw new BadRequestException(`Price must be at most ${MAX_PRICE}.`);
  return rounded;
}

function cleanPrepMinutes(value: number) {
  if (!Number.isInteger(value) || value < 1) {
    throw new BadRequestException('Preparation time must be a positive whole number.');
  }
  if (value > MAX_PREP_MINUTES) {
    throw new BadRequestException(`Preparation time must be at most ${MAX_PREP_MINUTES} minutes.`);
  }
  return value;
}

function cleanCategory(value: string): MenuCategory {
  if (!(MENU_CATEGORIES as readonly string[]).includes(value)) {
    throw new BadRequestException('Choose a valid category: breakfast, local, drinks.');
  }
  return value as MenuCategory;
}

function cleanImage(value: string | null | undefined) {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > MAX_IMAGE_URL) {
    throw new BadRequestException('Enter a valid image URL (http or https).');
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new BadRequestException('Enter a valid image URL (http or https).');
    }
  } catch {
    throw new BadRequestException('Enter a valid image URL (http or https).');
  }
  return trimmed;
}

/** Mã món tiếp theo: m7, m8... (không dùng lại mã nhỏ hơn mã lớn nhất hiện có). */
async function nextMenuId(tx: Tx) {
  const items = await tx.menuItem.findMany({ where: { id: { startsWith: 'm' } }, select: { id: true } });
  const max = items.reduce((m, item) => {
    const match = /^m(\d+)$/.exec(item.id);
    return Math.max(m, match ? Number(match[1]) : 0);
  }, 0);
  return `m${max + 1}`;
}
