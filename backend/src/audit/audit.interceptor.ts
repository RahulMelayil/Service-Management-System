import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from './audit.service.js';
import type { AuthUser } from '../common/types.js';

interface Kind {
  entity: string;
  /** Reads the record as it is right now; used before and after the change. */
  load: (id: string) => Promise<Record<string, unknown> | null>;
  label: (r: Record<string, unknown>) => string;
}

/** Every POST that edits something (as opposed to creating it). PATCH, PUT and DELETE are always logged. */
const EDIT_ACTIONS = new Set(['cancel', 'reset-password', 'adjust-stock', 'assign', 'auto-assign', 'renew', 'convert', 'change-password', 'approve', 'reject', 'close']);
const SKIP_FIRST = new Set(['devices', 'notifications']); // push tokens and read-marks are housekeeping, not business edits
const IGNORE_FIELDS = new Set(['updatedAt', 'createdAt', 'passwordHash']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const str = (v: unknown) => (v == null ? '' : String(v));

/** A value as it should be compared and stored: dates as ISO text, money as text, invoice lines as readable strings. */
function norm(key: string, v: unknown): unknown {
  if (v instanceof Date) return v.toISOString();
  if (key === 'items' && Array.isArray(v)) {
    return v.map((i: Record<string, unknown>) => `${str(i.description)} × ${str(i.qty)} ${str(i.unit)} @ ₹${str(i.unitPrice)} + ${str(i.gstRate)}% GST`);
  }
  if (v && typeof v === 'object' && 'toFixed' in v) return String(v); // Decimal
  return v;
}

function clean(rec: Record<string, unknown> | null) {
  if (!rec) return null;
  return Object.fromEntries(Object.entries(rec).filter(([k]) => !IGNORE_FIELDS.has(k)).map(([k, v]) => [k, norm(k, v)]));
}

function diff(before: Record<string, unknown> | null, after: Record<string, unknown> | null) {
  const a = clean(before) ?? {};
  const b = clean(after) ?? {};
  const out: Record<string, { from: unknown; to: unknown }> = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null)) out[k] = { from: a[k] ?? null, to: b[k] ?? null };
  }
  return out;
}

/** What was submitted, with secrets removed and long values (signatures, images) cut short. */
function sanitize(v: unknown, depth = 0): unknown {
  if (v == null || depth > 4) return v;
  if (typeof v === 'string') return v.length > 300 ? `${v.slice(0, 300)}…` : v;
  if (Array.isArray(v)) return v.slice(0, 50).map((x) => sanitize(x, depth + 1));
  if (typeof v === 'object') {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, /password|token|secret|signature/i.test(k) ? '[hidden]' : sanitize(x, depth + 1)]));
  }
  return v;
}

/**
 * Writes an audit entry for every edit and every deletion made through the API, whoever makes it.
 * It sits in one place so no screen or endpoint can forget to log: new routes are covered automatically.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly log = new Logger('Audit');
  private readonly kinds: Record<string, Kind>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {
    const p = this.prisma;
    this.kinds = {
      customers: { entity: 'Customer', load: (id) => p.customer.findUnique({ where: { id } }), label: (r) => str(r.name) },
      'customer-branches': { entity: 'Customer branch', load: (id) => p.customerBranch.findUnique({ where: { id } }), label: (r) => str(r.name) },
      assets: { entity: 'Customer asset', load: (id) => p.customerAsset.findUnique({ where: { id } }), label: (r) => str(r.serialNo) || str(r.id).slice(0, 8) },
      users: { entity: 'User', load: (id) => p.user.findUnique({ where: { id } }), label: (r) => `${str(r.name)} (${str(r.mobile)})` },
      invoices: { entity: 'Invoice', load: (id) => p.invoice.findUnique({ where: { id }, include: { items: true } }), label: (r) => str(r.invoiceNo) },
      estimates: { entity: 'Estimate', load: (id) => p.estimate.findUnique({ where: { id }, include: { items: true } }), label: (r) => str(r.estimateNo) },
      dealers: { entity: 'Dealer', load: (id) => p.dealer.findUnique({ where: { id } }), label: (r) => str(r.name) },
      purchases: { entity: 'Purchase invoice', load: (id) => p.purchaseInvoice.findUnique({ where: { id } }), label: (r) => str(r.invoiceNo) },
      'spare-parts': { entity: 'Spare part', load: (id) => p.sparePart.findUnique({ where: { id } }), label: (r) => `${str(r.partNo)} ${str(r.name)}` },
      products: { entity: 'Product', load: (id) => p.product.findUnique({ where: { id } }), label: (r) => `${str(r.brand)} ${str(r.model)}` },
      'tada/policies': { entity: 'TA/DA policy', load: (id) => p.taDaPolicy.findUnique({ where: { id } }), label: (r) => str(r.grade) },
      'tada/claims': { entity: 'TA/DA claim', load: (id) => p.taDaClaim.findUnique({ where: { id } }), label: (r) => str(r.claimNo) },
      tickets: { entity: 'Service request', load: (id) => p.serviceRequest.findUnique({ where: { id } }), label: (r) => str(r.ticketNo) },
      amc: { entity: 'AMC contract', load: (id) => p.amcContract.findUnique({ where: { id } }), label: (r) => str(r.contractNo) },
      'customer-sections': { entity: 'Customer section', load: (id) => p.customerSection.findUnique({ where: { id } }), label: (r) => str(r.name) },
      'service-centres': { entity: 'Service centre', load: (id) => p.serviceCentre.findUnique({ where: { id } }), label: (r) => str(r.name) },
      'external-repairs': { entity: 'Service centre job', load: (id) => p.externalRepair.findUnique({ where: { id } }), label: (r) => `${str(r.component)} (${str(r.status)})` },
      collections: { entity: 'Collected amount', load: (id) => p.engineerCollection.findUnique({ where: { id } }), label: (r) => `${str(r.voucherNo)} · ${str(r.invoiceNo)}` },
      reimbursements: { entity: 'Reimbursement', load: (id) => p.reimbursement.findUnique({ where: { id } }), label: (r) => `${str(r.voucherNo)} · ${str(r.particular)}` },
      handovers: { entity: 'Handover request', load: (id) => p.handoverRequest.findUnique({ where: { id } }), label: (r) => str(r.reason).slice(0, 60) },
      branches: { entity: 'Company branch', load: (id) => p.branch.findUnique({ where: { id } }), label: (r) => str(r.name) },
    };
  }

  /** Which record a request touches, or null when the request is not an edit or delete. */
  private target(method: string, url: string) {
    const segs = url.split('?')[0].replace(/^\/api\/v1/, '').split('/').filter(Boolean);
    if (segs.length === 0 || SKIP_FIRST.has(segs[0])) return null;

    const last = segs[segs.length - 1];
    const isEditPost = method === 'POST' && EDIT_ACTIONS.has(last);
    if (!(method === 'PATCH' || method === 'PUT' || method === 'DELETE' || isEditPost)) return null;

    const keyLen = segs[0] === 'tada' ? 2 : 1;
    const key = segs.slice(0, keyLen).join('/');
    const rest = segs.slice(keyLen);
    const id = rest[0] && UUID.test(rest[0]) ? rest[0] : undefined;
    const detail = (id ? rest.slice(1) : rest).join('/') || undefined; // e.g. "status", "spares/<line id>"
    const action = method === 'DELETE' ? 'DELETE' : method === 'POST' ? last.toUpperCase().replace(/-/g, '_') : 'UPDATE';
    return { key, kind: this.kinds[key], id, detail: isEditPost && detail === last ? undefined : detail, action, rawKey: segs[0] };
  }

  async intercept(ctx: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    if (ctx.getType() !== 'http') return next.handle();
    const req = ctx.switchToHttp().getRequest();
    const t = this.target(req.method, req.originalUrl ?? req.url);
    if (!t) return next.handle();

    const before = t.kind && t.id ? await t.kind.load(t.id).catch(() => null) : null;
    return next.handle().pipe(
      tap({
        next: () => {
          void this.write(req, t, before).catch((e) => this.log.warn(`could not write audit entry: ${(e as Error).message}`));
        },
      }),
    );
  }

  private async write(
    req: { method: string; originalUrl?: string; url: string; body?: unknown; ip?: string; user?: AuthUser },
    t: NonNullable<ReturnType<AuditInterceptor['target']>>,
    before: Record<string, unknown> | null,
  ) {
    const after = t.action !== 'DELETE' && t.kind && t.id ? await t.kind.load(t.id).catch(() => null) : null;
    const record = after ?? before;
    const body = (req.body ?? {}) as Record<string, unknown>;

    const changes = t.action === 'DELETE' ? clean(before) : diff(before, after);
    const u = req.user;
    await this.audit.record({
      userId: u?.id,
      userName: u?.name ?? 'Unknown',
      userRole: u?.role ?? 'UNKNOWN',
      action: t.action,
      entity: t.kind?.entity ?? (t.rawKey === 'me' ? 'Customer profile' : t.rawKey === 'dashboard' ? 'Dashboard access' : t.rawKey === 'access' ? 'Role access' : t.rawKey),
      entityId: t.id,
      label: t.rawKey === 'access' && body.module ? `${str(body.role)}: ${str(body.module)} ${body.allowed ? 'allowed' : 'blocked'}` : t.rawKey === 'dashboard' && body.section ? `${str(body.role)}: ${str(body.section)} ${body.allowed ? 'shown' : 'hidden'}` : record && t.kind ? t.kind.label(record) : str(body.grade ?? body.name ?? (t.rawKey === 'me' ? u?.name : '') ?? '') || null,
      detail: t.detail,
      changes: changes && Object.keys(changes).length > 0 ? (changes as object) : undefined,
      request: Object.keys(body).length > 0 ? (sanitize(body) as object) : undefined,
      method: req.method,
      path: (req.originalUrl ?? req.url).split('?')[0],
      ip: req.ip,
    });
  }
}
