import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import type { ReportResult } from './report.types.js';

export interface Range {
  from: Date;
  to: Date;
}

const UNITS = ['day', 'week', 'month', 'year'] as const;
type Unit = (typeof UNITS)[number];

export function parseRange(from?: string, to?: string): Range {
  const now = new Date();
  const f = from ? new Date(`${from.slice(0, 10)}T00:00:00`) : new Date(now.getFullYear(), now.getMonth(), 1);
  const t = to ? new Date(`${to.slice(0, 10)}T23:59:59.999`) : now;
  if (Number.isNaN(f.getTime()) || Number.isNaN(t.getTime()) || f > t) throw new BadRequestException('Invalid date range');
  return { from: f, to: t };
}

function unitOf(v?: string): Unit {
  const u = (v ?? 'month') as Unit;
  if (!UNITS.includes(u)) throw new BadRequestException(`period must be one of ${UNITS.join(', ')}`);
  return u;
}

const sum = (rows: Record<string, unknown>[], key: string) =>
  Math.round(rows.reduce((s, r) => s + Number(r[key] ?? 0), 0) * 100) / 100;

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Per engineer: assigned, closed, pending, closure %, SLA %, avg resolution time, money collected, rating. */
  async staffPerformance({ from, to }: Range): Promise<ReportResult> {
    const rows = await this.prisma.$queryRaw<Record<string, number | string>[]>`
      SELECT u.id, u.name,
        COUNT(t.id)::int AS "assigned",
        COUNT(t.id) FILTER (WHERE t.status IN ('CLOSED', 'INVOICED'))::int AS "closed",
        COUNT(t.id) FILTER (WHERE t.status IN ('ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'))::int AS "pending",
        COUNT(t.id) FILTER (WHERE t."closedAt" IS NOT NULL AND t."slaDueAt" IS NOT NULL AND t."closedAt" <= t."slaDueAt")::int AS "slaMet",
        COALESCE(ROUND((AVG(EXTRACT(EPOCH FROM (t."closedAt" - t."assignedAt")) / 3600)
          FILTER (WHERE t."closedAt" IS NOT NULL))::numeric, 1), 0)::float8 AS "avgResolutionHours",
        COALESCE((SELECT SUM(p.amount) FROM "Payment" p
          WHERE p."collectedById" = u.id AND p."paidAt" BETWEEN ${from} AND ${to}), 0)::float8 AS "collected"
        ,(SELECT ROUND(AVG(f.rating)::numeric, 2) FROM "Feedback" f
          JOIN "ServiceRequest" t2 ON t2.id = f."ticketId"
          WHERE t2."assignedToId" = u.id AND f."createdAt" BETWEEN ${from} AND ${to})::float8 AS "avgRating"
      FROM "User" u
      LEFT JOIN "ServiceRequest" t ON t."assignedToId" = u.id AND t."assignedAt" BETWEEN ${from} AND ${to}
      WHERE u.role = 'ENGINEER' AND u."isActive" = true
      GROUP BY u.id, u.name
      ORDER BY "closed" DESC, u.name`;

    const data = rows.map((r) => ({
      ...r,
      closureRate: Number(r.assigned) ? Math.round((Number(r.closed) / Number(r.assigned)) * 1000) / 10 : 0,
      slaRate: Number(r.closed) ? Math.round((Number(r.slaMet) / Number(r.closed)) * 1000) / 10 : 0,
    }));

    return {
      title: 'Staff performance',
      columns: [
        { key: 'name', header: 'Engineer', width: 24 },
        { key: 'assigned', header: 'Assigned', type: 'number' },
        { key: 'closed', header: 'Closed', type: 'number' },
        { key: 'pending', header: 'Pending', type: 'number' },
        { key: 'closureRate', header: 'Closure %', type: 'percent' },
        { key: 'slaRate', header: 'SLA met %', type: 'percent' },
        { key: 'avgResolutionHours', header: 'Avg resolution (h)', type: 'number', width: 20 },
        { key: 'collected', header: 'Collected (₹)', type: 'money', width: 16 },
        { key: 'avgRating', header: 'Avg rating (1-5)', type: 'number' },
      ],
      rows: data,
      totals: {
        assigned: sum(data, 'assigned'),
        closed: sum(data, 'closed'),
        pending: sum(data, 'pending'),
        collected: sum(data, 'collected'),
      },
    };
  }

  /** Calls created / closed / pending per day, week, month or year, plus ageing of pending calls. */
  async callsSummary({ from, to }: Range, period?: string): Promise<ReportResult> {
    const unit = unitOf(period ?? 'day');
    const rows = await this.prisma.$queryRaw<Record<string, unknown>[]>`
      SELECT date_trunc(${unit}, t."createdAt")::date AS "period",
        COUNT(*)::int AS "created",
        COUNT(*) FILTER (WHERE t.status IN ('CLOSED', 'INVOICED'))::int AS "closed",
        COUNT(*) FILTER (WHERE t.status IN ('NEW', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'))::int AS "pending",
        COUNT(*) FILTER (WHERE t.status = 'CANCELLED')::int AS "cancelled"
      FROM "ServiceRequest" t
      WHERE t."createdAt" BETWEEN ${from} AND ${to}
      GROUP BY 1
      ORDER BY 1`;

    const [ageing] = await this.prisma.$queryRaw<Record<string, number>[]>`
      SELECT
        COUNT(*) FILTER (WHERE now() - t."createdAt" <= interval '2 days')::int AS "d0to2",
        COUNT(*) FILTER (WHERE now() - t."createdAt" > interval '2 days' AND now() - t."createdAt" <= interval '7 days')::int AS "d3to7",
        COUNT(*) FILTER (WHERE now() - t."createdAt" > interval '7 days' AND now() - t."createdAt" <= interval '15 days')::int AS "d8to15",
        COUNT(*) FILTER (WHERE now() - t."createdAt" > interval '15 days')::int AS "d15plus"
      FROM "ServiceRequest" t
      WHERE t.status IN ('NEW', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD')`;

    return {
      title: 'Call summary',
      columns: [
        { key: 'period', header: `Period (${unit})`, type: 'date', width: 16 },
        { key: 'created', header: 'Total calls', type: 'number' },
        { key: 'closed', header: 'Closed', type: 'number' },
        { key: 'pending', header: 'Pending', type: 'number' },
        { key: 'cancelled', header: 'Cancelled', type: 'number' },
      ],
      rows,
      totals: { created: sum(rows, 'created'), closed: sum(rows, 'closed'), pending: sum(rows, 'pending'), cancelled: sum(rows, 'cancelled') },
      extra: { pendingAgeing: ageing },
    };
  }

  /** Money collected by date, staff and payment mode, plus outstanding receivables. */
  async collections({ from, to }: Range): Promise<ReportResult> {
    const rows = await this.prisma.$queryRaw<Record<string, unknown>[]>`
      SELECT p."paidAt"::date AS "date", u.name AS "collectedBy", p.mode::text AS "mode",
        COUNT(*)::int AS "count", SUM(p.amount)::float8 AS "amount"
      FROM "Payment" p
      JOIN "User" u ON u.id = p."collectedById"
      WHERE p."paidAt" BETWEEN ${from} AND ${to}
      GROUP BY 1, 2, 3
      ORDER BY 1, 2`;

    const byMode: Record<string, number> = {};
    for (const r of rows) byMode[String(r.mode)] = (byMode[String(r.mode)] ?? 0) + Number(r.amount);

    const [out] = await this.prisma.$queryRaw<{ outstanding: number }[]>`
      SELECT COALESCE(SUM(i.total - i."amountPaid"), 0)::float8 AS "outstanding"
      FROM "Invoice" i WHERE i.status IN ('UNPAID', 'PARTIAL')`;

    return {
      title: 'Collections',
      columns: [
        { key: 'date', header: 'Date', type: 'date', width: 14 },
        { key: 'collectedBy', header: 'Collected by', width: 22 },
        { key: 'mode', header: 'Mode', width: 14 },
        { key: 'count', header: 'Receipts', type: 'number' },
        { key: 'amount', header: 'Amount (₹)', type: 'money', width: 16 },
      ],
      rows,
      totals: { count: sum(rows, 'count'), amount: sum(rows, 'amount') },
      extra: { byMode, outstanding: out?.outstanding ?? 0 },
    };
  }

  /** Customer-wise billed sales and service, grouped weekly, monthly or yearly. */
  async customerSalesService({ from, to }: Range, period?: string, customerId?: string): Promise<ReportResult> {
    const unit = unitOf(period);
    const customerFilter = customerId ? Prisma.sql`AND c.id = ${customerId}` : Prisma.empty;
    const rows = await this.prisma.$queryRaw<Record<string, unknown>[]>`
      SELECT date_trunc(${unit}, i."invoiceDate")::date AS "period",
        c.name AS "customer", c.mobile AS "mobile",
        COALESCE(SUM(i.total) FILTER (WHERE i.type = 'SALES'), 0)::float8 AS "sales",
        COALESCE(SUM(i.total) FILTER (WHERE i.type = 'SERVICE'), 0)::float8 AS "service",
        COALESCE(SUM(i.total), 0)::float8 AS "total",
        COALESCE(SUM(i."amountPaid"), 0)::float8 AS "received",
        COUNT(i."ticketId")::int AS "serviceCalls"
      FROM "Invoice" i
      JOIN "Customer" c ON c.id = i."customerId"
      WHERE i.status <> 'CANCELLED' AND i."invoiceDate" BETWEEN ${from} AND ${to} ${customerFilter}
      GROUP BY 1, c.id, c.name, c.mobile
      ORDER BY 1, "total" DESC`;

    return {
      title: `Customer-wise sales & service (${unit}ly)`,
      columns: [
        { key: 'period', header: `Period (${unit})`, type: 'date', width: 16 },
        { key: 'customer', header: 'Customer', width: 28 },
        { key: 'mobile', header: 'Mobile', width: 14 },
        { key: 'sales', header: 'Sales (₹)', type: 'money', width: 14 },
        { key: 'service', header: 'Service (₹)', type: 'money', width: 14 },
        { key: 'total', header: 'Total (₹)', type: 'money', width: 14 },
        { key: 'received', header: 'Received (₹)', type: 'money', width: 14 },
        { key: 'serviceCalls', header: 'Service calls', type: 'number' },
      ],
      rows,
      totals: { sales: sum(rows, 'sales'), service: sum(rows, 'service'), total: sum(rows, 'total'), received: sum(rows, 'received'), serviceCalls: sum(rows, 'serviceCalls') },
    };
  }

  async sparesConsumption({ from, to }: Range): Promise<ReportResult> {
    const rows = await this.prisma.$queryRaw<Record<string, unknown>[]>`
      SELECT sp."partNo" AS "partNo", sp.name AS "name",
        SUM(ts.qty)::int AS "qty",
        COALESCE(SUM(ts.qty) FILTER (WHERE ts.chargeable), 0)::int AS "chargeableQty",
        COALESCE(SUM(ts.qty) FILTER (WHERE NOT ts.chargeable), 0)::int AS "freeQty",
        COALESCE(SUM(ts.qty * ts."unitPrice") FILTER (WHERE ts.chargeable), 0)::float8 AS "chargeableValue",
        COALESCE(SUM(ts.qty * ts."unitPrice") FILTER (WHERE NOT ts.chargeable), 0)::float8 AS "freeValue",
        sp."stockQty" AS "inStock"
      FROM "TicketSpare" ts
      JOIN "SparePart" sp ON sp.id = ts."sparePartId"
      WHERE ts."createdAt" BETWEEN ${from} AND ${to}
      GROUP BY sp.id, sp."partNo", sp.name, sp."stockQty"
      ORDER BY "qty" DESC`;

    return {
      title: 'Spares consumption',
      columns: [
        { key: 'partNo', header: 'Part no.', width: 14 },
        { key: 'name', header: 'Part', width: 28 },
        { key: 'qty', header: 'Total used', type: 'number' },
        { key: 'chargeableQty', header: 'Chargeable qty', type: 'number' },
        { key: 'freeQty', header: 'Warranty/AMC qty', type: 'number', width: 18 },
        { key: 'chargeableValue', header: 'Chargeable value (₹)', type: 'money', width: 20 },
        { key: 'freeValue', header: 'Free value (₹)', type: 'money', width: 16 },
        { key: 'inStock', header: 'In stock now', type: 'number' },
      ],
      rows,
      totals: { qty: sum(rows, 'qty'), chargeableValue: sum(rows, 'chargeableValue'), freeValue: sum(rows, 'freeValue') },
    };
  }

  /** Engineer-wise totals (rejected entries left out) for the money reports below. */
  private moneyByEngineer(rows: { engineer: string; amount: number; amountType: string; status: string }[]) {
    const by = new Map<string, { engineer: string; entries: number; gst: number; job: number; pending: number; approved: number; closed: number; total: number }>();
    for (const r of rows) {
      if (r.status === 'REJECTED') continue;
      const e = by.get(r.engineer) ?? { engineer: r.engineer, entries: 0, gst: 0, job: 0, pending: 0, approved: 0, closed: 0, total: 0 };
      e.entries += 1;
      e.total += r.amount;
      if (r.amountType === 'GST') e.gst += r.amount; else e.job += r.amount;
      if (r.status === 'PENDING') e.pending += r.amount;
      else if (r.status === 'APPROVED') e.approved += r.amount;
      else if (r.status === 'CLOSED') e.closed += r.amount;
      by.set(r.engineer, e);
    }
    const r2 = (v: number) => Math.round(v * 100) / 100;
    return [...by.values()].map((e) => ({ ...e, gst: r2(e.gst), job: r2(e.job), pending: r2(e.pending), approved: r2(e.approved), closed: r2(e.closed), total: r2(e.total) })).sort((a, b) => b.total - a.total);
  }

  private tidy = (v: unknown) => String(v ?? '').toLowerCase().replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

  /** Every amount engineers collected from customers, grouped by engineer, with engineer-wise totals above. */
  async engineerCollections({ from, to }: Range): Promise<ReportResult> {
    const rows = await this.prisma.$queryRaw<Record<string, any>[]>`
      SELECT u.name AS "engineer", c."voucherNo", c."collectedAt" AS "date", COALESCE(cu.name, '') AS "customer",
             c.description, c."invoiceNo", c."paymentMode"::text AS "mode", c."amountType"::text AS "amountType",
             c.amount::float8 AS "amount", c.status::text AS "status"
      FROM "EngineerCollection" c JOIN "User" u ON u.id = c."staffId" LEFT JOIN "Customer" cu ON cu.id = c."customerId"
      WHERE c.status <> 'REJECTED' AND c."collectedAt" BETWEEN ${from} AND ${to}
      ORDER BY u.name, c."collectedAt"`;
    const data = rows.map((r) => ({ ...r, mode: this.tidy(r.mode), amountType: r.amountType === 'GST' ? 'GST' : 'Job', status: this.tidy(r.status) }));
    return {
      title: 'Engineer-wise collected amount',
      columns: [
        { key: 'engineer', header: 'Engineer', width: 20 },
        { key: 'voucherNo', header: 'Voucher', width: 18 },
        { key: 'date', header: 'Date', type: 'date' },
        { key: 'customer', header: 'Customer', width: 22 },
        { key: 'description', header: 'Description', width: 28 },
        { key: 'invoiceNo', header: 'Invoice no.', width: 14 },
        { key: 'mode', header: 'Payment type' },
        { key: 'amountType', header: 'Amount type' },
        { key: 'amount', header: 'Amount (₹)', type: 'money' },
        { key: 'status', header: 'Status' },
      ],
      rows: data,
      totals: { amount: sum(data, 'amount') },
      extra: { byEngineer: this.moneyByEngineer(rows as never) },
    };
  }

  /** Every expense engineers claimed from the company, grouped by engineer, with engineer-wise totals above. */
  async engineerReimbursements({ from, to }: Range): Promise<ReportResult> {
    const rows = await this.prisma.$queryRaw<Record<string, any>[]>`
      SELECT u.name AS "engineer", r."voucherNo", r."spentAt" AS "date", r.description, r.particular,
             r."paymentMode"::text AS "mode", r."amountType"::text AS "amountType", COALESCE(r.narration, '') AS "narration",
             r.amount::float8 AS "amount", r.status::text AS "status"
      FROM "Reimbursement" r JOIN "User" u ON u.id = r."staffId"
      WHERE r.status <> 'REJECTED' AND r."spentAt" BETWEEN ${from}::date AND ${to}::date
      ORDER BY u.name, r."spentAt"`;
    const data = rows.map((r) => ({ ...r, mode: this.tidy(r.mode), amountType: r.amountType === 'GST' ? 'GST' : 'Job', status: this.tidy(r.status) }));
    return {
      title: 'Engineer-wise reimbursement',
      columns: [
        { key: 'engineer', header: 'Engineer', width: 20 },
        { key: 'voucherNo', header: 'Voucher', width: 18 },
        { key: 'date', header: 'Date', type: 'date' },
        { key: 'description', header: 'Description', width: 26 },
        { key: 'particular', header: 'Particular', width: 22 },
        { key: 'mode', header: 'Payment type' },
        { key: 'amountType', header: 'Amount type' },
        { key: 'narration', header: 'Narration', width: 26 },
        { key: 'amount', header: 'Amount (₹)', type: 'money' },
        { key: 'status', header: 'Status' },
      ],
      rows: data,
      totals: { amount: sum(data, 'amount') },
      extra: { byEngineer: this.moneyByEngineer(rows as never) },
    };
  }

  async tada({ from, to }: Range): Promise<ReportResult> {
    const rows = await this.prisma.$queryRaw<Record<string, unknown>[]>`
      SELECT u.name AS "staff",
        COUNT(c.id)::int AS "claims",
        COALESCE(SUM(c."totalTa"), 0)::float8 AS "ta",
        COALESCE(SUM(c."totalDa"), 0)::float8 AS "da",
        COALESCE(SUM(c."totalOther"), 0)::float8 AS "other",
        COALESCE(SUM(c."totalAmount"), 0)::float8 AS "claimed",
        COALESCE(SUM(c."approvedAmount") FILTER (WHERE c.status IN ('APPROVED', 'PAID')), 0)::float8 AS "approved",
        COALESCE(SUM(c."approvedAmount") FILTER (WHERE c.status = 'PAID'), 0)::float8 AS "paid",
        (SELECT COUNT(*) FROM "ServiceRequest" t
          WHERE t."assignedToId" = u.id AND t."closedAt" BETWEEN ${from} AND ${to})::int AS "callsClosed"
      FROM "User" u
      JOIN "TaDaClaim" c ON c."staffId" = u.id AND c.status <> 'DRAFT'
        AND c."periodFrom" >= ${from}::date AND c."periodTo" <= ${to}::date
      GROUP BY u.id, u.name
      ORDER BY "claimed" DESC`;

    const data = rows.map((r) => ({
      ...r,
      costPerCall: Number(r.callsClosed) ? Math.round((Number(r.approved) / Number(r.callsClosed)) * 100) / 100 : 0,
    }));

    return {
      title: 'TA/DA',
      columns: [
        { key: 'staff', header: 'Staff', width: 22 },
        { key: 'claims', header: 'Claims', type: 'number' },
        { key: 'ta', header: 'TA (₹)', type: 'money' },
        { key: 'da', header: 'DA (₹)', type: 'money' },
        { key: 'other', header: 'Other (₹)', type: 'money' },
        { key: 'claimed', header: 'Claimed (₹)', type: 'money', width: 14 },
        { key: 'approved', header: 'Approved (₹)', type: 'money', width: 14 },
        { key: 'paid', header: 'Paid (₹)', type: 'money' },
        { key: 'callsClosed', header: 'Calls closed', type: 'number' },
        { key: 'costPerCall', header: 'Cost per call (₹)', type: 'money', width: 16 },
      ],
      rows: data,
      totals: { claimed: sum(data, 'claimed'), approved: sum(data, 'approved'), paid: sum(data, 'paid') },
    };
  }
}
