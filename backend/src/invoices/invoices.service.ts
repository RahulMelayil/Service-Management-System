import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service.js';
import { NumberSeriesService } from '../common/number-series.service.js';
import { pageArgs } from '../common/pagination.js';
import { D, money } from '../common/money.js';
import { computeDocument, type DocLine } from '../common/gst.js';
import type { AuthUser } from '../common/types.js';
import { Prisma, type InvoiceType } from '../generated/prisma/client.js';
import { CreateSalesInvoiceDto, InvoiceLineDto, ListInvoicesQuery, UpdateInvoiceDto } from './dto/invoice.dto.js';
import { PaymentsInputDto } from '../tickets/dto/ticket.dto.js';
import { assertWithin, paymentLines, sumOf } from '../common/payment-input.js';
import { companyInfo } from '../common/company.js';
import { billingStatus, dueDateFor, overdueWhere, startOfToday } from './credit.js';

type Line = DocLine;

interface BillTo {
  id: string;
  name: string;
  stateCode: string | null;
  paymentTerms: 'COD' | 'CREDIT';
  creditDays: number;
}

@Injectable()
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly series: NumberSeriesService,
    private readonly config: ConfigService,
  ) {}

  company() {
    return companyInfo(this.config);
  }

  /** Generate a GST service invoice from a CLOSED ticket. */
  async createFromTicket(ticketId: string, actor: AuthUser) {
    const t = await this.prisma.serviceRequest.findUnique({
      where: { id: ticketId },
      include: { customer: true, customerBranch: true, invoice: true, spares: { include: { sparePart: true } }, charges: true, payments: true },
    });
    if (!t) throw new NotFoundException('Ticket not found');
    if (t.invoice) throw new BadRequestException(`Already invoiced as ${t.invoice.invoiceNo}`);
    if (t.status !== 'CLOSED') throw new BadRequestException('Only closed tickets can be invoiced');
    await this.assertBillable(t.customer);

    const lines: Line[] = [
      ...t.spares
        .filter((s) => s.chargeable)
        .map((s) => ({ description: s.sparePart.name, hsnSac: s.sparePart.hsnCode, qty: s.qty, unitPrice: s.unitPrice, gstRate: s.gstRate })),
      ...t.charges.map((c) => ({
        description: `${c.type === 'LABOUR' ? 'Service charge' : c.type === 'VISIT' ? 'Visit charge' : 'Other charge'}${c.description ? ` – ${c.description}` : ''}`,
        hsnSac: '998713', // SAC: maintenance & repair of computers and peripherals
        qty: 1,
        unitPrice: c.amount,
        gstRate: c.gstRate,
      })),
    ];
    if (lines.length === 0) throw new BadRequestException('Nothing chargeable on this ticket (warranty/AMC with no charges)');

    return this.prisma.$transaction(async (tx) => {
      const invoice = await this.writeInvoice(tx, 'SERVICE', t.customer, t.customerBranch, lines, actor, {
        ticketId: t.id,
        notes: `Against service request ${t.ticketNo}`,
        sectionId: t.sectionId,
      });
      // move existing ticket payments onto the invoice
      await tx.payment.updateMany({ where: { ticketId: t.id }, data: { invoiceId: invoice.id } });
      const paid = t.payments.reduce((s, p) => s.plus(p.amount), D(0));
      await tx.invoice.update({ where: { id: invoice.id }, data: { amountPaid: paid, status: this.statusFor(invoice.total, paid) } });
      await tx.serviceRequest.update({ where: { id: t.id }, data: { status: 'INVOICED' } });
      await tx.ticketStatusHistory.create({
        data: { ticketId: t.id, fromStatus: 'CLOSED', toStatus: 'INVOICED', changedById: actor.id, remarks: `Invoice ${invoice.invoiceNo}` },
      });
      return invoice;
    });
  }

  async createSales(dto: CreateSalesInvoiceDto, actor: AuthUser) {
    const customer = await this.prisma.customer.findUnique({ where: { id: dto.customerId } });
    if (!customer) throw new NotFoundException('Customer not found');
    await this.assertBillable(customer);
    const branch = await this.branchOf(customer.id, dto.customerBranchId);
    await this.sectionOf(customer.id, dto.sectionId);
    const created = await this.prisma.$transaction(async (tx) => {
      const invoice = await this.writeInvoice(tx, 'SALES', customer, branch, dto.items as InvoiceLineDto[], actor, { notes: dto.notes, sectionId: dto.sectionId });
      const lines = paymentLines({ payment: dto.payment, payments: dto.payments });
      if (lines.length > 0) {
        assertWithin(lines, Number(invoice.total), 'the invoice total');
        await tx.payment.createMany({
          data: lines.map((p) => ({ invoiceId: invoice.id, amount: p.amount, mode: p.mode, reference: p.reference, collectedById: actor.id })),
        });
        const paid = sumOf(lines);
        await tx.invoice.update({ where: { id: invoice.id }, data: { amountPaid: paid, status: this.statusFor(invoice.total, paid) } });
      }
      return invoice;
    });
    return this.findOne(created.id); // as saved, with any payments taken at once already applied
  }

  async list(q: ListInvoicesQuery) {
    const where: Prisma.InvoiceWhereInput = {};
    if (q.type) where.type = q.type;
    if (q.customerId) where.customerId = q.customerId;
    if (q.payment === 'paid') where.status = 'PAID';
    else if (q.payment === 'unpaid') where.status = { in: ['UNPAID', 'PARTIAL'] };
    else if (q.payment === 'overdue') Object.assign(where, overdueWhere());
    else if (q.status) where.status = q.status;
    if (q.from || q.to) {
      where.invoiceDate = {
        gte: q.from ? new Date(q.from) : undefined,
        lte: q.to ? new Date(`${q.to.slice(0, 10)}T23:59:59.999`) : undefined,
      };
    }
    if (q.search) {
      where.OR = [
        { invoiceNo: { contains: q.search, mode: 'insensitive' } },
        { customer: { name: { contains: q.search, mode: 'insensitive' } } },
      ];
    }
    const { page, limit, skip, take } = pageArgs(q);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.invoice.findMany({
        where,
        include: {
          customer: { select: { id: true, name: true, mobile: true } },
          customerBranch: { select: { id: true, name: true } },
          section: { select: { id: true, name: true, inchargeName: true } },
          ticket: { select: { id: true, ticketNo: true } },
        },
        orderBy: { invoiceDate: 'desc' },
        skip,
        take,
      }),
      this.prisma.invoice.count({ where }),
    ]);
    const today = startOfToday();
    const items = rows.map((i) => ({
      ...i,
      isOverdue: (i.status === 'UNPAID' || i.status === 'PARTIAL') && !!i.dueDate && i.dueDate < today,
    }));
    return { items, total, page, limit };
  }

  async findOne(id: string) {
    const inv = await this.prisma.invoice.findUnique({
      where: { id },
      include: {
        customer: true,
        customerBranch: true,
        section: { select: { id: true, name: true, inchargeName: true } },
        items: true,
        ticket: { select: { id: true, ticketNo: true } },
        payments: { include: { collectedBy: { select: { name: true } } }, orderBy: { paidAt: 'asc' } },
        createdBy: { select: { name: true } },
      },
    });
    if (!inv) throw new NotFoundException('Invoice not found');
    return {
      ...inv,
      balance: money(D(inv.total).minus(inv.amountPaid)),
      canEdit: this.isEditable(inv),
      isOverdue: (inv.status === 'UNPAID' || inv.status === 'PARTIAL') && !!inv.dueDate && inv.dueDate < startOfToday(),
      company: this.company(),
    };
  }

  /** Change the lines, date, branch or notes. Only until the first payment is recorded. */
  async update(id: string, dto: UpdateInvoiceDto) {
    const inv = await this.prisma.invoice.findUnique({ where: { id }, include: { customer: true, items: true, payments: true } });
    if (!inv) throw new NotFoundException('Invoice not found');
    if (!this.isEditable(inv)) {
      throw new BadRequestException(
        inv.status === 'CANCELLED' ? 'A cancelled invoice cannot be edited' : 'Payment has already been received, so this invoice can no longer be edited',
      );
    }
    if (dto.sectionId) await this.sectionOf(inv.customerId, dto.sectionId);
    const branch = dto.customerBranchId === undefined ? undefined : await this.branchOf(inv.customerId, dto.customerBranchId ?? undefined);
    const branchId = dto.customerBranchId === undefined ? inv.customerBranchId : (branch?.id ?? null);
    const branchRow = branch ?? (dto.customerBranchId === undefined && inv.customerBranchId ? await this.branchOf(inv.customerId, inv.customerBranchId) : null);

    const lines: Line[] = dto.items ?? inv.items.map((i) => ({ productId: i.productId ?? undefined, description: i.description, hsnSac: i.hsnSac, qty: Number(i.qty), unit: i.unit, unitPrice: i.unitPrice, gstRate: i.gstRate }));
    const companyState = this.config.get<string>('COMPANY_STATE_CODE', '');
    const supplyState = branchRow?.stateCode ?? inv.customer.stateCode;
    const isInterState = !!supplyState && !!companyState && supplyState !== companyState;
    const calc = this.totals(lines, isInterState);
    const invoiceDate = dto.invoiceDate ? new Date(dto.invoiceDate) : inv.invoiceDate;

    await this.prisma.$transaction(async (tx) => {
      await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
      await tx.invoice.update({
        where: { id },
        data: {
          customerBranchId: branchId,
          ...(dto.sectionId !== undefined ? { sectionId: dto.sectionId } : {}),
          invoiceDate,
          dueDate: dueDateFor(invoiceDate, inv.customer),
          notes: dto.notes ?? inv.notes,
          placeOfSupply: supplyState ?? companyState,
          isInterState,
          subtotal: calc.subtotal,
          cgst: calc.cgst,
          sgst: calc.sgst,
          igst: calc.igst,
          roundOff: calc.roundOff,
          total: calc.total,
          items: { create: calc.items },
        },
      });
    });
    return this.findOne(id);
  }

  /** Record what the customer paid: one amount, or several (part cash, part UPI ...) as one receipt. */
  async addPayment(id: string, input: PaymentsInputDto, actor: AuthUser) {
    const lines = paymentLines(input);
    if (lines.length === 0) throw new BadRequestException('Enter at least one payment with an amount and a method');
    const inv = await this.prisma.invoice.findUnique({ where: { id } });
    if (!inv) throw new NotFoundException('Invoice not found');
    if (inv.status === 'CANCELLED') throw new BadRequestException('Invoice is cancelled');
    const balance = D(inv.total).minus(inv.amountPaid);
    assertWithin(lines, balance.toString());
    const paid = D(inv.amountPaid).plus(sumOf(lines));
    const paidAt = new Date();
    await this.prisma.$transaction([
      this.prisma.payment.createMany({
        data: lines.map((p) => ({ invoiceId: id, ticketId: inv.ticketId, amount: p.amount, mode: p.mode, reference: p.reference, collectedById: actor.id, paidAt })),
      }),
      this.prisma.invoice.update({ where: { id }, data: { amountPaid: paid, status: this.statusFor(inv.total, paid) } }),
    ]);
    return this.findOne(id);
  }

  async cancel(id: string, actor: AuthUser) {
    const inv = await this.prisma.invoice.findUnique({ where: { id }, include: { payments: true } });
    if (!inv) throw new NotFoundException('Invoice not found');
    if (inv.status === 'CANCELLED') return this.findOne(id);
    if (inv.payments.length > 0) throw new BadRequestException('Invoice has payments; cannot cancel');
    await this.prisma.$transaction(async (tx) => {
      await tx.invoice.update({ where: { id }, data: { status: 'CANCELLED', ticketId: null } });
      if (inv.ticketId) {
        await tx.serviceRequest.update({ where: { id: inv.ticketId }, data: { status: 'CLOSED' } });
        await tx.ticketStatusHistory.create({
          data: { ticketId: inv.ticketId, fromStatus: 'INVOICED', toStatus: 'CLOSED', changedById: actor.id, remarks: `Invoice ${inv.invoiceNo} cancelled` },
        });
      }
    });
    return this.findOne(id);
  }

  // ---------- internals ----------

  private isEditable(inv: { status: string; amountPaid: Prisma.Decimal; payments: unknown[] }) {
    return inv.status === 'UNPAID' && inv.payments.length === 0 && D(inv.amountPaid).lessThanOrEqualTo(0);
  }

  /** New invoices are refused while the customer has anything past its due date. */
  private async assertBillable(customer: { id: string; name: string }) {
    const s = await billingStatus(this.prisma, customer.id);
    if (s.blocked) {
      throw new ForbiddenException(
        `Billing is blocked for ${customer.name}: ₹${s.overdueAmount} is overdue (${s.overdue.map((i) => i.invoiceNo).join(', ')}). Collect the payment first.`,
      );
    }
  }

  private async sectionOf(customerId: string, sectionId?: string | null) {
    if (!sectionId) return null;
    const sec = await this.prisma.customerSection.findFirst({ where: { id: sectionId, customerId } });
    if (!sec) throw new BadRequestException('That section does not belong to this customer');
    return sec;
  }

  private async branchOf(customerId: string, branchId?: string) {
    if (!branchId) return null;
    const b = await this.prisma.customerBranch.findFirst({ where: { id: branchId, customerId } });
    if (!b) throw new BadRequestException('That branch does not belong to this customer');
    return b;
  }

  private statusFor(total: Prisma.Decimal | number, paid: Prisma.Decimal) {
    if (paid.lessThanOrEqualTo(0)) return 'UNPAID' as const;
    if (paid.greaterThanOrEqualTo(D(total).minus(0.01))) return 'PAID' as const;
    return 'PARTIAL' as const;
  }

  private totals(lines: Line[], isInterState: boolean) {
    return computeDocument(lines, isInterState);
  }

  private async writeInvoice(
    tx: Prisma.TransactionClient,
    type: InvoiceType,
    customer: BillTo,
    branch: { id: string; stateCode: string | null } | null,
    lines: Line[],
    actor: AuthUser,
    extra: { ticketId?: string; notes?: string; sectionId?: string | null },
  ) {
    const companyState = this.config.get<string>('COMPANY_STATE_CODE', '');
    const supplyState = branch?.stateCode ?? customer.stateCode;
    const isInterState = !!supplyState && !!companyState && supplyState !== companyState;
    const calc = this.totals(lines, isInterState);

    const fy = NumberSeriesService.financialYear();
    const n = await this.series.next(tx, `INV/${fy}`);
    const invoiceDate = new Date();
    return tx.invoice.create({
      data: {
        invoiceNo: `${this.config.get<string>('INVOICE_PREFIX', 'INV')}${fy.slice(2)}/${n}`, // e.g. NIB26-27/309
        type,
        customerId: customer.id,
        customerBranchId: branch?.id,
        ticketId: extra.ticketId,
        sectionId: extra.sectionId,
        invoiceDate,
        dueDate: dueDateFor(invoiceDate, customer),
        placeOfSupply: supplyState ?? companyState,
        isInterState,
        subtotal: calc.subtotal,
        cgst: calc.cgst,
        sgst: calc.sgst,
        igst: calc.igst,
        roundOff: calc.roundOff,
        total: calc.total,
        notes: extra.notes,
        createdById: actor.id,
        items: { create: calc.items },
      },
    });
  }
}
