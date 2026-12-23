import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { TicketPriority } from '../generated/prisma/client.js';

export const PRIORITIES: TicketPriority[] = ['URGENT', 'HIGH', 'MEDIUM', 'LOW'];
/** Used until the admin sets their own. */
export const DEFAULT_SLA_HOURS: Record<TicketPriority, number> = { URGENT: 4, HIGH: 8, MEDIUM: 24, LOW: 48 };
const OPEN = ['NEW', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'];

@Injectable()
export class SlaService {
  constructor(private readonly prisma: PrismaService) {}

  /** Hours allowed for each priority, in priority order. */
  async policy() {
    const rows = await this.prisma.slaPolicy.findMany();
    return PRIORITIES.map((priority) => ({ priority, hours: rows.find((r) => r.priority === priority)?.hours ?? DEFAULT_SLA_HOURS[priority] }));
  }

  async hoursFor(priority: TicketPriority) {
    const row = await this.prisma.slaPolicy.findUnique({ where: { priority } });
    return row?.hours ?? DEFAULT_SLA_HOURS[priority];
  }

  /**
   * Saves the hours. With `applyToOpen`, requests that are still open get their due time recalculated
   * from when they were raised; otherwise the new hours apply only to requests raised from now on.
   */
  async update(items: { priority: TicketPriority; hours: number }[], applyToOpen: boolean) {
    await this.prisma.$transaction(async (tx) => {
      for (const i of items) {
        await tx.slaPolicy.upsert({ where: { priority: i.priority }, update: { hours: i.hours }, create: { priority: i.priority, hours: i.hours } });
        if (applyToOpen) {
          await tx.$executeRaw`UPDATE "ServiceRequest" SET "slaDueAt" = "createdAt" + (${i.hours} * interval '1 hour')
            WHERE priority = ${i.priority}::"TicketPriority" AND status::text = ANY(${OPEN})`;
        }
      }
    });
    return this.policy();
  }
}
