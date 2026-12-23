import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from '../users/users.service.js';
import { TicketsService } from './tickets.service.js';
import type { AuthUser } from '../common/types.js';

@Injectable()
export class AssignmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly tickets: TicketsService,
  ) {}

  /** Ranks engineers: +100 skill matches the product category, +20 same branch, -10 per open call. */
  async suggest(ticketId: string) {
    const t = await this.prisma.serviceRequest.findUnique({
      where: { id: ticketId },
      include: { asset: { include: { product: true } } },
    });
    if (!t) throw new NotFoundException('Ticket not found');
    const category = t.asset?.product.category.toLowerCase();
    const text = `${category ?? ''} ${t.problem}`.toLowerCase();

    const engineers = await this.users.engineersWithLoad();
    return engineers
      .map((e) => {
        const skillMatch = e.skills.some((s) => text.includes(s.toLowerCase()));
        const score = (skillMatch ? 100 : 0) + (t.branchId && e.branchId === t.branchId ? 20 : 0) - e.openTickets * 10;
        return { ...e, skillMatch, score };
      })
      .sort((a, b) => b.score - a.score);
  }

  async autoAssign(ticketId: string, actor: AuthUser) {
    const [best] = await this.suggest(ticketId);
    if (!best) throw new BadRequestException('No active engineers available');
    return this.tickets.assign(
      ticketId,
      { engineerId: best.id, remarks: `Auto-assigned to ${best.name} (${best.skillMatch ? 'skill match, ' : ''}${best.openTickets} open calls)` },
      actor,
    );
  }
}
