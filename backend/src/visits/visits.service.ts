import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { pageArgs } from '../common/pagination.js';
import type { AuthUser } from '../common/types.js';
import type { Prisma } from '../generated/prisma/client.js';
import { EndVisitDto, ListVisitsQuery, StartVisitDto } from './dto/visit.dto.js';

const isManager = (u: AuthUser) => u.role === 'SUPER_ADMIN' || u.role === 'SERVICE_HEAD';

@Injectable()
export class VisitsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Starting a trip: who is being visited, why, and where the person is right now. */
  async start(dto: StartVisitDto, actor: AuthUser) {
    if (!dto.customerId && !dto.prospectName?.trim()) throw new BadRequestException('Choose the customer, or type the name of the person or company being visited');
    if (dto.customerId && !(await this.prisma.customer.findUnique({ where: { id: dto.customerId }, select: { id: true } }))) throw new NotFoundException('Customer not found');
    const out = await this.prisma.marketingVisit.findFirst({ where: { staffId: actor.id, endedAt: null } });
    if (out) throw new BadRequestException('You already have a visit in progress. End it before starting another.');
    return this.prisma.marketingVisit.create({
      data: {
        staffId: actor.id,
        customerId: dto.customerId,
        prospectName: dto.customerId ? undefined : dto.prospectName?.trim(),
        contactPerson: dto.contactPerson?.trim() || undefined,
        contactMobile: dto.contactMobile?.trim() || undefined,
        purpose: dto.purpose.trim(),
        place: dto.place?.trim() || undefined,
        startLat: dto.lat,
        startLng: dto.lng,
      },
    });
  }

  /** Ending a trip: what came of it and where the person was. A manager can also close one that was left open. */
  async end(id: string, dto: EndVisitDto, actor: AuthUser) {
    const v = await this.prisma.marketingVisit.findUnique({ where: { id } });
    if (!v) throw new NotFoundException('Visit not found');
    if (v.staffId !== actor.id && !isManager(actor)) throw new ForbiddenException('This is not your visit');
    if (v.endedAt) throw new BadRequestException('This visit has already ended');
    return this.prisma.marketingVisit.update({
      where: { id },
      data: { endedAt: new Date(), outcome: dto.outcome.trim(), nextAction: dto.nextAction?.trim() || undefined, endLat: dto.lat, endLng: dto.lng },
    });
  }

  async list(q: ListVisitsQuery, actor: AuthUser) {
    const staffId = isManager(actor) ? q.staffId : actor.id;
    const where: Prisma.MarketingVisitWhereInput = {
      ...(staffId ? { staffId } : {}),
      ...(q.status === 'active' ? { endedAt: null } : q.status === 'done' ? { endedAt: { not: null } } : {}),
      ...(q.from || q.to ? { startedAt: { gte: q.from ? new Date(q.from) : undefined, lte: q.to ? new Date(`${q.to.slice(0, 10)}T23:59:59.999`) : undefined } } : {}),
      ...(q.search
        ? {
            OR: [
              { purpose: { contains: q.search, mode: 'insensitive' } },
              { place: { contains: q.search, mode: 'insensitive' } },
              { prospectName: { contains: q.search, mode: 'insensitive' } },
              { customer: { name: { contains: q.search, mode: 'insensitive' } } },
              { staff: { name: { contains: q.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const { page, limit, skip, take } = pageArgs(q);
    const [rows, total, outNow] = await this.prisma.$transaction([
      this.prisma.marketingVisit.findMany({
        where,
        orderBy: { startedAt: 'desc' },
        skip,
        take,
        include: { staff: { select: { id: true, name: true, role: true } }, customer: { select: { id: true, name: true, mobile: true } } },
      }),
      this.prisma.marketingVisit.count({ where }),
      this.prisma.marketingVisit.count({ where: { endedAt: null, ...(staffId ? { staffId } : {}) } }),
    ]);
    const now = Date.now();
    const items = rows.map((v) => ({ ...v, minutes: Math.max(0, Math.round(((v.endedAt?.getTime() ?? now) - v.startedAt.getTime()) / 60_000)) }));
    return { items, total, page, limit, outNow };
  }

  /** The visit this person has open, if any, so the screen can offer "end visit". */
  current(actor: AuthUser) {
    return this.prisma.marketingVisit.findFirst({
      where: { staffId: actor.id, endedAt: null },
      include: { customer: { select: { id: true, name: true } } },
    });
  }
}
