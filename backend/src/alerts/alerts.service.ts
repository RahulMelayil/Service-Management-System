import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ModuleAccessService } from '../access/module-access.service.js';
import { D, money } from '../common/money.js';
import { istDate } from '../common/dates.js';
import { overdueWhere } from '../invoices/credit.js';
import { overduePurchaseWhere } from '../purchasing/overdue.js';
import type { AuthUser } from '../common/types.js';
import type { ModuleKey } from '../access/modules.js';

export interface Alert {
  id: string;
  severity: 'error' | 'warning' | 'info';
  title: string;
  detail?: string;
  count: number;
  link: string;
}

const RANK = { error: 0, warning: 1, info: 2 } as const;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const OPEN = ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'] as const;

/**
 * What needs this person's attention right now, worked out fresh from the data each time.
 * Each alert is only produced for someone whose role has the module it belongs to, so an alert never
 * shows figures that person could not open from the menu.
 */
@Injectable()
export class AlertsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ModuleAccessService,
  ) {}

  async forUser(user: AuthUser): Promise<Alert[]> {
    const mods = new Set<string>(await this.access.modulesFor(user.role));
    const can = (m: ModuleKey) => user.role === 'SUPER_ADMIN' || mods.has(m);
    const manager = user.role === 'SUPER_ADMIN' || user.role === 'SERVICE_HEAD';
    const now = new Date();
    const today = istDate(0);
    const out: Alert[] = [];
    const add = (a: Alert) => { if (a.count > 0) out.push(a); };

    if (user.role === 'CUSTOMER') {
      if (can('myInvoices')) {
        const late = await this.prisma.invoice.findMany({ where: { customer: { userId: user.id }, ...overdueWhere() }, select: { total: true, amountPaid: true } });
        const amount = money(late.reduce((s, i) => s.plus(i.total).minus(i.amountPaid), D(0)));
        add({ id: 'my-overdue', severity: 'error', title: 'Payment overdue', detail: `${plural(late.length, 'job card')} past the due date, ₹${amount} to pay`, count: late.length, link: '/my-invoices' });
      }
      return out;
    }

    // ---- service requests ----
    if (user.role === 'ENGINEER') {
      const [late, notStarted] = await Promise.all([
        this.prisma.serviceRequest.count({ where: { assignedToId: user.id, status: { in: [...OPEN] }, slaDueAt: { lt: now } } }),
        this.prisma.serviceRequest.count({ where: { assignedToId: user.id, status: 'ASSIGNED' } }),
      ]);
      add({ id: 'my-late', severity: 'error', title: 'Your calls are past their time limit', detail: plural(late, 'call') + ' overdue', count: late, link: '/tickets?bucket=overdue' });
      add({ id: 'my-new', severity: 'warning', title: 'Calls waiting for you to start', detail: plural(notStarted, 'call') + ' assigned and not started', count: notStarted, link: '/tickets?bucket=open' });
    }
    if (manager) {
      const [unassigned, late] = await Promise.all([
        this.prisma.serviceRequest.count({ where: { status: 'NEW' } }),
        this.prisma.serviceRequest.count({ where: { status: { in: ['NEW', ...OPEN] }, slaDueAt: { lt: now } } }),
      ]);
      add({ id: 'unassigned', severity: 'warning', title: 'Calls not assigned to an engineer', detail: plural(unassigned, 'call') + ' waiting', count: unassigned, link: '/tickets?bucket=unassigned' });
      add({ id: 'sla', severity: 'error', title: 'Calls past their time limit', detail: plural(late, 'call') + ' overdue', count: late, link: '/tickets?bucket=overdue' });
    }

    // ---- calls handed over, and money waiting for approval ----
    if (manager) {
      const [handovers, collections, claims] = await Promise.all([
        this.prisma.handoverRequest.count({ where: { status: 'PENDING' } }),
        this.prisma.engineerCollection.count({ where: { status: 'PENDING' } }),
        this.prisma.reimbursement.count({ where: { status: 'PENDING' } }),
      ]);
      add({ id: 'handover', severity: 'warning', title: 'Handover requests waiting', detail: plural(handovers, 'engineer') + ' asking to pass a call on', count: handovers, link: '/tickets?bucket=handover' });
      if (can('collections')) add({ id: 'collections-pending', severity: 'warning', title: 'Collected amounts to approve', detail: plural(collections, 'entry', 'entries') + ' waiting for you', count: collections, link: '/collections?status=PENDING' });
      if (can('reimbursements')) add({ id: 'reimb-pending', severity: 'warning', title: 'Reimbursements to approve', detail: plural(claims, 'claim') + ' waiting for you', count: claims, link: '/reimbursements?status=PENDING' });
    }

    // ---- parts away at service centres ----
    if (can('serviceCentres')) {
      const away = ['SENT', 'IN_REPAIR', 'REPAIRED', 'REPLACED', 'REJECTED'] as const;
      const [late, long] = await Promise.all([
        this.prisma.externalRepair.count({ where: { status: { in: [...away] }, expectedBackAt: { lt: today } } }),
        this.prisma.externalRepair.count({ where: { status: { in: [...away] }, sentAt: { lt: new Date(now.getTime() - 14 * 86_400_000) }, OR: [{ expectedBackAt: null }, { expectedBackAt: { gte: today } }] } }),
      ]);
      add({ id: 'centre-late', severity: 'error', title: 'Parts overdue from service centres', detail: plural(late, 'part') + ' past the date the centre promised', count: late, link: '/service-centres?view=atCentre' });
      add({ id: 'centre-long', severity: 'warning', title: 'Parts away for over 2 weeks', detail: plural(long, 'part') + ' still at a service centre', count: long, link: '/service-centres?view=atCentre' });
    }

    // ---- money owed to us ----
    if (can('invoices')) {
      const [late, blocked] = await Promise.all([
        this.prisma.invoice.findMany({ where: overdueWhere(), select: { total: true, amountPaid: true } }),
        this.prisma.invoice.groupBy({ by: ['customerId'], where: overdueWhere() }),
      ]);
      const amount = money(late.reduce((s, i) => s.plus(i.total).minus(i.amountPaid), D(0)));
      add({
        id: 'inv-overdue', severity: 'error', title: 'Customer payments overdue',
        detail: `${plural(late.length, 'job card')}, ₹${amount}. Billing is blocked for ${plural(blocked.length, 'customer')}`,
        count: late.length, link: '/invoices?payment=overdue',
      });
    }

    // ---- money we owe ----
    if (can('purchases')) {
      const [late, soon] = await Promise.all([
        this.prisma.purchaseInvoice.findMany({ where: overduePurchaseWhere(), select: { total: true, amountPaid: true } }),
        this.prisma.purchaseInvoice.findMany({ where: { status: { in: ['UNPAID', 'PARTIAL'] }, dueDate: { gte: today, lte: istDate(3) } }, select: { total: true, amountPaid: true } }),
      ]);
      const owed = (rows: { total: any; amountPaid: any }[]) => money(rows.reduce((s, i) => s.plus(i.total).minus(i.amountPaid), D(0)));
      add({ id: 'dealer-overdue', severity: 'error', title: 'Payments to dealers overdue', detail: `${plural(late.length, 'invoice')}, ₹${owed(late)} past the credit period`, count: late.length, link: '/purchases?payment=overdue' });
      add({ id: 'dealer-soon', severity: 'warning', title: 'Dealer payments due in 3 days', detail: `${plural(soon.length, 'invoice')}, ₹${owed(soon)}`, count: soon.length, link: '/purchases?payment=unpaid' });
    }

    // ---- stock ----
    if (can('spares') || can('purchases')) {
      const low = await this.prisma.sparePart.findMany({ where: { stockQty: { lte: this.prisma.sparePart.fields.minStock } }, select: { name: true, stockQty: true }, orderBy: { stockQty: 'asc' } });
      const out = low.filter((p) => p.stockQty === 0).length;
      const names = low.slice(0, 3).map((p) => `${p.name} (${p.stockQty})`).join(', ');
      add({
        id: 'low-stock', severity: out > 0 ? 'error' : 'warning', title: 'Purchase needed: spare parts at minimum stock',
        detail: `${plural(low.length, 'part')} at or below the minimum${out ? `, ${out} out of stock` : ''}: ${names}${low.length > 3 ? '…' : ''}`,
        count: low.length, link: '/spares?lowStock=1',
      });
    }

    // ---- AMC ----
    if (can('amc')) {
      const expiring = await this.prisma.amcContract.count({ where: { endDate: { gte: today, lte: istDate(30) }, renewal: { is: null } } });
      add({ id: 'amc-expiring', severity: 'warning', title: 'AMC contracts expiring soon', detail: `${plural(expiring, 'contract')} ending within 30 days and not renewed`, count: expiring, link: '/amc?expiring=30' });
    }

    // ---- estimates ----
    if (can('estimates')) {
      const [due, overdue] = await Promise.all([
        this.prisma.estimate.count({ where: { status: 'OPEN', nextFollowUpAt: { lte: today } } }),
        this.prisma.estimate.count({ where: { status: 'OPEN', nextFollowUpAt: { lt: today } } }),
      ]);
      add({ id: 'est-followup', severity: overdue > 0 ? 'error' : 'warning', title: 'Estimate follow-ups due', detail: `${plural(due, 'estimate')} to chase${overdue ? `, ${overdue} overdue` : ''}`, count: due, link: '/estimates?followUp=due' });
    }

    // ---- TA/DA ----
    if (can('tada')) {
      if (manager) {
        const waiting = await this.prisma.taDaClaim.count({ where: { status: 'SUBMITTED' } });
        add({ id: 'tada-approve', severity: 'info', title: 'TA/DA claims to approve', detail: plural(waiting, 'claim') + ' waiting for your decision', count: waiting, link: '/tada' });
      }
      if (user.role === 'SALES' || user.role === 'SUPER_ADMIN') {
        const toPay = await this.prisma.taDaClaim.count({ where: { status: 'APPROVED' } });
        add({ id: 'tada-pay', severity: 'info', title: 'Approved TA/DA claims to pay', detail: plural(toPay, 'claim') + ' approved and unpaid', count: toPay, link: '/tada' });
      }
      const rejected = await this.prisma.taDaClaim.count({ where: { staffId: user.id, status: 'REJECTED' } });
      add({ id: 'tada-rejected', severity: 'warning', title: 'Your TA/DA claim was rejected', detail: 'Reopen it, correct it and submit again', count: rejected, link: '/tada' });
    }

    return out.sort((a, b) => RANK[a.severity] - RANK[b.severity]);
  }
}
