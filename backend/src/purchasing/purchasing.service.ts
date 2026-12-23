import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';
import { pageArgs } from '../common/pagination.js';
import { D, money } from '../common/money.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { overduePurchaseWhere } from './overdue.js';
import { recordStock } from '../catalog/stock.js';
import type { AuthUser } from '../common/types.js';
import { Prisma } from '../generated/prisma/client.js';
import {
  CreateDealerDto,
  CreatePurchaseDto,
  ListDealersQuery,
  ListPurchasesQuery,
  PurchasePaymentDto,
  UpdateDealerDto,
} from './dto/purchasing.dto.js';

@Injectable()
export class PurchasingService {
  private readonly log = new Logger(PurchasingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotificationsService,
  ) {}

  private balanceOf(p: { total: Prisma.Decimal; amountPaid: Prisma.Decimal }) {
    return money(D(p.total).minus(p.amountPaid));
  }

  private isOverdue(p: { status: string; dueDate: Date | null }) {
    const n = new Date();
    const today = new Date(n.getFullYear(), n.getMonth(), n.getDate());
    return (p.status === 'UNPAID' || p.status === 'PARTIAL') && !!p.dueDate && p.dueDate < today;
  }

  // ---------- dealers ----------

  createDealer(dto: CreateDealerDto) {
    return this.prisma.dealer.create({ data: { ...dto, gstin: dto.gstin?.toUpperCase(), email: dto.email?.toLowerCase() } });
  }

  async listDealers(q: ListDealersQuery) {
    const { page, limit, skip, take } = pageArgs(q);
    const where: Prisma.DealerWhereInput = q.search
      ? {
          OR: [
            { name: { contains: q.search, mode: 'insensitive' } },
            { mobile: { contains: q.search } },
            { gstin: { contains: q.search, mode: 'insensitive' } },
          ],
        }
      : {};
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.dealer.findMany({ where, orderBy: { name: 'asc' }, skip, take, include: { _count: { select: { purchases: true } } } }),
      this.prisma.dealer.count({ where }),
    ]);
    // what we still owe each dealer on this page, and how much of it is past due
    const open = await this.prisma.purchaseInvoice.findMany({
      where: { dealerId: { in: rows.map((d) => d.id) }, status: { in: ['UNPAID', 'PARTIAL'] } },
      select: { dealerId: true, total: true, amountPaid: true, status: true, dueDate: true },
    });
    const owed = (dealerId: string, onlyOverdue: boolean) =>
      money(open.filter((p) => p.dealerId === dealerId && (!onlyOverdue || this.isOverdue(p))).reduce((sum, p) => sum.plus(p.total).minus(p.amountPaid), D(0)));
    return {
      items: rows.map((d) => ({ ...d, canDelete: d._count.purchases === 0, payable: owed(d.id, false), overduePayable: owed(d.id, true) })),
      total,
      page,
      limit,
    };
  }

  /** Every dealer, for pick-lists. */
  activeDealers() {
    return this.prisma.dealer.findMany({ where: { isActive: true }, orderBy: { name: 'asc' }, select: { id: true, name: true, gstin: true, creditDays: true } });
  }

  async updateDealer(id: string, dto: UpdateDealerDto) {
    const found = await this.prisma.dealer.findUnique({ where: { id } });
    if (!found) throw new NotFoundException('Dealer not found');
    return this.prisma.dealer.update({ where: { id }, data: { ...dto, gstin: dto.gstin?.toUpperCase(), email: dto.email?.toLowerCase() } });
  }

  async removeDealer(id: string) {
    const d = await this.prisma.dealer.findUnique({ where: { id }, include: { _count: { select: { purchases: true } } } });
    if (!d) throw new NotFoundException('Dealer not found');
    if (d._count.purchases > 0) {
      throw new ConflictException(`${d.name} has ${d._count.purchases} purchase invoice(s) and cannot be deleted. Mark the dealer inactive instead.`);
    }
    await this.prisma.dealer.delete({ where: { id } });
    return { ok: true };
  }

  // ---------- purchase invoices ----------

  /** Saves the dealer's invoice and adds every line's quantity to stock, in one transaction. */
  async createPurchase(dto: CreatePurchaseDto, actor: AuthUser) {
    const dealer = await this.prisma.dealer.findUnique({ where: { id: dto.dealerId } });
    if (!dealer) throw new NotFoundException('Dealer not found');
    if (!dealer.isActive) throw new BadRequestException('This dealer is inactive');

    const partIds = [...new Set(dto.items.map((i) => i.sparePartId))];
    const parts = await this.prisma.sparePart.findMany({ where: { id: { in: partIds } }, select: { id: true, gstRate: true } });
    if (parts.length !== partIds.length) throw new BadRequestException('One of the spare parts no longer exists');
    const defaultGst = new Map(parts.map((p) => [p.id, p.gstRate]));

    let subtotal = D(0);
    let tax = D(0);
    const items = dto.items.map((i) => {
      const gstRate = 0; // no tax is recorded
      const base = D(i.unitCost).times(i.qty).toDecimalPlaces(2);
      const gst = D(0);
      subtotal = subtotal.plus(base);
      tax = tax.plus(gst);
      return { sparePartId: i.sparePartId, qty: i.qty, unitCost: i.unitCost, gstRate, total: base.plus(gst) };
    });

    try {
      return await this.prisma.$transaction(async (tx) => {
        const purchase = await tx.purchaseInvoice.create({
          data: {
            dealerId: dealer.id,
            invoiceNo: dto.invoiceNo.trim(),
            invoiceDate: new Date(dto.invoiceDate),
            dueDate: dto.dueDate ? new Date(dto.dueDate) : new Date(new Date(dto.invoiceDate).getTime() + dealer.creditDays * 86_400_000),
            subtotal,
            taxAmount: tax,
            total: subtotal.plus(tax),
            notes: dto.notes,
            createdById: actor.id,
            items: { create: items },
          },
        });
        for (const i of items) {
          await recordStock(tx, i.sparePartId, i.qty, 'PURCHASE', {
            refType: 'PurchaseInvoice',
            refId: purchase.id,
            note: `${dealer.name} · ${purchase.invoiceNo}`,
            userId: actor.id,
          });
        }
        return purchase;
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException(`Invoice ${dto.invoiceNo} from ${dealer.name} is already recorded`);
      }
      throw e;
    }
  }

  async listPurchases(q: ListPurchasesQuery) {
    const { page, limit, skip, take } = pageArgs(q);
    const where: Prisma.PurchaseInvoiceWhereInput = {
      ...(q.payment === 'paid' ? { status: 'PAID' } : q.payment === 'unpaid' ? { status: { in: ['UNPAID', 'PARTIAL'] } } : q.payment === 'overdue' ? overduePurchaseWhere() : {}),
      ...(q.dealerId ? { dealerId: q.dealerId } : {}),
      ...(q.search
        ? { OR: [{ invoiceNo: { contains: q.search, mode: 'insensitive' } }, { dealer: { name: { contains: q.search, mode: 'insensitive' } } }] }
        : {}),
      ...(q.from || q.to
        ? { invoiceDate: { gte: q.from ? new Date(q.from) : undefined, lte: q.to ? new Date(q.to) : undefined } }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.purchaseInvoice.findMany({
        where,
        orderBy: [{ invoiceDate: 'desc' }, { createdAt: 'desc' }],
        skip,
        take,
        include: { dealer: { select: { id: true, name: true } }, _count: { select: { items: true } } },
      }),
      this.prisma.purchaseInvoice.count({ where }),
    ]);
    const items = rows.map((p) => ({ ...p, balance: this.balanceOf(p), isOverdue: this.isOverdue(p) }));
    return { items, total, page, limit };
  }

  async findPurchase(id: string) {
    const p = await this.prisma.purchaseInvoice.findUnique({
      where: { id },
      include: {
        dealer: true,
        createdBy: { select: { name: true } },
        items: { include: { sparePart: { select: { id: true, partNo: true, name: true, stockQty: true } } } },
        payments: { orderBy: { paidAt: 'asc' }, include: { createdBy: { select: { name: true } } } },
      },
    });
    if (!p) throw new NotFoundException('Purchase invoice not found');
    return { ...p, balance: this.balanceOf(p), isOverdue: this.isOverdue(p) };
  }

  /** Record a payment made to the dealer against one of their invoices. */
  async addPurchasePayment(id: string, dto: PurchasePaymentDto, actor: AuthUser) {
    const p = await this.prisma.purchaseInvoice.findUnique({ where: { id } });
    if (!p) throw new NotFoundException('Purchase invoice not found');
    const balance = D(p.total).minus(p.amountPaid);
    if (balance.lessThanOrEqualTo(0)) throw new BadRequestException('This invoice is already fully paid');
    if (D(dto.amount).greaterThan(balance.plus(0.01))) throw new BadRequestException(`Payment exceeds the balance (₹${money(balance)})`);
    const paid = D(p.amountPaid).plus(dto.amount);
    await this.prisma.$transaction([
      this.prisma.purchasePayment.create({
        data: { purchaseInvoiceId: id, amount: dto.amount, mode: dto.mode, reference: dto.reference, paidAt: dto.paidAt ? new Date(dto.paidAt) : undefined, createdById: actor.id },
      }),
      this.prisma.purchaseInvoice.update({
        where: { id },
        data: { amountPaid: paid, status: paid.greaterThanOrEqualTo(D(p.total).minus(0.01)) ? 'PAID' : 'PARTIAL' },
      }),
    ]);
    return this.findPurchase(id);
  }

  /** Dealer invoices past their due date and still unpaid, oldest first. Drives the pop-up and the dashboard. */
  async overdue() {
    const rows = await this.prisma.purchaseInvoice.findMany({
      where: overduePurchaseWhere(),
      orderBy: { dueDate: 'asc' },
      include: { dealer: { select: { id: true, name: true, mobile: true } } },
    });
    const now = Date.now();
    const items = rows.map((p) => ({
      id: p.id,
      invoiceNo: p.invoiceNo,
      dealer: p.dealer,
      dueDate: p.dueDate,
      balance: this.balanceOf(p),
      daysOverdue: Math.max(1, Math.floor((now - p.dueDate!.getTime()) / 86_400_000)),
    }));
    return { count: items.length, amount: money(items.reduce((s, i) => s.plus(i.balance), D(0))), items };
  }

  /** Every morning at 9:30 IST: tell the managers what is overdue to dealers. */
  @Cron('30 9 * * *', { timeZone: 'Asia/Kolkata' })
  async overdueReminder() {
    const o = await this.overdue();
    if (o.count === 0) return;
    const managers = await this.prisma.user.findMany({ where: { role: { in: ['SUPER_ADMIN', 'SERVICE_HEAD', 'SALES'] }, isActive: true }, select: { id: true } });
    const names = [...new Set(o.items.map((i) => i.dealer.name))];
    await this.notify.inApp(
      managers.map((m) => m.id),
      `Dealer payments overdue: ₹${o.amount}`,
      `${o.count} invoice(s) past the credit period (${names.slice(0, 3).join(', ')}${names.length > 3 ? '…' : ''})`,
      '/purchases?payment=overdue',
    );
    this.log.log(`Dealer overdue reminder: ${o.count} invoice(s), ₹${o.amount}`);
  }

  /** Removes a wrongly entered invoice and takes its quantities back out of stock, if they are still there. */
  async removePurchase(id: string, actor: AuthUser) {
    const p = await this.findPurchase(id);
    if (p.payments.length > 0) throw new BadRequestException('Payments have been recorded against this invoice, so it cannot be deleted');
    try {
      await this.prisma.$transaction(async (tx) => {
        for (const i of p.items) {
          await recordStock(tx, i.sparePartId, -i.qty, 'PURCHASE_REVERSAL', {
            refType: 'PurchaseInvoice',
            refId: p.id,
            note: `${p.dealer.name} · ${p.invoiceNo} deleted`,
            userId: actor.id,
          });
        }
        await tx.purchaseInvoice.delete({ where: { id } });
      });
    } catch (e) {
      if (e instanceof BadRequestException) {
        throw new BadRequestException('Some of these parts have already been used, so this invoice cannot be deleted without making stock negative');
      }
      throw e;
    }
    return { ok: true };
  }
}
