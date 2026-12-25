import { Controller, Get, Query, BadRequestException } from '@nestjs/common';
import { StaffAuth } from './auth/decorators.js';
import { Department } from './generated/prisma/client.js';
import { PrismaService } from './prisma/prisma.service.js';

@Controller()
export class ReportsController {
  constructor(private readonly db: PrismaService) {}
  @StaffAuth(Department.MANAGER)
  @Get('reports/services')
  async report(@Query('date') date: string, @Query('days') days: string) {
    const start = Date.parse(date + 'T00:00:00Z');
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(start) ||
      new Date(start).toISOString().slice(0, 10) !== date ||
      !['1', '7'].includes(days)
    )
      throw new BadRequestException('Invalid range');
    const from = start - 7 * 3600000;
    const rows = await this.db.serviceRequest.findMany({
      where: { createdAt: { gte: new Date(from), lt: new Date(from + Number(days) * 86400000) } },
      select: {
        type: true,
        status: true,
        createdAt: true,
        claimedAt: true,
        completedAt: true,
        items: { select: { price: true, qty: true } },
      },
    });
    return ['KITCHEN', 'HOUSEKEEPING'].map((department) => {
      const group = rows.filter((r) => (r.type === 'FOOD') === (department === 'KITCHEN'));
      const average = (field: 'claimedAt' | 'completedAt') => {
        const elapsed = group.flatMap((r) => (r[field] ? [r[field].getTime() - r.createdAt.getTime()] : []));
        return elapsed.length ? Math.round(elapsed.reduce((a, b) => a + b, 0) / elapsed.length / 600) / 100 : null;
      };
      return {
        department,
        count: group.length,
        cleaning: group.filter((r) => r.type === 'HOUSEKEEPING').length,
        revenue:
          group.reduce(
            (total, r) =>
              r.status !== 'COMPLETED'
                ? total
                : total + r.items.reduce((s, i) => s + Math.round(Number(i.price) * 100) * i.qty, 0),
            0,
          ) / 100,
        responseMinutes: average('claimedAt'),
        completionMinutes: average('completedAt'),
      };
    });
  }
}
