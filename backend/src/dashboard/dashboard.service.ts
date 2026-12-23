import { paymentPendingWhere } from '../tickets/tickets.service.js';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from '../users/users.service.js';
import { OPEN_STATUSES } from '../tickets/tickets.service.js';
import { D, money } from '../common/money.js';
import { overdueWhere } from '../invoices/credit.js';
import { overduePurchaseWhere } from '../purchasing/overdue.js';
import { istDate } from '../common/dates.js';
import { DashboardAccessService } from './dashboard-access.service.js';
import type { SectionKey } from './sections.js';
import type { AuthUser } from '../common/types.js';
import { Prisma } from '../generated/prisma/client.js';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly access: DashboardAccessService,
  ) {}

  /**
   * The dashboard figures for one person. Only the sections their role has been given are worked out and sent,
   * so hiding a section really withholds the data, not just the box on the screen.
   */
  async summary(actor: AuthUser, branchId?: string) {
    const sections = await this.access.sectionsFor(actor.role);
    const has = (s: SectionKey) => sections.includes(s);
    const customer = actor.role === 'CUSTOMER';

    const where: Prisma.ServiceRequestWhereInput = {};
    if (actor.role === 'ENGINEER') where.assignedToId = actor.id;
    if (customer) where.customer = { userId: actor.id };
    if (customer && branchId) where.customerBranchId = branchId; // one branch's dashboard; without it, all branches

    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const payWhere: Prisma.PaymentWhereInput = actor.role === 'ENGINEER' ? { collectedById: actor.id } : {};

    const out: Record<string, unknown> = { sections };

    if (has('tickets')) {
      const [byStatus, overdue, closedThisMonth, paymentPending] = await Promise.all([
        this.prisma.serviceRequest.groupBy({ by: ['status'], where, _count: { _all: true } }),
        this.prisma.serviceRequest.count({ where: { ...where, status: { in: ['NEW', ...OPEN_STATUSES] }, slaDueAt: { lt: now } } }),
        this.prisma.serviceRequest.count({ where: { ...where, closedAt: { gte: startMonth } } }),
        customer ? Promise.resolve(0) : this.prisma.serviceRequest.count({
          where: { AND: [paymentPendingWhere, ...(actor.role === 'ENGINEER' ? [{ OR: [{ assignedToId: actor.id }, { createdById: actor.id }] }] : [])] },
        }),
      ]);
      const counts = Object.fromEntries(byStatus.map((r) => [r.status, r._count._all])) as Record<string, number>;
      Object.assign(out, {
        counts,
        unassigned: counts.NEW ?? 0,
        open: OPEN_STATUSES.reduce((s, st) => s + (counts[st] ?? 0), 0),
        overdue,
        closedThisMonth,
        paymentPending,
      });
      if (customer) {
        Object.assign(out, {
          total: Object.values(counts).reduce((s, n) => s + n, 0),
          pending: (counts.NEW ?? 0) + OPEN_STATUSES.reduce((s, st) => s + (counts[st] ?? 0), 0),
          closed: (counts.CLOSED ?? 0) + (counts.INVOICED ?? 0),
          recent: await this.prisma.serviceRequest.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            take: 5,
            select: { id: true, ticketNo: true, problem: true, status: true, createdAt: true, assignedTo: { select: { name: true, mobile: true } } },
          }),
        });
      }
    }

    if (has('collections') && !customer) {
      const [today, month] = await Promise.all([
        this.prisma.payment.aggregate({ where: { ...payWhere, paidAt: { gte: startToday } }, _sum: { amount: true } }),
        this.prisma.payment.aggregate({ where: { ...payWhere, paidAt: { gte: startMonth } }, _sum: { amount: true } }),
      ]);
      Object.assign(out, { collectedToday: money(today._sum.amount), collectedThisMonth: money(month._sum.amount) });
    }

    // Staff see what they collected from customers and claimed back this month (rejected entries left out); an engineer sees only their own.
    if (!customer && (actor.role === 'ENGINEER' || actor.role === 'SERVICE_HEAD' || actor.role === 'SUPER_ADMIN' || has('engineerMoney'))) {
      const own = actor.role === 'ENGINEER' ? { staffId: actor.id } : {};
      const [coll, rem] = await Promise.all([
        this.prisma.engineerCollection.aggregate({ where: { ...own, status: { not: 'REJECTED' }, collectedAt: { gte: startMonth } }, _sum: { amount: true }, _count: { _all: true } }),
        this.prisma.reimbursement.aggregate({ where: { ...own, status: { not: 'REJECTED' }, spentAt: { gte: startMonth } }, _sum: { amount: true }, _count: { _all: true } }),
      ]);
      out.staffMoney = {
        collected: { count: coll._count._all, amount: money(coll._sum.amount) },
        reimbursed: { count: rem._count._all, amount: money(rem._sum.amount) },
      };
    }

    if (has('invoices')) {
      out.invoices =await this.invoiceStats(customer ? { customer: { userId: actor.id }, ...(branchId ? { customerBranchId: branchId } : {}) } : {});
      if (!customer) out.blockedCustomers = (await this.prisma.invoice.groupBy({ by: ['customerId'], where: overdueWhere() })).length;
    }

    if (has('payables') && !customer) out.payables = await this.payableStats();
    if (has('estimates') && !customer) out.estimates = await this.estimateTiles();
    if (has('profit') && !customer) out.profit = await this.profitTiles();

    return out;
  }

  /** What we owe dealers: everything unpaid, and the part past its due date. */
  private async payableStats() {
    const [open, late] = await Promise.all([
      this.prisma.purchaseInvoice.findMany({ where: { status: { in: ['UNPAID', 'PARTIAL'] } }, select: { total: true, amountPaid: true } }),
      this.prisma.purchaseInvoice.findMany({ where: overduePurchaseWhere(), select: { total: true, amountPaid: true } }),
    ]);
    const owed = (rows: { total: Prisma.Decimal; amountPaid: Prisma.Decimal }[]) => money(rows.reduce((sum, r) => sum.plus(r.total).minus(r.amountPaid), D(0)));
    return { unpaid: { count: open.length, amount: owed(open) }, overdue: { count: late.length, amount: owed(late) } };
  }

  /**
   * Month-by-month sales per customer and purchases per dealer for the last `monthCount` months
   * (the current month included), busiest first. Cancelled invoices are left out.
   */
  async analytics(monthCount = 6) {
    const n = Math.min(Math.max(Math.floor(monthCount) || 6, 1), 24);
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - (n - 1), 1);
    const months = Array.from({ length: n }, (_, i) => {
      const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    });

    type Cell = { month: string; id: string; name: string; total: number; count: number };
    const [sales, purchases] = await Promise.all([
      this.prisma.$queryRaw<Cell[]>`
        SELECT to_char(i."invoiceDate" AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS month, c.id, c.name,
               SUM(i.total)::float8 AS total, COUNT(*)::int AS count
        FROM "Invoice" i JOIN "Customer" c ON c.id = i."customerId"
        WHERE i.status <> 'CANCELLED' AND i."invoiceDate" >= ${start}
        GROUP BY 1, 2, 3`,
      this.prisma.$queryRaw<Cell[]>`
        SELECT to_char(p."invoiceDate", 'YYYY-MM') AS month, d.id, d.name,
               SUM(p.total)::float8 AS total, COUNT(*)::int AS count
        FROM "PurchaseInvoice" p JOIN "Dealer" d ON d.id = p."dealerId"
        WHERE p."invoiceDate" >= ${start}
        GROUP BY 1, 2, 3`,
    ]);

    const fold = (cells: Cell[]) => {
      const by = new Map<string, { id: string; name: string; total: number; count: number; months: Record<string, number> }>();
      const monthTotals: Record<string, number> = Object.fromEntries(months.map((m) => [m, 0]));
      for (const c of cells) {
        const row = by.get(c.id) ?? { id: c.id, name: c.name, total: 0, count: 0, months: {} };
        row.months[c.month] = (row.months[c.month] ?? 0) + c.total;
        row.total += c.total;
        row.count += c.count;
        by.set(c.id, row);
        if (c.month in monthTotals) monthTotals[c.month] += c.total;
      }
      const rows = [...by.values()].sort((a, b) => b.total - a.total);
      return { rows, monthTotals, grandTotal: rows.reduce((sum, r) => sum + r.total, 0) };
    };

    const customers = fold(sales);
    const dealers = fold(purchases);

    // when each customer was last billed, ever: a long gap is the cue to call
    const last = await this.prisma.invoice.groupBy({
      by: ['customerId'],
      where: { customerId: { in: customers.rows.map((r) => r.id) }, status: { not: 'CANCELLED' } },
      _max: { invoiceDate: true },
    });
    const lastBy = new Map(last.map((l) => [l.customerId, l._max.invoiceDate]));

    return {
      months,
      customers: { ...customers, rows: customers.rows.map((r) => ({ ...r, lastInvoiceAt: lastBy.get(r.id) ?? null })) },
      dealers,
    };
  }

  /**
   * Invoice position. "Unpaid" is what is still owed on unpaid and part-paid invoices (so a part-paid
   * invoice counts once, at its balance); "paid" is fully settled invoices; "overdue" is the part of
   * unpaid that is past its due date.
   */
  private async invoiceStats(scope: Prisma.InvoiceWhereInput) {
    const [byStatus, late] = await Promise.all([
      this.prisma.invoice.groupBy({
        by: ['status'],
        where: { ...scope, status: { not: 'CANCELLED' } },
        _count: { _all: true },
        _sum: { total: true, amountPaid: true },
      }),
      this.prisma.invoice.findMany({ where: { ...scope, ...overdueWhere() }, select: { total: true, amountPaid: true } }),
    ]);
    const row = (s: string) => byStatus.find((r) => r.status === s);
    const owed = (s: string) => D(row(s)?._sum.total).minus(row(s)?._sum.amountPaid ?? 0);
    return {
      unpaid: { count: (row('UNPAID')?._count._all ?? 0) + (row('PARTIAL')?._count._all ?? 0), amount: money(owed('UNPAID').plus(owed('PARTIAL'))) },
      partial: { count: row('PARTIAL')?._count._all ?? 0 },
      paid: { count: row('PAID')?._count._all ?? 0, amount: money(row('PAID')?._sum.total) },
      overdue: { count: late.length, amount: money(late.reduce((s, i) => s.plus(i.total).minus(i.amountPaid), D(0))) },
    };
  }

  /** The small figures shown as tiles: what is open, what needs chasing, and how well estimates convert. */
  private async estimateTiles() {
    const today = istDate(0);
    const since = new Date(new Date().getFullYear(), new Date().getMonth() - 5, 1);
    const [open, due, overdue, byStatus] = await Promise.all([
      this.prisma.estimate.aggregate({ where: { status: 'OPEN' }, _count: { _all: true }, _sum: { total: true } }),
      this.prisma.estimate.count({ where: { status: 'OPEN', nextFollowUpAt: { lte: today } } }),
      this.prisma.estimate.count({ where: { status: 'OPEN', nextFollowUpAt: { lt: today } } }),
      this.prisma.estimate.groupBy({ by: ['status'], where: { estimateDate: { gte: since }, status: { not: 'CANCELLED' } }, _count: { _all: true } }),
    ]);
    const n = (s: string) => byStatus.find((r) => r.status === s)?._count._all ?? 0;
    const made = byStatus.reduce((sum, r) => sum + r._count._all, 0);
    return {
      open: { count: open._count._all, amount: money(open._sum.total) },
      followUpsDue: due,
      followUpsOverdue: overdue,
      converted: n('CONVERTED'),
      conversionRate: made ? Math.round((n('CONVERTED') / made) * 1000) / 10 : 0, // % of estimates made in the last 6 months
    };
  }

  /**
   * Estimate-to-invoice analysis for the last `monthCount` months: the funnel, month by month, customer by customer,
   * the list of conversions with how long each took, why estimates were lost, and the follow-ups waiting.
   */
  async estimateOverview(monthCount = 6) {
    const n = Math.min(Math.max(Math.floor(monthCount) || 6, 1), 24);
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - (n - 1), 1);
    const months = Array.from({ length: n }, (_, i) => {
      const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    });
    const today = istDate(0);

    type MonthRow = { month: string; made: number; converted: number; lost: number; madeValue: number; convertedValue: number };
    type CustRow = { id: string; name: string; made: number; converted: number; lost: number; open: number; madeValue: number; convertedValue: number };
    const [byStatus, monthly, byCustomer, converted, lostReasons, followUps, dueCount, overdueCount, upcoming] = await Promise.all([
      this.prisma.estimate.groupBy({ by: ['status'], where: { estimateDate: { gte: start } }, _count: { _all: true }, _sum: { total: true } }),
      this.prisma.$queryRaw<MonthRow[]>`
        SELECT to_char(e."estimateDate" AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS month,
               COUNT(*)::int AS made,
               COUNT(*) FILTER (WHERE e.status = 'CONVERTED')::int AS converted,
               COUNT(*) FILTER (WHERE e.status = 'LOST')::int AS lost,
               SUM(e.total)::float8 AS "madeValue",
               COALESCE(SUM(e.total) FILTER (WHERE e.status = 'CONVERTED'), 0)::float8 AS "convertedValue"
        FROM "Estimate" e WHERE e.status <> 'CANCELLED' AND e."estimateDate" >= ${start} GROUP BY 1`,
      this.prisma.$queryRaw<CustRow[]>`
        SELECT c.id, c.name, COUNT(*)::int AS made,
               COUNT(*) FILTER (WHERE e.status = 'CONVERTED')::int AS converted,
               COUNT(*) FILTER (WHERE e.status = 'LOST')::int AS lost,
               COUNT(*) FILTER (WHERE e.status = 'OPEN')::int AS open,
               SUM(e.total)::float8 AS "madeValue",
               COALESCE(SUM(e.total) FILTER (WHERE e.status = 'CONVERTED'), 0)::float8 AS "convertedValue"
        FROM "Estimate" e JOIN "Customer" c ON c.id = e."customerId"
        WHERE e.status <> 'CANCELLED' AND e."estimateDate" >= ${start}
        GROUP BY c.id, c.name ORDER BY "madeValue" DESC`,
      this.prisma.estimate.findMany({
        where: { status: 'CONVERTED', estimateDate: { gte: start } },
        orderBy: { closedAt: 'desc' },
        take: 200,
        select: {
          id: true, estimateNo: true, estimateDate: true, closedAt: true, total: true,
          customer: { select: { id: true, name: true } },
          invoice: { select: { id: true, invoiceNo: true, total: true, status: true } },
        },
      }),
      this.prisma.estimate.groupBy({ by: ['lostReason'], where: { status: 'LOST', estimateDate: { gte: start } }, _count: { _all: true }, orderBy: { _count: { lostReason: 'desc' } } }),
      this.prisma.estimate.findMany({
        where: { status: 'OPEN', nextFollowUpAt: { lte: today } },
        orderBy: { nextFollowUpAt: 'asc' },
        take: 100,
        select: {
          id: true, estimateNo: true, estimateDate: true, total: true, nextFollowUpAt: true,
          customer: { select: { id: true, name: true, mobile: true } },
          createdBy: { select: { name: true } },
          _count: { select: { followUps: true } },
          followUps: { orderBy: { contactedAt: 'desc' }, take: 1, select: { note: true, contactedAt: true } },
        },
      }),
      this.prisma.estimate.count({ where: { status: 'OPEN', nextFollowUpAt: { lte: today } } }),
      this.prisma.estimate.count({ where: { status: 'OPEN', nextFollowUpAt: { lt: today } } }),
      this.prisma.estimate.count({ where: { status: 'OPEN', nextFollowUpAt: { gt: today, lte: istDate(7) } } }),
    ]);

    const st = (s: string) => byStatus.find((r) => r.status === s);
    const count = (s: string) => st(s)?._count._all ?? 0;
    const value = (s: string) => money(st(s)?._sum.total);
    const made = byStatus.filter((r) => r.status !== 'CANCELLED').reduce((sum, r) => sum + r._count._all, 0);
    const madeValue = byStatus.filter((r) => r.status !== 'CANCELLED').reduce((sum, r) => sum + money(r._sum.total), 0);
    const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
    const dayMs = 86_400_000;

    const convertedRows = converted.map((e) => ({
      id: e.id,
      estimateNo: e.estimateNo,
      customer: e.customer,
      estimateDate: e.estimateDate,
      convertedAt: e.closedAt,
      total: money(e.total),
      invoice: e.invoice ? { id: e.invoice.id, invoiceNo: e.invoice.invoiceNo, total: money(e.invoice.total), status: e.invoice.status } : null,
      daysToConvert: e.closedAt ? Math.max(0, Math.round((e.closedAt.getTime() - e.estimateDate.getTime()) / dayMs)) : null,
    }));
    const days = convertedRows.map((r) => r.daysToConvert).filter((d): d is number => d !== null);

    return {
      months,
      funnel: {
        made: { count: made, amount: money(madeValue) },
        open: { count: count('OPEN'), amount: value('OPEN') },
        converted: { count: count('CONVERTED'), amount: value('CONVERTED') },
        lost: { count: count('LOST'), amount: value('LOST') },
        conversionRate: pct(count('CONVERTED'), made), // converted out of everything made
        valueRate: pct(value('CONVERTED'), money(madeValue)), // the same, by value
        winRate: pct(count('CONVERTED'), count('CONVERTED') + count('LOST')), // converted out of those that were decided
        avgDaysToConvert: days.length ? Math.round((days.reduce((a, b) => a + b, 0) / days.length) * 10) / 10 : null,
      },
      monthly: months.map((m) => {
        const r = monthly.find((x) => x.month === m);
        return { month: m, made: r?.made ?? 0, converted: r?.converted ?? 0, lost: r?.lost ?? 0, madeValue: r?.madeValue ?? 0, convertedValue: r?.convertedValue ?? 0 };
      }),
      byCustomer: byCustomer.map((r) => ({ ...r, rate: pct(r.converted, r.made) })),
      converted: convertedRows,
      lostReasons: lostReasons.map((r) => ({ reason: r.lostReason ?? 'No reason given', count: r._count._all })),
      followUps: {
        dueCount,
        overdueCount,
        upcomingCount: upcoming,
        items: followUps.map((e) => ({
          id: e.id,
          estimateNo: e.estimateNo,
          customer: e.customer,
          createdBy: e.createdBy.name,
          estimateDate: e.estimateDate,
          total: money(e.total),
          nextFollowUpAt: e.nextFollowUpAt,
          daysOverdue: e.nextFollowUpAt ? Math.max(0, Math.round((today.getTime() - e.nextFollowUpAt.getTime()) / dayMs)) : 0,
          followUpCount: e._count.followUps,
          lastNote: e.followUps[0]?.note ?? null,
          lastContactAt: e.followUps[0]?.contactedAt ?? null,
        })),
      },
    };
  }

  /**
   * Profit by month, from the service work itself: for every request closed in the month, the bill amount entered
   * at closing is the income and the cost entered at closing is the cost of the service. Dealer purchases and stock
   * are not part of it. Requests closed before those two figures were recorded are left out.
   */
  async profitOverview(monthCount = 6, year?: number) {
    // a calendar year (January to December) when asked for one, otherwise the last N months ending this month
    const n = year ? 12 : Math.min(Math.max(Math.floor(monthCount) || 6, 1), 24);
    const now = new Date();
    const start = year ? new Date(year, 0, 1) : new Date(now.getFullYear(), now.getMonth() - (n - 1), 1);
    const end = new Date(start.getFullYear(), start.getMonth() + n, 1);
    const months = Array.from({ length: n }, (_, i) => {
      const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    });

    type Cell = { month: string; count: number; income: number; cost: number };
    const cells = await this.prisma.$queryRaw<Cell[]>`
      SELECT to_char(t."closedAt" AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS month, COUNT(*)::int AS count,
             SUM(t."closeBillAmount")::float8 AS income, SUM(t."closeCost")::float8 AS cost
      FROM "ServiceRequest" t
      WHERE t.status IN ('CLOSED', 'INVOICED') AND t."closedAt" >= ${start} AND t."closedAt" < ${end}
        AND t."closeBillAmount" IS NOT NULL AND t."closeCost" IS NOT NULL
      GROUP BY 1`;

    const r2 = (v: number) => Math.round(v * 100) / 100;
    const rows = months.map((m) => {
      const c = cells.find((x) => x.month === m);
      const income = r2(c?.income ?? 0);
      const cost = r2(c?.cost ?? 0);
      const profit = r2(income - cost);
      return {
        month: m,
        jobs: c?.count ?? 0,
        income,
        cost,
        profit,
        margin: income > 0 ? Math.round((profit / income) * 1000) / 10 : null, // % of income; none when there was no income
      };
    });
    const sum = (f: (r: (typeof rows)[number]) => number) => r2(rows.reduce((t, r) => t + f(r), 0));
    const totalIncome = sum((r) => r.income);
    const totalProfit = sum((r) => r.profit);
    const best = rows.filter((r) => r.jobs > 0).sort((a, b) => b.profit - a.profit)[0];
    return {
      months,
      rows,
      totals: {
        jobs: sum((r) => r.jobs),
        income: totalIncome,
        cost: sum((r) => r.cost),
        profit: totalProfit,
        margin: totalIncome > 0 ? Math.round((totalProfit / totalIncome) * 1000) / 10 : null,
      },
      bestMonth: best ? { month: best.month, profit: best.profit } : null,
    };
  }

  /** This month against last month, for the profit tiles. */
  private async profitTiles() {
    const o = await this.profitOverview(2);
    const [prev, cur] = o.rows.length === 2 ? o.rows : [null, o.rows[0]];
    return {
      month: cur.month,
      jobs: cur.jobs,
      income: cur.income,
      cost: cur.cost,
      profit: cur.profit,
      margin: cur.margin,
      previous: prev ? { month: prev.month, profit: prev.profit, margin: prev.margin } : null,
    };
  }

  /**
   * How each engineer is doing. Over the period: calls assigned, those attended (work started or finished), calls
   * closed, average time to close, share closed within SLA, and average customer rating. "Pending" is the backlog
   * right now whatever the period. `onlyEngineerId` limits the answer to one person (an engineer sees only themselves).
   */
  async engineerPerformance(monthCount = 1, onlyEngineerId?: string) {
    const n = Math.min(Math.max(Math.floor(monthCount) || 1, 1), 24);
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - (n - 1), 1);
    const only = onlyEngineerId ? Prisma.sql`AND u.id = ${onlyEngineerId}` : Prisma.empty;

    type Row = {
      id: string; name: string; active: boolean; assigned: number; attended: number; closed: number; pending: number; overdue: number;
      avgHours: number | null; slaMet: number; slaTotal: number; rating: number | null; rated: number;
    };
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT u.id, u.name, u."isActive" AS active,
        COUNT(t.id) FILTER (WHERE t."assignedAt" >= ${start})::int AS assigned,
        COUNT(t.id) FILTER (WHERE t."assignedAt" >= ${start} AND t.status IN ('IN_PROGRESS','ON_HOLD','CLOSED','INVOICED'))::int AS attended,
        COUNT(t.id) FILTER (WHERE t."closedAt" >= ${start} AND t.status IN ('CLOSED','INVOICED'))::int AS closed,
        COUNT(t.id) FILTER (WHERE t.status IN ('ASSIGNED','IN_PROGRESS','ON_HOLD'))::int AS pending,
        COUNT(t.id) FILTER (WHERE t.status IN ('ASSIGNED','IN_PROGRESS','ON_HOLD') AND t."slaDueAt" < now())::int AS overdue,
        (AVG(EXTRACT(EPOCH FROM (t."closedAt" - t."assignedAt")) / 3600)
          FILTER (WHERE t."closedAt" >= ${start} AND t.status IN ('CLOSED','INVOICED') AND t."assignedAt" IS NOT NULL))::float8 AS "avgHours",
        COUNT(t.id) FILTER (WHERE t."closedAt" >= ${start} AND t.status IN ('CLOSED','INVOICED') AND t."slaDueAt" IS NOT NULL AND t."closedAt" <= t."slaDueAt")::int AS "slaMet",
        COUNT(t.id) FILTER (WHERE t."closedAt" >= ${start} AND t.status IN ('CLOSED','INVOICED') AND t."slaDueAt" IS NOT NULL)::int AS "slaTotal",
        (AVG(f.rating) FILTER (WHERE t."closedAt" >= ${start}))::float8 AS rating,
        COUNT(f.id) FILTER (WHERE t."closedAt" >= ${start})::int AS rated
      FROM "User" u
      LEFT JOIN "ServiceRequest" t ON t."assignedToId" = u.id
      LEFT JOIN "Feedback" f ON f."ticketId" = t.id
      WHERE u.role = 'ENGINEER' ${only}
      GROUP BY u.id, u.name, u."isActive"
      ORDER BY closed DESC, assigned DESC, u.name ASC`;

    // active engineers always; former ones only if they still had something to show
    const kept = rows.filter((r) => r.active || r.assigned + r.closed + r.pending > 0);
    const out = kept.map((r) => ({
      id: r.id,
      name: r.name,
      active: r.active,
      assigned: r.assigned,
      attended: r.attended,
      closed: r.closed,
      pending: r.pending,
      overdue: r.overdue,
      avgHoursToClose: r.avgHours === null ? null : Math.round(r.avgHours * 10) / 10,
      slaMetPct: r.slaTotal ? Math.round((r.slaMet / r.slaTotal) * 1000) / 10 : null,
      rating: r.rating === null ? null : Math.round(r.rating * 10) / 10,
      rated: r.rated,
    }));
    const t = (f: (r: (typeof out)[number]) => number) => out.reduce((s, r) => s + f(r), 0);
    return {
      since: start,
      months: n,
      rows: out,
      totals: { assigned: t((r) => r.assigned), attended: t((r) => r.attended), closed: t((r) => r.closed), pending: t((r) => r.pending), overdue: t((r) => r.overdue) },
    };
  }
}
