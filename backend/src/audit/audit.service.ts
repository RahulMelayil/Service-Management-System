import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { pageArgs } from '../common/pagination.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { ListAuditQuery } from './audit.dto.js';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  record(data: Prisma.AuditLogUncheckedCreateInput) {
    return this.prisma.auditLog.create({ data });
  }

  async list(q: ListAuditQuery) {
    const where: Prisma.AuditLogWhereInput = {
      ...(q.entity ? { entity: q.entity } : {}),
      ...(q.action ? { action: q.action } : {}),
      ...(q.userId ? { userId: q.userId } : {}),
      ...(q.entityId ? { entityId: q.entityId } : {}),
      ...(q.from || q.to
        ? { at: { gte: q.from ? new Date(q.from) : undefined, lte: q.to ? new Date(`${q.to.slice(0, 10)}T23:59:59.999`) : undefined } }
        : {}),
      ...(q.search
        ? {
            OR: [
              { label: { contains: q.search, mode: 'insensitive' } },
              { userName: { contains: q.search, mode: 'insensitive' } },
              { entity: { contains: q.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const { page, limit, skip, take } = pageArgs(q);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({ where, orderBy: { at: 'desc' }, skip, take }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  /** The kinds of record and action that appear in the log, for the filter boxes. */
  async facets() {
    const [entities, actions] = await Promise.all([
      this.prisma.auditLog.groupBy({ by: ['entity'], orderBy: { entity: 'asc' } }),
      this.prisma.auditLog.groupBy({ by: ['action'], orderBy: { action: 'asc' } }),
    ]);
    return { entities: entities.map((e) => e.entity), actions: actions.map((a) => a.action) };
  }
}
