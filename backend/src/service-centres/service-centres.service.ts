import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { pageArgs } from '../common/pagination.js';
import type { AuthUser } from '../common/types.js';
import type { Prisma, RepairStatus } from '../generated/prisma/client.js';
import {
  CreateExternalRepairDto,
  CreateServiceCentreDto,
  ListCentresQuery,
  ListRepairsQuery,
  UpdateExternalRepairDto,
  UpdateServiceCentreDto,
} from './dto/service-centre.dto.js';

/** While in one of these the part is somewhere other than with us. */
export const AT_CENTRE: RepairStatus[] = ['SENT', 'IN_REPAIR', 'REPAIRED', 'REPLACED', 'REJECTED'];

const DAY = 86_400_000;

@Injectable()
export class ServiceCentresService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- the centres ----------

  async listCentres(q: ListCentresQuery) {
    const { page, limit, skip, take } = pageArgs(q);
    const where: Prisma.ServiceCentreWhereInput = q.search
      ? { OR: [{ name: { contains: q.search, mode: 'insensitive' } }, { city: { contains: q.search, mode: 'insensitive' } }, { authorisedFor: { contains: q.search, mode: 'insensitive' } }] }
      : {};
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.serviceCentre.findMany({ where, orderBy: { name: 'asc' }, skip, take, include: { _count: { select: { repairs: true } } } }),
      this.prisma.serviceCentre.count({ where }),
    ]);
    const open = await this.prisma.externalRepair.groupBy({
      by: ['serviceCentreId'],
      where: { serviceCentreId: { in: rows.map((r) => r.id) }, status: { in: AT_CENTRE } },
      _count: { _all: true },
    });
    const atCentre = new Map(open.map((o) => [o.serviceCentreId, o._count._all]));
    return { items: rows.map((c) => ({ ...c, atCentre: atCentre.get(c.id) ?? 0, canDelete: c._count.repairs === 0 })), total, page, limit };
  }

  /** Every active centre, for the "send to" pick-list. */
  activeCentres() {
    return this.prisma.serviceCentre.findMany({ where: { isActive: true }, orderBy: { name: 'asc' }, select: { id: true, name: true, authorisedFor: true, city: true } });
  }

  createCentre(dto: CreateServiceCentreDto) {
    return this.prisma.serviceCentre.create({ data: dto });
  }

  async updateCentre(id: string, dto: UpdateServiceCentreDto) {
    if (!(await this.prisma.serviceCentre.findUnique({ where: { id } }))) throw new NotFoundException('Service centre not found');
    return this.prisma.serviceCentre.update({ where: { id }, data: dto });
  }

  async removeCentre(id: string) {
    const c = await this.prisma.serviceCentre.findUnique({ where: { id }, include: { _count: { select: { repairs: true } } } });
    if (!c) throw new NotFoundException('Service centre not found');
    if (c._count.repairs > 0) throw new ConflictException(`${c.name} has ${c._count.repairs} job(s) on record and cannot be deleted. Mark it inactive instead.`);
    await this.prisma.serviceCentre.delete({ where: { id } });
    return { ok: true };
  }

  // ---------- jobs sent out ----------

  /** The manager, or the engineer holding the call, may send a part out or update where it is. */
  private async assertCanHandle(ticketId: string, actor: AuthUser) {
    const t = await this.prisma.serviceRequest.findUnique({ where: { id: ticketId }, select: { id: true, ticketNo: true, assignedToId: true, status: true } });
    if (!t) throw new NotFoundException('Request not found');
    if (actor.role === 'ENGINEER' && t.assignedToId !== actor.id) throw new ForbiddenException('This request is not assigned to you');
    if (actor.role === 'CUSTOMER') throw new ForbiddenException('Not allowed');
    return t;
  }

  async send(ticketId: string, dto: CreateExternalRepairDto, actor: AuthUser) {
    await this.assertCanHandle(ticketId, actor);
    const centre = await this.prisma.serviceCentre.findUnique({ where: { id: dto.serviceCentreId } });
    if (!centre) throw new NotFoundException('Service centre not found');
    if (!centre.isActive) throw new BadRequestException('That service centre is inactive');
    return this.prisma.externalRepair.create({
      data: {
        ticketId,
        serviceCentreId: dto.serviceCentreId,
        component: dto.component.trim(),
        serialNo: dto.serialNo?.trim() || undefined,
        warrantyStatus: dto.warrantyStatus,
        warrantyNote: dto.warrantyNote?.trim() || undefined,
        sentAt: dto.sentAt ? new Date(dto.sentAt) : undefined,
        expectedBackAt: dto.expectedBackAt ? new Date(dto.expectedBackAt.slice(0, 10)) : undefined,
        centreRefNo: dto.centreRefNo?.trim() || undefined,
        notes: dto.notes?.trim() || undefined,
        createdById: actor.id,
      },
      include: { serviceCentre: { select: { id: true, name: true } } },
    });
  }

  async update(id: string, dto: UpdateExternalRepairDto, actor: AuthUser) {
    const r = await this.prisma.externalRepair.findUnique({ where: { id } });
    if (!r) throw new NotFoundException('Job not found');
    await this.assertCanHandle(r.ticketId, actor);
    const status = dto.status ?? r.status;
    return this.prisma.externalRepair.update({
      where: { id },
      data: {
        status,
        warrantyStatus: dto.warrantyStatus,
        warrantyNote: dto.warrantyNote?.trim(),
        expectedBackAt: dto.expectedBackAt === undefined ? undefined : dto.expectedBackAt ? new Date(dto.expectedBackAt.slice(0, 10)) : null,
        centreRefNo: dto.centreRefNo?.trim(),
        replacementSerialNo: dto.replacementSerialNo?.trim(),
        centreCost: dto.centreCost,
        chargeToCustomer: dto.chargeToCustomer,
        notes: dto.notes?.trim(),
        // coming back to us stamps the date once
        receivedBackAt: status === 'RECEIVED_BACK' && !r.receivedBackAt ? new Date() : status !== 'RECEIVED_BACK' ? null : undefined,
      },
      include: { serviceCentre: { select: { id: true, name: true } } },
    });
  }

  /** The tracker: every component sent out, with how long it has been away. */
  async list(q: ListRepairsQuery) {
    const where: Prisma.ExternalRepairWhereInput = {
      ...(q.status ? { status: q.status } : q.view === 'atCentre' ? { status: { in: AT_CENTRE } } : {}),
      ...(q.warrantyStatus ? { warrantyStatus: q.warrantyStatus } : {}),
      ...(q.serviceCentreId ? { serviceCentreId: q.serviceCentreId } : {}),
      ...(q.ticketId ? { ticketId: q.ticketId } : {}),
      ...(q.search
        ? {
            OR: [
              { component: { contains: q.search, mode: 'insensitive' } },
              { serialNo: { contains: q.search, mode: 'insensitive' } },
              { centreRefNo: { contains: q.search, mode: 'insensitive' } },
              { ticket: { ticketNo: { contains: q.search, mode: 'insensitive' } } },
              { ticket: { customer: { name: { contains: q.search, mode: 'insensitive' } } } },
              { serviceCentre: { name: { contains: q.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const { page, limit, skip, take } = pageArgs(q);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.externalRepair.findMany({
        where,
        orderBy: { sentAt: 'desc' },
        skip,
        take,
        include: {
          serviceCentre: { select: { id: true, name: true } },
          ticket: { select: { id: true, ticketNo: true, customer: { select: { id: true, name: true } } } },
        },
      }),
      this.prisma.externalRepair.count({ where }),
    ]);
    const now = Date.now();
    const items = rows.map((r) => {
      const end = r.receivedBackAt?.getTime() ?? now;
      return {
        ...r,
        daysAway: Math.max(0, Math.floor((end - r.sentAt.getTime()) / DAY)),
        overdue: AT_CENTRE.includes(r.status) && !!r.expectedBackAt && r.expectedBackAt.getTime() < now - DAY / 2,
      };
    });
    return { items, total, page, limit };
  }
}
