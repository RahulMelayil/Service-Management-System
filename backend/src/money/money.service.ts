import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { NumberSeriesService } from '../common/number-series.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { nextVoucher } from '../common/vouchers.js';
import { pageArgs } from '../common/pagination.js';
import { D, money } from '../common/money.js';
import type { AuthUser } from '../common/types.js';
import type { MoneyStatus, Prisma } from '../generated/prisma/client.js';
import {
  CreateCollectionDto,
  CreateReimbursementDto,
  DecisionDto,
  ListMoneyQuery,
  UpdateCollectionDto,
  UpdateReimbursementDto,
} from './dto/money.dto.js';

export type Decision = 'approve' | 'reject' | 'close';

const isApprover = (u: AuthUser) => u.role === 'SUPER_ADMIN' || u.role === 'SERVICE_HEAD';

/**
 * The admin's three moves on an entry: approve it, reject it (with a reason), or close it as settled.
 * An approved entry can still be closed; nothing that is rejected or closed moves again.
 */
export function decide(current: MoneyStatus, action: Decision, note?: string): MoneyStatus {
  if (action === 'approve') {
    if (current !== 'PENDING') throw new BadRequestException(`Only a pending entry can be approved (this one is ${current.toLowerCase()})`);
    return 'APPROVED';
  }
  if (action === 'reject') {
    if (current !== 'PENDING') throw new BadRequestException(`Only a pending entry can be rejected (this one is ${current.toLowerCase()})`);
    if (!note || note.trim().length < 2) throw new BadRequestException('Give a reason for rejecting it');
    return 'REJECTED';
  }
  if (current !== 'PENDING' && current !== 'APPROVED') throw new BadRequestException(`A ${current.toLowerCase()} entry cannot be closed`);
  return 'CLOSED';
}

const PAST: Record<Decision, string> = { approve: 'approved', reject: 'rejected', close: 'closed' };

@Injectable()
export class MoneyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly series: NumberSeriesService,
    private readonly notify: NotificationsService,
  ) {}

  private scope(q: ListMoneyQuery, actor: AuthUser) {
    return isApprover(actor) ? q.staffId : actor.id; // approvers see everyone, anyone else only themselves
  }

  private async summarise(rows: { status: MoneyStatus; _count: { _all: number }; _sum: { amount: Prisma.Decimal | null } }[]) {
    const out: Record<string, { count: number; amount: number }> = { PENDING: { count: 0, amount: 0 }, APPROVED: { count: 0, amount: 0 }, REJECTED: { count: 0, amount: 0 }, CLOSED: { count: 0, amount: 0 } };
    for (const r of rows) out[r.status] = { count: r._count._all, amount: money(r._sum.amount) };
    return out;
  }

  // ---------- money collected from customers ----------

  async createCollection(dto: CreateCollectionDto, actor: AuthUser) {
    if (dto.ticketId && !(await this.prisma.serviceRequest.findUnique({ where: { id: dto.ticketId }, select: { id: true } }))) throw new NotFoundException('Request not found');
    if (dto.customerId && !(await this.prisma.customer.findUnique({ where: { id: dto.customerId }, select: { id: true } }))) throw new NotFoundException('Customer not found');
    return this.prisma.$transaction(async (tx) =>
      tx.engineerCollection.create({
        data: {
          voucherNo: await nextVoucher(this.series, tx, 'COL'),
          staffId: actor.id,
          ticketId: dto.ticketId,
          customerId: dto.customerId,
          description: dto.description.trim(),
          invoiceNo: dto.invoiceNo.trim(),
          amount: dto.amount,
          paymentMode: dto.paymentMode,
          amountType: dto.amountType,
          collectedAt: dto.collectedAt ? new Date(dto.collectedAt) : undefined,
        },
      }),
    );
  }

  async listCollections(q: ListMoneyQuery, actor: AuthUser) {
    const staffId = this.scope(q, actor);
    const base: Prisma.EngineerCollectionWhereInput = {
      ...(staffId ? { staffId } : {}),
      ...(q.amountType ? { amountType: q.amountType } : {}),
      ...(q.from || q.to ? { collectedAt: { gte: q.from ? new Date(q.from) : undefined, lte: q.to ? new Date(`${q.to.slice(0, 10)}T23:59:59.999`) : undefined } } : {}),
      ...(q.search
        ? {
            OR: [
              { voucherNo: { contains: q.search, mode: 'insensitive' } },
              { invoiceNo: { contains: q.search, mode: 'insensitive' } },
              { description: { contains: q.search, mode: 'insensitive' } },
              { staff: { name: { contains: q.search, mode: 'insensitive' } } },
              { customer: { name: { contains: q.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const where = { ...base, ...(q.status ? { status: q.status } : {}) };
    const { page, limit, skip, take } = pageArgs(q);
    const [items, total, groups] = await this.prisma.$transaction([
      this.prisma.engineerCollection.findMany({
        where,
        orderBy: { collectedAt: 'desc' },
        skip,
        take,
        include: {
          staff: { select: { id: true, name: true } },
          decidedBy: { select: { name: true } },
          ticket: { select: { id: true, ticketNo: true } },
          customer: { select: { id: true, name: true } },
        },
      }),
      this.prisma.engineerCollection.count({ where }),
      this.prisma.engineerCollection.groupBy({ by: ['status'], where: base, _count: { _all: true }, _sum: { amount: true }, orderBy: { status: 'asc' } }),
    ]);
    return { items, total, page, limit, summary: await this.summarise(groups) };
  }

  /** The person who entered it can correct or withdraw it until the admin has looked at it. */
  private async ownPendingCollection(id: string, actor: AuthUser) {
    const c = await this.prisma.engineerCollection.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('Entry not found');
    if (c.staffId !== actor.id) throw new ForbiddenException('You can only change your own entries');
    if (c.status !== 'PENDING') throw new BadRequestException(`This entry is ${c.status.toLowerCase()} and can no longer be changed`);
    return c;
  }

  async updateCollection(id: string, dto: UpdateCollectionDto, actor: AuthUser) {
    await this.ownPendingCollection(id, actor);
    return this.prisma.engineerCollection.update({
      where: { id },
      data: { ...dto, description: dto.description?.trim(), invoiceNo: dto.invoiceNo?.trim(), collectedAt: dto.collectedAt ? new Date(dto.collectedAt) : undefined },
    });
  }

  async removeCollection(id: string, actor: AuthUser) {
    await this.ownPendingCollection(id, actor);
    await this.prisma.engineerCollection.delete({ where: { id } });
    return { ok: true };
  }

  async decideCollection(id: string, action: Decision, dto: DecisionDto, actor: AuthUser) {
    if (!isApprover(actor)) throw new ForbiddenException('Only the Service head or an admin can do this');
    const c = await this.prisma.engineerCollection.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('Entry not found');
    const status = decide(c.status, action, dto.note);
    const updated = await this.prisma.engineerCollection.update({
      where: { id },
      data: { status, decidedById: actor.id, decidedAt: new Date(), decisionNote: dto.note?.trim() || undefined },
    });
    await this.notify.inApp([c.staffId], `${c.voucherNo} ${PAST[action]}`, `₹${money(c.amount)} collected against ${c.invoiceNo}${dto.note ? `: ${dto.note.trim()}` : ''}`, '/collections');
    return updated;
  }

  // ---------- reimbursements ----------

  async createReimbursement(dto: CreateReimbursementDto, actor: AuthUser) {
    if (dto.ticketId && !(await this.prisma.serviceRequest.findUnique({ where: { id: dto.ticketId }, select: { id: true } }))) throw new NotFoundException('Request not found');
    return this.prisma.$transaction(async (tx) =>
      tx.reimbursement.create({
        data: {
          voucherNo: await nextVoucher(this.series, tx, 'REM'),
          staffId: actor.id,
          ticketId: dto.ticketId,
          description: dto.description.trim(),
          particular: dto.particular.trim(),
          amount: dto.amount,
          paymentMode: dto.paymentMode,
          amountType: dto.amountType,
          narration: dto.narration?.trim() || undefined,
          spentAt: dto.spentAt ? new Date(dto.spentAt) : undefined,
        },
      }),
    );
  }

  async listReimbursements(q: ListMoneyQuery, actor: AuthUser) {
    const staffId = this.scope(q, actor);
    const base: Prisma.ReimbursementWhereInput = {
      ...(staffId ? { staffId } : {}),
      ...(q.amountType ? { amountType: q.amountType } : {}),
      ...(q.from || q.to ? { spentAt: { gte: q.from ? new Date(q.from) : undefined, lte: q.to ? new Date(q.to) : undefined } } : {}),
      ...(q.search
        ? {
            OR: [
              { voucherNo: { contains: q.search, mode: 'insensitive' } },
              { description: { contains: q.search, mode: 'insensitive' } },
              { particular: { contains: q.search, mode: 'insensitive' } },
              { staff: { name: { contains: q.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const where = { ...base, ...(q.status ? { status: q.status } : {}) };
    const { page, limit, skip, take } = pageArgs(q);
    const [items, total, groups] = await this.prisma.$transaction([
      this.prisma.reimbursement.findMany({
        where,
        orderBy: { spentAt: 'desc' },
        skip,
        take,
        include: { staff: { select: { id: true, name: true } }, decidedBy: { select: { name: true } }, ticket: { select: { id: true, ticketNo: true } } },
      }),
      this.prisma.reimbursement.count({ where }),
      this.prisma.reimbursement.groupBy({ by: ['status'], where: base, _count: { _all: true }, _sum: { amount: true }, orderBy: { status: 'asc' } }),
    ]);
    return { items, total, page, limit, summary: await this.summarise(groups) };
  }

  private async ownPendingReimbursement(id: string, actor: AuthUser) {
    const r = await this.prisma.reimbursement.findUnique({ where: { id } });
    if (!r) throw new NotFoundException('Claim not found');
    if (r.staffId !== actor.id) throw new ForbiddenException('You can only change your own claims');
    if (r.status !== 'PENDING') throw new BadRequestException(`This claim is ${r.status.toLowerCase()} and can no longer be changed`);
    return r;
  }

  async updateReimbursement(id: string, dto: UpdateReimbursementDto, actor: AuthUser) {
    await this.ownPendingReimbursement(id, actor);
    return this.prisma.reimbursement.update({
      where: { id },
      data: { ...dto, description: dto.description?.trim(), particular: dto.particular?.trim(), narration: dto.narration?.trim(), spentAt: dto.spentAt ? new Date(dto.spentAt) : undefined },
    });
  }

  async removeReimbursement(id: string, actor: AuthUser) {
    await this.ownPendingReimbursement(id, actor);
    await this.prisma.reimbursement.delete({ where: { id } });
    return { ok: true };
  }

  async decideReimbursement(id: string, action: Decision, dto: DecisionDto, actor: AuthUser) {
    if (!isApprover(actor)) throw new ForbiddenException('Only the Service head or an admin can do this');
    const r = await this.prisma.reimbursement.findUnique({ where: { id } });
    if (!r) throw new NotFoundException('Claim not found');
    const status = decide(r.status, action, dto.note);
    const updated = await this.prisma.reimbursement.update({
      where: { id },
      data: { status, decidedById: actor.id, decidedAt: new Date(), decisionNote: dto.note?.trim() || undefined },
    });
    await this.notify.inApp([r.staffId], `${r.voucherNo} ${PAST[action]}`, `Your claim of ₹${money(r.amount)} for ${r.particular}${dto.note ? `: ${dto.note.trim()}` : ''}`, '/reimbursements');
    return updated;
  }

  // ---------- dashboard: engineer by engineer ----------

  /**
   * For each engineer over the last `monthCount` months: money collected and reimbursements claimed,
   * split by status, plus the GST / Job split of what was collected. `onlyStaffId` limits it to one person.
   */
  async perEngineer(monthCount = 1, onlyStaffId?: string) {
    const n = Math.min(Math.max(Math.floor(monthCount) || 1, 1), 24);
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - (n - 1), 1);
    const [coll, rem, engineers] = await Promise.all([
      this.prisma.engineerCollection.groupBy({
        by: ['staffId', 'status', 'amountType'],
        where: { collectedAt: { gte: start }, ...(onlyStaffId ? { staffId: onlyStaffId } : {}) },
        _count: { _all: true },
        _sum: { amount: true },
      }),
      this.prisma.reimbursement.groupBy({
        by: ['staffId', 'status', 'amountType'],
        where: { spentAt: { gte: start }, ...(onlyStaffId ? { staffId: onlyStaffId } : {}) },
        _count: { _all: true },
        _sum: { amount: true },
      }),
      this.prisma.user.findMany({
        where: { role: 'ENGINEER', isActive: true, ...(onlyStaffId ? { id: onlyStaffId } : {}) },
        select: { id: true, name: true },
      }),
    ]);

    const ids = new Set([...engineers.map((e) => e.id), ...coll.map((c) => c.staffId), ...rem.map((r) => r.staffId)]);
    const people = await this.prisma.user.findMany({ where: { id: { in: [...ids] } }, select: { id: true, name: true, role: true, isActive: true } });

    const blank = () => ({ PENDING: { count: 0, amount: 0 }, APPROVED: { count: 0, amount: 0 }, REJECTED: { count: 0, amount: 0 }, CLOSED: { count: 0, amount: 0 }, total: { count: 0, amount: 0 }, gst: 0, job: 0 });
    type Bucket = ReturnType<typeof blank>;
    const fill = (rows: typeof coll) => {
      const by = new Map<string, Bucket>();
      for (const r of rows) {
        const b = by.get(r.staffId) ?? blank();
        const amt = money(r._sum.amount);
        b[r.status].count += r._count._all;
        b[r.status].amount = money(D(b[r.status].amount).plus(amt));
        if (r.status !== 'REJECTED') {
          b.total.count += r._count._all;
          b.total.amount = money(D(b.total.amount).plus(amt));
          if (r.amountType === 'GST') b.gst = money(D(b.gst).plus(amt));
          else b.job = money(D(b.job).plus(amt));
        }
        by.set(r.staffId, b);
      }
      return by;
    };
    const c = fill(coll);
    const r = fill(rem);
    const rows = people
      .map((p) => ({ id: p.id, name: p.name, active: p.isActive, collected: c.get(p.id) ?? blank(), reimbursed: r.get(p.id) ?? blank() }))
      .sort((a, b) => b.collected.total.amount - a.collected.total.amount || a.name.localeCompare(b.name));

    const sum = (pick: (x: (typeof rows)[number]) => Bucket) => {
      const t = blank();
      for (const row of rows) {
        const b = pick(row);
        for (const k of ['PENDING', 'APPROVED', 'REJECTED', 'CLOSED', 'total'] as const) {
          t[k].count += b[k].count;
          t[k].amount = money(D(t[k].amount).plus(b[k].amount));
        }
        t.gst = money(D(t.gst).plus(b.gst));
        t.job = money(D(t.job).plus(b.job));
      }
      return t;
    };
    return { since: start, months: n, rows, totals: { collected: sum((x) => x.collected), reimbursed: sum((x) => x.reimbursed) } };
  }
}
