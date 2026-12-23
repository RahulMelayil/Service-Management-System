import { SlaService } from '../sla/sla.service.js';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { NumberSeriesService } from '../common/number-series.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { computeTicketTotals } from '../common/money.js';
import { pageArgs } from '../common/pagination.js';
import { assertWithin, paymentLines } from '../common/payment-input.js';
import { recordStock } from '../catalog/stock.js';
import { companyInfo } from '../common/company.js';
import { nextVoucher } from '../common/vouchers.js';
import { ConfigService } from '@nestjs/config';
import type { AuthUser } from '../common/types.js';
import {
  Prisma,
  type CustomerAsset,
  type ServiceType,
  type TicketPriority,
  type TicketStatus,
} from '../generated/prisma/client.js';
import {
  AddChargeDto,
  AddSpareDto,
  ApproveHandoverDto,
  AssignTicketDto,
  CloseTicketDto,
  CreateTicketDto,
  HandoverRequestDto,
  ListHandoversQuery,
  ListTicketsQuery,
  PaymentsInputDto,
  RejectHandoverDto,
  UpdateStatusDto,
} from './dto/ticket.dto.js';

export const OPEN_STATUSES: TicketStatus[] = ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'];

/** Status changes allowed through PATCH /status. Assign, close and invoice have their own endpoints. */
const TRANSITIONS: Partial<Record<TicketStatus, TicketStatus[]>> = {
  NEW: ['CANCELLED'],
  ASSIGNED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['ON_HOLD'],
  ON_HOLD: ['IN_PROGRESS'],
};

const listInclude = {
  customer: { select: { id: true, name: true, mobile: true } },
  customerBranch: { select: { id: true, name: true } },
  section: { select: { id: true, name: true, inchargeName: true } },
  assignedTo: { select: { id: true, name: true } },
  asset: { select: { id: true, serialNo: true, product: { select: { brand: true, model: true, category: true } } } },
  handovers: { where: { status: 'PENDING' as const }, select: { id: true } }, // so the list can flag "handover requested"
  invoice: { select: { id: true, invoiceNo: true, status: true } },
} satisfies Prisma.ServiceRequestInclude;

const detailInclude = {
  customer: true,
  customerBranch: true,
  section: { select: { id: true, name: true, inchargeName: true } },
  createdBy: { select: { id: true, name: true } },
  externalRepairs: { orderBy: { sentAt: 'desc' as const }, include: { serviceCentre: { select: { id: true, name: true, mobile: true } } } },
  handovers: {
    orderBy: { createdAt: 'desc' as const },
    include: {
      requestedBy: { select: { id: true, name: true } },
      suggestedTo: { select: { id: true, name: true } },
      newEngineer: { select: { id: true, name: true } },
      decidedBy: { select: { id: true, name: true } },
    },
  },
  branch: { select: { id: true, name: true } },
  asset: { include: { product: true } },
  assignedTo: { select: { id: true, name: true, mobile: true } },
  assignedBy: { select: { id: true, name: true } },
  statusHistory: {
    orderBy: { createdAt: 'asc' },
    include: { changedBy: { select: { id: true, name: true, role: true } } },
  },
  spares: { include: { sparePart: { select: { id: true, partNo: true, name: true } } }, orderBy: { createdAt: 'asc' } },
  charges: { orderBy: { createdAt: 'asc' } },
  payments: { include: { collectedBy: { select: { id: true, name: true } } }, orderBy: { paidAt: 'asc' } },
  invoice: { select: { id: true, invoiceNo: true, status: true } },
  feedback: true,
} satisfies Prisma.ServiceRequestInclude;

/** Billed but not yet paid: the same requests that carry the "Payment pending" tag. */
export const paymentPendingWhere: Prisma.ServiceRequestWhereInput = {
  status: { in: ['CLOSED', 'INVOICED'] },
  OR: [
    { invoice: { is: { status: { in: ['UNPAID', 'PARTIAL'] } } } },
    { invoice: { is: null }, closeBillNo: { not: null }, OR: [{ closePaymentCollected: false }, { closePaymentCollected: null }] },
  ],
};

/**
 * "Payment collected" or "Payment pending" for a request whose job has been billed (the bill itself is raised in another
 * application, so closing records the bill number and whether the money was collected). Null while nothing is billed.
 */
export function paymentState(t: {
  closeBillNo: string | null;
  closePaymentCollected: boolean | null;
  invoice?: { status: string } | null;
}): 'PENDING' | 'COLLECTED' | null {
  if (t.invoice) return t.invoice.status === 'PAID' ? 'COLLECTED' : t.invoice.status === 'CANCELLED' ? null : 'PENDING';
  if (!t.closeBillNo) return null;
  return t.closePaymentCollected ? 'COLLECTED' : 'PENDING';
}

const pick = <T extends object, K extends keyof T>(o: T, keys: K[]) => Object.fromEntries(keys.map((k) => [k, o[k]])) as Pick<T, K>;

/**
 * What a customer may see of their own request: who is dealing with it, where it stands, the receipt and the job card.
 * Costs, bill figures, payments, spares, hand-overs and parts sent to service centres stay with the staff.
 */
function forCustomer<T extends Record<string, any>>(t: T) {
  const base = pick(t, ['id', 'ticketNo', 'status', 'problem', 'priority', 'serviceType', 'createdAt', 'updatedAt', 'closedAt', 'resolution',
    'itemDescription', 'serialNo', 'sectionIncharge', 'itemReceived', 'receivedAt', 'accessories', 'itemCondition', 'customer', 'customerBranch', 'section'] as any);
  return {
    ...base,
    asset: t.asset ? { id: t.asset.id, serialNo: t.asset.serialNo, product: t.asset.product ? pick(t.asset.product, ['brand', 'model', 'category'] as any) : null } : null,
    assignedTo: t.assignedTo ? pick(t.assignedTo, ['id', 'name', 'mobile'] as any) : null,
    invoice: t.invoice ? pick(t.invoice, ['id', 'invoiceNo'] as any) : null,
    feedback: t.feedback ?? null,
    statusHistory: [], // the work history stays with the staff
    // sections the staff screens read, left empty so nothing breaks
    spares: [], charges: [], payments: [], externalRepairs: [], handovers: [],
  };
}

export function detectServiceType(asset: CustomerAsset, now = new Date()): ServiceType {
  if (asset.amcEnd && asset.amcEnd >= now) return 'AMC';
  if (asset.warrantyEnd && asset.warrantyEnd >= now) return 'WARRANTY';
  return 'CHARGEABLE';
}

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly series: NumberSeriesService,
    private readonly notify: NotificationsService,
    private readonly config: ConfigService,
    private readonly sla: SlaService,
  ) {}

  // ---------- create / read ----------

  async create(dto: CreateTicketDto, actor: AuthUser) {
    let customerId = dto.customerId;
    let source = dto.source ?? 'PHONE';

    if (actor.role === 'CUSTOMER') {
      const own = await this.prisma.customer.findUnique({ where: { userId: actor.id } });
      if (!own) throw new ForbiddenException('No customer profile is linked to this login');
      customerId = own.id;
      source = 'PORTAL';
    }
    if (!customerId) throw new BadRequestException('customerId is required');

    const customer = await this.prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) throw new NotFoundException('Customer not found');

    // A customer with several branches must say which one is asking; the branch is recorded on the request and invoice.
    const branches = await this.prisma.customerBranch.findMany({ where: { customerId, isActive: true }, select: { id: true } });
    if (dto.customerBranchId && !branches.some((b) => b.id === dto.customerBranchId)) {
      throw new BadRequestException('That branch does not belong to this customer');
    }
    if (!dto.customerBranchId && branches.length > 0) {
      throw new BadRequestException('Select which branch this request is for');
    }

    if (dto.sectionId) {
      const sec = await this.prisma.customerSection.findFirst({ where: { id: dto.sectionId, customerId, isActive: true } });
      if (!sec) throw new BadRequestException('That section does not belong to this customer');
    }

    let serviceType: ServiceType = dto.serviceType ?? 'CHARGEABLE';
    let itemDescription = dto.itemDescription?.trim();
    let serialNo = dto.serialNo?.trim().toUpperCase(); // serial numbers are always kept in capitals
    if (dto.assetId) {
      const asset = await this.prisma.customerAsset.findFirst({ where: { id: dto.assetId, customerId }, include: { product: true } });
      if (!asset) throw new BadRequestException('This asset does not belong to the customer');
      if (!dto.serviceType) serviceType = detectServiceType(asset);
      // the product and serial number come from the asset unless the caller typed their own
      itemDescription ??= `${asset.product.brand} ${asset.product.model}`;
      serialNo ??= asset.serialNo ?? undefined;
    }

    // A customer whose AMC lists no particular equipment (e.g. kit we did not sell) is covered across the board.
    if (!dto.serviceType && serviceType === 'CHARGEABLE') {
      const today = new Date(new Date().toISOString().slice(0, 10));
      const blanket = await this.prisma.amcContract.findFirst({
        where: { customerId, assets: { none: {} }, startDate: { lte: today }, endDate: { gte: today }, renewal: { is: null } },
        select: { id: true },
      });
      if (blanket) serviceType = 'AMC';
    }

    const priority = dto.priority ?? 'MEDIUM';
    const now = new Date();
    const prefix = `SR-${now.getFullYear()}`;
    const slaHours = await this.sla.hoursFor(priority);
    const received = actor.role !== 'CUSTOMER' && !!dto.itemReceived; // a customer logging a request online has not handed anything over

    const ticket = await this.prisma.$transaction(async (tx) => {
      const n = await this.series.next(tx, prefix);
      const created = await tx.serviceRequest.create({
        data: {
          ticketNo: NumberSeriesService.format(prefix, n),
          customerId,
          assetId: dto.assetId,
          customerBranchId: dto.customerBranchId,
          sectionId: dto.sectionId,
          sectionIncharge: dto.sectionIncharge?.trim() || undefined,
          itemDescription,
          serialNo,
          itemReceived: received,
          accessories: received ? dto.accessories?.trim() || undefined : undefined,
          itemCondition: received ? dto.itemCondition?.trim() || undefined : undefined,
          receivedAt: received ? now : undefined,
          createdById: actor.id,
          branchId: dto.branchId ?? actor.branchId ?? undefined,
          serviceType,
          problem: dto.problem,
          priority,
          source,
          slaDueAt: new Date(now.getTime() + slaHours * 3_600_000),
        },
      });
      await tx.ticketStatusHistory.create({
        data: { ticketId: created.id, toStatus: 'NEW', changedById: actor.id, remarks: received ? 'Request created, item received from the customer' : 'Request created' },
      });
      return created;
    });
    void this.notify.emit({ type: 'TICKET_CREATED', ticketId: ticket.id });
    return ticket;
  }

  async findAll(q: ListTicketsQuery, actor: AuthUser) {
    const where: Prisma.ServiceRequestWhereInput = {};
    if (q.status) where.status = q.status;
    else if (q.open === 'true') where.status = { in: OPEN_STATUSES };
    else if (q.bucket) Object.assign(where, this.bucketWhere(q.bucket));
    if (q.assignedToId) where.assignedToId = q.assignedToId;
    if (q.customerId) where.customerId = q.customerId;
    if (q.customerBranchId) where.customerBranchId = q.customerBranchId;
    if (q.serviceType) where.serviceType = q.serviceType;
    const received: Prisma.DateTimeFilter = {};
    if (q.from) received.gte = new Date(q.from);
    if (q.to) received.lte = new Date(`${q.to.slice(0, 10)}T23:59:59.999`);
    if (q.minAgeDays) {
      // "older than N days" is about calls still waiting, so unless a status was asked for, look at the open ones
      const cutoff = new Date(Date.now() - q.minAgeDays * 86_400_000);
      received.lte = received.lte && received.lte < cutoff ? received.lte : cutoff;
      if (!where.status && !where.closedAt) where.status = { in: ['NEW', ...OPEN_STATUSES] };
    }
    if (Object.keys(received).length > 0) where.createdAt = received;
    if (q.search) {
      const s = q.search.trim();
      where.OR = [
        { ticketNo: { contains: s, mode: 'insensitive' } },
        { problem: { contains: s, mode: 'insensitive' } },
        { customer: { name: { contains: s, mode: 'insensitive' } } },
        { customer: { mobile: { contains: s } } },
        { itemDescription: { contains: s, mode: 'insensitive' } },
        { serialNo: { contains: s, mode: 'insensitive' } },
        { section: { name: { contains: s, mode: 'insensitive' } } },
      ];
    }
    this.applyScope(where, actor);

    const { page, limit, skip, take } = pageArgs(q);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.serviceRequest.findMany({
        where,
        include: listInclude,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.serviceRequest.count({ where }),
    ]);
    if (actor.role === 'CUSTOMER') return { items: items.map((t) => forCustomer(t)), total, page, limit };
    return { items: items.map((t) => ({ ...t, paymentState: paymentState(t) })), total, page, limit };
  }

  /** Everything about a request, for staff. Customers get the trimmed view from findOne. */
  private async loadOne(id: string, actor: AuthUser) {
    const ticket = await this.prisma.serviceRequest.findUnique({ where: { id }, include: detailInclude });
    if (!ticket) throw new NotFoundException('Ticket not found');
    this.assertCanView(ticket, actor);
    return { ...ticket, totals: computeTicketTotals(ticket), paymentState: paymentState(ticket) };
  }

  async findOne(id: string, actor: AuthUser) {
    const t = await this.loadOne(id, actor);
    if (actor.role !== 'CUSTOMER') return t;
    return { ...forCustomer(t), totals: { taxable: 0, tax: 0, total: 0, paid: 0, balance: 0 }, paymentState: null }; // zeros, so screens that expect totals never break
  }

  // ---------- workflow ----------

  async assign(id: string, dto: AssignTicketDto, actor: AuthUser) {
    const t = await this.getOr404(id);
    const allowed: TicketStatus[] = ['NEW', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'CLOSED'];
    if (!allowed.includes(t.status)) {
      throw new BadRequestException(`A ${t.status} ticket cannot be assigned`);
    }
    // A Service head can also attend calls, so they may assign a call to themselves as well as to an engineer.
    const engineer = await this.prisma.user.findFirst({
      where: { id: dto.engineerId, isActive: true, OR: [{ role: 'ENGINEER' }, { id: actor.id, role: { in: ['SERVICE_HEAD', 'SUPER_ADMIN'] } }] },
    });
    if (!engineer) throw new BadRequestException('Engineer not found or inactive');

    const reopening = t.status === 'CLOSED';
    const handingOver = ['IN_PROGRESS', 'ON_HOLD'].includes(t.status) || (t.status === 'ASSIGNED' && !!t.assignedToId && t.assignedToId !== engineer.id);
    const previous = handingOver && t.assignedToId ? await this.prisma.user.findUnique({ where: { id: t.assignedToId }, select: { name: true } }) : null;
    await this.prisma.$transaction([
      this.prisma.serviceRequest.update({
        where: { id },
        data: {
          status: 'ASSIGNED',
          assignedToId: engineer.id,
          assignedById: actor.id,
          assignedAt: new Date(),
          ...(reopening ? { closedAt: null } : {}),
        },
      }),
      this.prisma.ticketStatusHistory.create({
        data: {
          ticketId: id,
          fromStatus: t.status,
          toStatus: 'ASSIGNED',
          changedById: actor.id,
          remarks:
            dto.remarks ??
            (handingOver ? `Handed over${previous ? ` from ${previous.name}` : ''} to ${engineer.name}` : `${reopening ? 'Reopened and assigned' : 'Assigned'} to ${engineer.name}`),
        },
      }),
      // reassigning settles any handover request that was waiting on this call
      this.prisma.handoverRequest.updateMany({
        where: { ticketId: id, status: 'PENDING' },
        data: { status: 'APPROVED', decidedById: actor.id, decidedAt: new Date(), newEngineerId: engineer.id, decisionNote: 'Reassigned by the Service head' },
      }),
    ]);
    void this.notify.emit({ type: 'TICKET_ASSIGNED', ticketId: id });
    return this.findOne(id, actor);
  }

  async changeStatus(id: string, dto: UpdateStatusDto, actor: AuthUser) {
    const t = await this.getOr404(id);
    if (actor.role === 'ENGINEER' && t.assignedToId !== actor.id) {
      throw new ForbiddenException('This ticket is not assigned to you');
    }
    if (dto.status === 'CANCELLED' && actor.role === 'ENGINEER') {
      throw new ForbiddenException('Only the Service Head can cancel a request');
    }
    const next = TRANSITIONS[t.status] ?? [];
    if (!next.includes(dto.status)) {
      throw new BadRequestException(`Cannot change status from ${t.status} to ${dto.status}`);
    }
    await this.prisma.$transaction([
      this.prisma.serviceRequest.update({ where: { id }, data: { status: dto.status } }),
      this.prisma.ticketStatusHistory.create({
        data: { ticketId: id, fromStatus: t.status, toStatus: dto.status, changedById: actor.id, remarks: dto.remarks },
      }),
    ]);
    return this.findOne(id, actor);
  }

  async addSpare(id: string, dto: AddSpareDto, actor: AuthUser) {
    const t = await this.getEditable(id, actor);
    const part = await this.prisma.sparePart.findUnique({ where: { id: dto.sparePartId } });
    if (!part) throw new NotFoundException('Spare part not found');

    if (part.stockQty < dto.qty) throw new BadRequestException(`Only ${part.stockQty} of "${part.name}" left in stock`);

    await this.prisma.$transaction(async (tx) => {
      await tx.ticketSpare.create({
        data: {
          ticketId: id,
          sparePartId: part.id,
          qty: dto.qty,
          unitPrice: part.unitPrice, // price snapshot at time of use
          gstRate: 0,
          chargeable: dto.chargeable ?? !['WARRANTY', 'AMC'].includes(t.serviceType),
        },
      });
      await recordStock(tx, part.id, -dto.qty, 'TICKET_USE', { refType: 'ServiceRequest', refId: id, note: t.ticketNo, userId: actor.id });
    });
    return this.findOne(id, actor);
  }

  async removeSpare(id: string, lineId: string, actor: AuthUser) {
    const t = await this.getEditable(id, actor);
    const line = await this.prisma.ticketSpare.findFirst({ where: { id: lineId, ticketId: id } });
    if (!line) throw new NotFoundException('Spare line not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.ticketSpare.delete({ where: { id: lineId } });
      await recordStock(tx, line.sparePartId, line.qty, 'TICKET_RETURN', { refType: 'ServiceRequest', refId: id, note: t.ticketNo, userId: actor.id });
    });
    return this.findOne(id, actor);
  }

  async addCharge(id: string, dto: AddChargeDto, actor: AuthUser) {
    await this.getEditable(id, actor);
    await this.prisma.ticketCharge.create({
      data: { ticketId: id, type: dto.type, description: dto.description, amount: dto.amount, gstRate: 0 },
    });
    return this.findOne(id, actor);
  }

  async removeCharge(id: string, lineId: string, actor: AuthUser) {
    await this.getEditable(id, actor);
    const line = await this.prisma.ticketCharge.findFirst({ where: { id: lineId, ticketId: id } });
    if (!line) throw new NotFoundException('Charge line not found');
    await this.prisma.ticketCharge.delete({ where: { id: lineId } });
    return this.findOne(id, actor);
  }

  async close(id: string, dto: CloseTicketDto, actor: AuthUser) {
    const t = await this.getEditable(id, actor, ['IN_PROGRESS']);
    const current = await this.loadOne(id, actor);
    const lines = paymentLines({ payment: dto.payment, payments: dto.payments });
    if (dto.paymentCollected && lines.length === 0) {
      throw new BadRequestException('You ticked "payment collected": enter how it was collected (amount and method), or untick it');
    }
    assertWithin(lines, current.totals.balance, 'the balance due');
    await this.prisma.$transaction(async (tx) => {
      await tx.serviceRequest.update({
        where: { id },
        data: {
          status: 'CLOSED',
          closedAt: new Date(),
          resolution: dto.resolution,
          closeBillNo: dto.billNo.trim(),
          closeBillAmount: dto.billAmount,
          closeCost: dto.cost,
          closePaymentCollected: dto.paymentCollected || lines.length > 0,
        },
      });
      await tx.ticketStatusHistory.create({
        data: { ticketId: id, fromStatus: 'IN_PROGRESS', toStatus: 'CLOSED', changedById: actor.id, remarks: dto.resolution },
      });
      if (lines.length > 0) {
        await tx.payment.createMany({
          data: lines.map((p) => ({ ticketId: id, amount: p.amount, mode: p.mode, reference: p.reference, collectedById: actor.id })),
        });
        // Money staff collect has to be handed in, so each line also appears under Collected amount for approval.
        for (const p of lines) {
          await tx.engineerCollection.create({
            data: {
              voucherNo: await nextVoucher(this.series, tx, 'COL'),
              staffId: actor.id,
              ticketId: id,
              customerId: t.customerId,
              description: `Collected on closing ${t.ticketNo}`,
              invoiceNo: dto.billNo.trim(),
              amount: p.amount,
              paymentMode: p.mode,
              amountType: 'JOB',
            },
          });
        }
      }
    });
    void this.notify.emit({ type: 'TICKET_CLOSED', ticketId: id });
    return this.findOne(id, actor);
  }

  /** Collect a payment later, e.g. a credit customer pays after closure. */
  async addPayment(id: string, dto: PaymentsInputDto, actor: AuthUser) {
    const t = await this.loadOne(id, actor);
    if (t.status === 'INVOICED') {
      throw new BadRequestException('This ticket is invoiced: record the payment against its invoice');
    }
    if (t.status !== 'CLOSED') {
      throw new BadRequestException('Payments are recorded on closed tickets');
    }
    const lines = paymentLines(dto);
    if (lines.length === 0) throw new BadRequestException('Enter at least one payment with an amount and a method');
    assertWithin(lines, t.totals.balance, 'the balance due');
    await this.prisma.$transaction(async (tx) => {
      await tx.payment.createMany({
        data: lines.map((p) => ({ ticketId: id, amount: p.amount, mode: p.mode, reference: p.reference, collectedById: actor.id })),
      });
      // a payment staff collect later also appears under Collected amount
      for (const p of lines) {
        await tx.engineerCollection.create({
          data: {
            voucherNo: await nextVoucher(this.series, tx, 'COL'),
            staffId: actor.id,
            ticketId: id,
            customerId: t.customerId,
            description: `Payment collected on ${t.ticketNo}`,
            invoiceNo: t.closeBillNo ?? t.ticketNo,
            amount: p.amount,
            paymentMode: p.mode,
            amountType: 'JOB',
          },
        });
      }
    });
    // once what has come in covers the bill entered at closing, the request counts as "payment collected"
    const received = t.totals.paid + lines.reduce((s, p) => s + Number(p.amount), 0);
    if (t.closeBillNo && !t.closePaymentCollected && received >= Number(t.closeBillAmount ?? Infinity)) {
      await this.prisma.serviceRequest.update({ where: { id }, data: { closePaymentCollected: true } });
    }
    return this.findOne(id, actor);
  }

  // ---------- helpers ----------

  /** The ticket groups shown as dashboard tiles. */
  private bucketWhere(bucket: string): Prisma.ServiceRequestWhereInput {
    const now = new Date();
    switch (bucket) {
      case 'unassigned':
        return { status: 'NEW' };
      case 'open':
        return { status: { in: OPEN_STATUSES } };
      case 'pending':
        return { status: { in: ['NEW', ...OPEN_STATUSES] } };
      case 'overdue':
        return { status: { in: ['NEW', ...OPEN_STATUSES] }, slaDueAt: { lt: now } };
      case 'closed':
        return { status: { in: ['CLOSED', 'INVOICED'] } };
      case 'closedThisMonth':
        return { closedAt: { gte: new Date(now.getFullYear(), now.getMonth(), 1) } };
      case 'paymentPending':
        return paymentPendingWhere;
      case 'handover':
        return { handovers: { some: { status: 'PENDING' } } };
      default:
        return {};
    }
  }

  private applyScope(where: Prisma.ServiceRequestWhereInput, actor: AuthUser) {
    // An engineer sees the calls assigned to them and the ones they logged themselves (which stay theirs to watch, not to work on).
    if (actor.role === 'ENGINEER') {
      const existing = Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : [];
      where.AND = [...existing, { OR: [{ assignedToId: actor.id }, { createdById: actor.id }] }];
    }
    if (actor.role === 'CUSTOMER') where.customer = { userId: actor.id };
  }

  private assertCanView(t: { assignedToId: string | null; createdById?: string | null; customer: { userId: string | null } }, actor: AuthUser) {
    if (actor.role === 'ENGINEER' && t.assignedToId !== actor.id && t.createdById !== actor.id) {
      throw new ForbiddenException('This ticket is not assigned to you');
    }
    if (actor.role === 'CUSTOMER' && t.customer.userId !== actor.id) {
      throw new NotFoundException('Ticket not found');
    }
  }

  private async getOr404(id: string) {
    const t = await this.prisma.serviceRequest.findUnique({ where: { id } });
    if (!t) throw new NotFoundException('Ticket not found');
    return t;
  }

  private async getEditable(id: string, actor: AuthUser, statuses: TicketStatus[] = ['IN_PROGRESS', 'ON_HOLD']) {
    const t = await this.getOr404(id);
    if (actor.role === 'ENGINEER' && t.assignedToId !== actor.id) {
      throw new ForbiddenException('This ticket is not assigned to you');
    }
    if (!statuses.includes(t.status)) {
      throw new BadRequestException(`This action needs the ticket to be ${statuses.join(' or ')} (it is ${t.status})`);
    }
    return t;
  }

  // ---------- handing a call to another engineer ----------

  /** The engineer holding a call asks for it to be passed on. Only the Service head can actually move it. */
  async requestHandover(id: string, dto: HandoverRequestDto, actor: AuthUser) {
    const t = await this.getOr404(id);
    if (actor.role !== 'ENGINEER' || t.assignedToId !== actor.id) {
      throw new ForbiddenException('Only the engineer holding this call can ask to hand it over');
    }
    if (!OPEN_STATUSES.includes(t.status)) throw new BadRequestException('Only a call that is still open can be handed over');
    const pending = await this.prisma.handoverRequest.findFirst({ where: { ticketId: id, status: 'PENDING' } });
    if (pending) throw new BadRequestException('A handover has already been requested for this call');
    if (dto.suggestedToId) {
      const e = await this.prisma.user.findFirst({ where: { id: dto.suggestedToId, role: 'ENGINEER', isActive: true } });
      if (!e) throw new BadRequestException('The engineer you suggested was not found or is inactive');
      if (e.id === actor.id) throw new BadRequestException('You cannot hand the call to yourself');
    }
    await this.prisma.handoverRequest.create({ data: { ticketId: id, requestedById: actor.id, suggestedToId: dto.suggestedToId, reason: dto.reason.trim() } });
    const heads = await this.prisma.user.findMany({ where: { role: { in: ['SERVICE_HEAD', 'SUPER_ADMIN'] }, isActive: true }, select: { id: true } });
    await this.notify.inApp(heads.map((h) => h.id), `Handover requested: ${t.ticketNo}`, `${actor.name}: ${dto.reason.trim().slice(0, 100)}`, `/tickets/${id}`);
    return this.findOne(id, actor);
  }

  async listHandovers(q: ListHandoversQuery, actor: AuthUser) {
    const where: Prisma.HandoverRequestWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(actor.role === 'ENGINEER' ? { requestedById: actor.id } : {}),
    };
    const { page, limit, skip, take } = pageArgs(q);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.handoverRequest.findMany({
        where,
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        skip,
        take,
        include: {
          ticket: { select: { id: true, ticketNo: true, problem: true, status: true, customer: { select: { name: true } } } },
          requestedBy: { select: { id: true, name: true } },
          suggestedTo: { select: { id: true, name: true } },
          newEngineer: { select: { id: true, name: true } },
          decidedBy: { select: { id: true, name: true } },
        },
      }),
      this.prisma.handoverRequest.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  /** Approve: the call moves to the engineer the Service head picks (who need not be the one suggested) and starts afresh as assigned. */
  async approveHandover(id: string, dto: ApproveHandoverDto, actor: AuthUser) {
    const h = await this.prisma.handoverRequest.findUnique({ where: { id }, include: { ticket: true, requestedBy: { select: { name: true } } } });
    if (!h) throw new NotFoundException('Handover request not found');
    if (h.status !== 'PENDING') throw new BadRequestException(`This request was already ${h.status.toLowerCase()}`);
    if (!OPEN_STATUSES.includes(h.ticket.status)) throw new BadRequestException('The call is no longer open, so there is nothing to hand over');
    const engineer = await this.prisma.user.findFirst({ where: { id: dto.engineerId, role: 'ENGINEER', isActive: true } });
    if (!engineer) throw new BadRequestException('Engineer not found or inactive');
    if (engineer.id === h.requestedById) throw new BadRequestException('Choose a different engineer from the one handing it over');
    await this.prisma.$transaction([
      this.prisma.serviceRequest.update({
        where: { id: h.ticketId },
        data: { status: 'ASSIGNED', assignedToId: engineer.id, assignedById: actor.id, assignedAt: new Date() },
      }),
      this.prisma.ticketStatusHistory.create({
        data: { ticketId: h.ticketId, fromStatus: h.ticket.status, toStatus: 'ASSIGNED', changedById: actor.id, remarks: `Handover approved: from ${h.requestedBy.name} to ${engineer.name}` },
      }),
      this.prisma.handoverRequest.update({
        where: { id },
        data: { status: 'APPROVED', decidedById: actor.id, decidedAt: new Date(), newEngineerId: engineer.id, decisionNote: dto.note?.trim() || undefined },
      }),
    ]);
    void this.notify.emit({ type: 'TICKET_ASSIGNED', ticketId: h.ticketId });
    await this.notify.inApp([h.requestedById], `Handover approved: ${h.ticket.ticketNo}`, `Now with ${engineer.name}`, `/tickets/${h.ticketId}`);
    return this.findOne(h.ticketId, actor);
  }

  async rejectHandover(id: string, dto: RejectHandoverDto, actor: AuthUser) {
    const h = await this.prisma.handoverRequest.findUnique({ where: { id }, include: { ticket: { select: { ticketNo: true } } } });
    if (!h) throw new NotFoundException('Handover request not found');
    if (h.status !== 'PENDING') throw new BadRequestException(`This request was already ${h.status.toLowerCase()}`);
    await this.prisma.handoverRequest.update({ where: { id }, data: { status: 'REJECTED', decidedById: actor.id, decidedAt: new Date(), decisionNote: dto.note?.trim() || undefined } });
    await this.notify.inApp([h.requestedById], `Handover declined: ${h.ticket.ticketNo}`, dto.note?.trim() || 'Please carry on with the call', `/tickets/${h.ticketId}`);
    return this.findOne(h.ticketId, actor);
  }

  // ---------- acknowledgement receipt ----------

  /** What the customer is handed when we take an item or a service from them. */
  async receipt(id: string, actor: AuthUser) {
    const t = await this.loadOne(id, actor);
    return {
      company: companyInfo(this.config),
      ticketNo: t.ticketNo,
      createdAt: t.createdAt,
      receivedAt: t.receivedAt,
      itemReceived: t.itemReceived,
      serviceType: t.serviceType,
      priority: t.priority,
      problem: t.problem,
      itemDescription: t.itemDescription,
      serialNo: t.serialNo,
      accessories: t.accessories,
      itemCondition: t.itemCondition,
      customer: { name: t.customer.name, mobile: t.customer.mobile, address: t.customer.address, city: t.customer.city },
      customerBranch: t.customerBranch ? { name: t.customerBranch.name, address: t.customerBranch.address, city: t.customerBranch.city } : null,
      section: t.section,
      sectionIncharge: t.sectionIncharge ?? t.section?.inchargeName ?? null,
      receivedBy: t.createdBy?.name ?? null,
    };
  }
}
