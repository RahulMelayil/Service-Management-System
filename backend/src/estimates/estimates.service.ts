import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service.js';
import { NumberSeriesService } from '../common/number-series.service.js';
import { pageArgs } from '../common/pagination.js';
import { computeDocument } from '../common/gst.js';
import { istDate } from '../common/dates.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { InvoicesService } from '../invoices/invoices.service.js';
import type { AuthUser } from '../common/types.js';
import type { Prisma } from '../generated/prisma/client.js';
import { CloseLostDto, CreateEstimateDto, FollowUpDto, ListEstimatesQuery, UpdateEstimateDto } from './dto/estimate.dto.js';

@Injectable()
export class EstimatesService {
  private readonly log = new Logger(EstimatesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly series: NumberSeriesService,
    private readonly config: ConfigService,
    private readonly invoices: InvoicesService,
    private readonly notify: NotificationsService,
  ) {}

  /** Days from an estimate (or a follow-up) to the next chase, unless someone picks a date. */
  private get followUpDays() {
    return Number(this.config.get('ESTIMATE_FOLLOWUP_DAYS', 3)) || 3;
  }

  private async branchOf(customerId: string, branchId?: string | null) {
    if (!branchId) return null;
    const b = await this.prisma.customerBranch.findFirst({ where: { id: branchId, customerId } });
    if (!b) throw new BadRequestException('That branch does not belong to this customer');
    return b;
  }

  private async sectionOf(customerId: string, sectionId?: string | null) {
    if (!sectionId) return null;
    const sec = await this.prisma.customerSection.findFirst({ where: { id: sectionId, customerId } });
    if (!sec) throw new BadRequestException('That section does not belong to this customer');
    return sec;
  }

  private supply(customer: { stateCode: string | null }, branch: { stateCode: string | null } | null) {
    const companyState = this.config.get<string>('COMPANY_STATE_CODE', '');
    const state = branch?.stateCode ?? customer.stateCode;
    return { placeOfSupply: state ?? companyState, isInterState: !!state && !!companyState && state !== companyState };
  }

  async create(dto: CreateEstimateDto, actor: AuthUser) {
    const customer = await this.prisma.customer.findUnique({ where: { id: dto.customerId } });
    if (!customer) throw new NotFoundException('Customer not found');
    const branch = await this.branchOf(customer.id, dto.customerBranchId);
    const section = await this.sectionOf(customer.id, dto.sectionId);
    const { placeOfSupply, isInterState } = this.supply(customer, branch);
    const calc = computeDocument(dto.items, isInterState);

    return this.prisma.$transaction(async (tx) => {
      const n = await this.series.next(tx, 'QOT');
      return tx.estimate.create({
        data: {
          estimateNo: `${this.config.get<string>('ESTIMATE_PREFIX', 'QOT')}${n}`, // e.g. QOT123
          customerId: customer.id,
          customerBranchId: branch?.id,
          sectionId: section?.id,
          estimateDate: dto.estimateDate ? new Date(dto.estimateDate) : undefined,
          validUntil: dto.validUntil ? new Date(dto.validUntil) : undefined,
          placeOfSupply,
          isInterState,
          subtotal: calc.subtotal,
          cgst: calc.cgst,
          sgst: calc.sgst,
          igst: calc.igst,
          roundOff: calc.roundOff,
          total: calc.total,
          notes: dto.notes,
          nextFollowUpAt: istDate(this.followUpDays),
          createdById: actor.id,
          items: { create: calc.items },
        },
      });
    });
  }

  async list(q: ListEstimatesQuery) {
    const where: Prisma.EstimateWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.customerId ? { customerId: q.customerId } : {}),
      ...(q.followUp === 'due' ? { status: 'OPEN' as const, nextFollowUpAt: { lte: istDate(0) } } : {}),
      ...(q.search
        ? { OR: [{ estimateNo: { contains: q.search, mode: 'insensitive' } }, { customer: { name: { contains: q.search, mode: 'insensitive' } } }] }
        : {}),
    };
    const { page, limit, skip, take } = pageArgs(q);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.estimate.findMany({
        where,
        orderBy: q.followUp === 'due' ? { nextFollowUpAt: 'asc' } : { estimateDate: 'desc' },
        skip,
        take,
        include: {
          customer: { select: { id: true, name: true, mobile: true } },
          customerBranch: { select: { id: true, name: true } },
          section: { select: { id: true, name: true, inchargeName: true } },
          invoice: { select: { id: true, invoiceNo: true } },
        },
      }),
      this.prisma.estimate.count({ where }),
    ]);
    const today = istDate(0);
    const items = rows.map((e) => ({ ...e, followUpDue: e.status === 'OPEN' && !!e.nextFollowUpAt && e.nextFollowUpAt <= today }));
    return { items, total, page, limit };
  }

  async findOne(id: string) {
    const e = await this.prisma.estimate.findUnique({
      where: { id },
      include: {
        customer: true,
        customerBranch: true,
        section: { select: { id: true, name: true, inchargeName: true } },
        items: true,
        createdBy: { select: { name: true } },
        invoice: { select: { id: true, invoiceNo: true } },
        followUps: { orderBy: { contactedAt: 'desc' }, include: { createdBy: { select: { name: true } } } },
      },
    });
    if (!e) throw new NotFoundException('Estimate not found');
    return {
      ...e,
      canEdit: e.status === 'OPEN',
      followUpDue: e.status === 'OPEN' && !!e.nextFollowUpAt && e.nextFollowUpAt <= istDate(0),
      company: this.invoices.company(),
    };
  }

  /** Lines, date, branch and notes can change until the estimate becomes an invoice. */
  async update(id: string, dto: UpdateEstimateDto) {
    const e = await this.prisma.estimate.findUnique({ where: { id }, include: { customer: true, items: true } });
    if (!e) throw new NotFoundException('Estimate not found');
    if (e.status !== 'OPEN') throw new BadRequestException(`A ${e.status.toLowerCase()} estimate cannot be edited`);

    const branchId = dto.customerBranchId === undefined ? e.customerBranchId : dto.customerBranchId;
    const branch = await this.branchOf(e.customerId, branchId);
    const section = dto.sectionId === undefined ? undefined : await this.sectionOf(e.customerId, dto.sectionId);
    const { placeOfSupply, isInterState } = this.supply(e.customer, branch);
    const lines = dto.items ?? e.items.map((i) => ({ productId: i.productId, description: i.description, hsnSac: i.hsnSac, qty: Number(i.qty), unit: i.unit, unitPrice: i.unitPrice, gstRate: i.gstRate }));
    const calc = computeDocument(lines, isInterState);

    await this.prisma.$transaction(async (tx) => {
      await tx.estimateItem.deleteMany({ where: { estimateId: id } });
      await tx.estimate.update({
        where: { id },
        data: {
          customerBranchId: branch?.id ?? null,
          ...(dto.sectionId !== undefined ? { sectionId: section?.id ?? null } : {}),
          estimateDate: dto.estimateDate ? new Date(dto.estimateDate) : undefined,
          validUntil: dto.validUntil === undefined ? undefined : dto.validUntil ? new Date(dto.validUntil) : null,
          notes: dto.notes,
          placeOfSupply,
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

  async cancel(id: string) {
    const e = await this.prisma.estimate.findUnique({ where: { id } });
    if (!e) throw new NotFoundException('Estimate not found');
    if (e.status === 'CONVERTED') throw new BadRequestException('This estimate has already become an invoice');
    await this.prisma.estimate.update({ where: { id }, data: { status: 'CANCELLED', closedAt: new Date(), nextFollowUpAt: null } });
    return this.findOne(id);
  }

  async remove(id: string) {
    const e = await this.prisma.estimate.findUnique({ where: { id } });
    if (!e) throw new NotFoundException('Estimate not found');
    if (e.status === 'CONVERTED') throw new BadRequestException('This estimate has become an invoice and cannot be deleted');
    await this.prisma.estimate.delete({ where: { id } });
    return { ok: true };
  }

  /** Turns the estimate into a sales invoice with the same lines. The credit-block check applies as for any invoice. */
  async convert(id: string, actor: AuthUser) {
    const e = await this.prisma.estimate.findUnique({ where: { id }, include: { items: true } });
    if (!e) throw new NotFoundException('Estimate not found');
    if (e.status !== 'OPEN') throw new BadRequestException(`A ${e.status.toLowerCase()} estimate cannot be converted`);

    const invoice = await this.invoices.createSales(
      {
        customerId: e.customerId,
        customerBranchId: e.customerBranchId ?? undefined,
        sectionId: e.sectionId ?? undefined,
        notes: `Against estimate ${e.estimateNo}`,
        items: e.items.map((i) => ({
          productId: i.productId ?? undefined,
          description: i.description,
          hsnSac: i.hsnSac ?? undefined,
          qty: Number(i.qty),
          unit: i.unit,
          unitPrice: Number(i.unitPrice),
          gstRate: Number(i.gstRate),
        })),
      },
      actor,
    );
    await this.prisma.estimate.update({ where: { id }, data: { status: 'CONVERTED', invoiceId: invoice.id, closedAt: new Date(), nextFollowUpAt: null } });
    return invoice;
  }

  // ---------- follow-ups ----------

  private async openEstimate(id: string) {
    const e = await this.prisma.estimate.findUnique({ where: { id } });
    if (!e) throw new NotFoundException('Estimate not found');
    if (e.status !== 'OPEN') throw new BadRequestException(`This estimate is ${e.status.toLowerCase()}, so it is no longer being followed up`);
    return e;
  }

  /** Log a call or visit and set when to chase next. */
  async addFollowUp(id: string, dto: FollowUpDto, actor: AuthUser) {
    await this.openEstimate(id);
    const next = dto.nextFollowUpAt === undefined ? istDate(this.followUpDays) : dto.nextFollowUpAt === null ? null : new Date(dto.nextFollowUpAt.slice(0, 10));
    await this.prisma.$transaction([
      this.prisma.estimateFollowUp.create({ data: { estimateId: id, note: dto.note.trim(), nextFollowUpAt: next, createdById: actor.id } }),
      this.prisma.estimate.update({ where: { id }, data: { nextFollowUpAt: next } }),
    ]);
    return this.findOne(id);
  }

  /** The customer is not going ahead: close the follow-up and keep the reason for the conversion analysis. */
  async closeLost(id: string, dto: CloseLostDto, actor: AuthUser) {
    await this.openEstimate(id);
    await this.prisma.$transaction([
      this.prisma.estimateFollowUp.create({ data: { estimateId: id, note: `Closed, not converted: ${dto.reason.trim()}`, createdById: actor.id } }),
      this.prisma.estimate.update({ where: { id }, data: { status: 'LOST', lostReason: dto.reason.trim(), closedAt: new Date(), nextFollowUpAt: null } }),
    ]);
    return this.findOne(id);
  }

  /** Pick a closed follow-up back up, e.g. the customer came back. */
  async reopen(id: string, actor: AuthUser) {
    const e = await this.prisma.estimate.findUnique({ where: { id } });
    if (!e) throw new NotFoundException('Estimate not found');
    if (e.status !== 'LOST') throw new BadRequestException('Only an estimate closed as not converted can be reopened');
    await this.prisma.$transaction([
      this.prisma.estimateFollowUp.create({ data: { estimateId: id, note: 'Follow-up reopened', createdById: actor.id } }),
      this.prisma.estimate.update({ where: { id }, data: { status: 'OPEN', lostReason: null, closedAt: null, nextFollowUpAt: istDate(this.followUpDays) } }),
    ]);
    return this.findOne(id);
  }

  /** Every morning at 9:00 IST: remind each person which of their estimates are due a follow-up. */
  @Cron('0 9 * * *', { timeZone: 'Asia/Kolkata' })
  async followUpReminders() {
    const due = await this.prisma.estimate.findMany({
      where: { status: 'OPEN', nextFollowUpAt: { lte: istDate(0) } },
      orderBy: { nextFollowUpAt: 'asc' },
      select: { estimateNo: true, createdById: true, createdBy: { select: { isActive: true } }, customer: { select: { name: true } } },
    });
    const by = new Map<string, typeof due>();
    for (const e of due) if (e.createdBy.isActive) by.set(e.createdById, [...(by.get(e.createdById) ?? []), e]);
    for (const [userId, list] of by) {
      await this.notify.inApp(
        [userId],
        `${list.length} estimate follow-up${list.length > 1 ? 's' : ''} due`,
        list.slice(0, 4).map((e) => `${e.estimateNo} (${e.customer.name})`).join(', ') + (list.length > 4 ? '…' : ''),
        '/estimates?followUp=due',
      );
    }
    this.log.log(`Estimate follow-up reminders: ${due.length} estimate(s), ${by.size} person(s)`);
  }
}
