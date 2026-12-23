import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { pageArgs } from '../common/pagination.js';
import type { AuthUser } from '../common/types.js';
import { billingStatus, overdueWhere } from '../invoices/credit.js';
import type { Prisma } from '../generated/prisma/client.js';
import { CreateCustomerDto } from './dto/create-customer.dto.js';
import { UpdateCustomerDto } from './dto/update-customer.dto.js';
import { CreateAssetDto, UpdateAssetDto } from './dto/asset.dto.js';
import { CreateBranchDto, UpdateBranchDto } from './dto/branch.dto.js';
import { CreateSectionDto, UpdateSectionDto } from './dto/section.dto.js';

const TRANSACTION_COUNTS = { tickets: true, invoices: true, amcContracts: true } as const;

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Payment terms are an admin decision; everyone else can only edit contact details. */
  private checkTerms(dto: { paymentTerms?: string; creditDays?: number }, actor: AuthUser) {
    if ((dto.paymentTerms !== undefined || dto.creditDays !== undefined) && actor.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only an admin can change payment terms');
    }
  }

  /** CREDIT needs a period; COD never has one. */
  private normaliseTerms<T extends { paymentTerms?: 'COD' | 'CREDIT'; creditDays?: number }>(dto: T, current?: { paymentTerms: string; creditDays: number }) {
    const terms = dto.paymentTerms ?? current?.paymentTerms ?? 'COD';
    if (terms === 'COD') return { ...dto, paymentTerms: 'COD' as const, creditDays: 0 };
    const days = dto.creditDays ?? current?.creditDays ?? 0;
    if (days < 1) throw new BadRequestException('Enter the credit period in days (1 or more)');
    return { ...dto, paymentTerms: 'CREDIT' as const, creditDays: days };
  }

  /**
   * One person, one record: a mobile number or email that already belongs to a customer, or to anyone's login,
   * cannot be used for another customer. `selfId` is the customer being edited, who may keep their own.
   */
  private async assertNotDuplicate(mobile: string | undefined, email: string | null | undefined, selfId?: string) {
    const em = email?.trim().toLowerCase();
    if (mobile) {
      const c = await this.prisma.customer.findFirst({ where: { mobile, ...(selfId ? { id: { not: selfId } } : {}) }, select: { name: true } });
      if (c) throw new ConflictException(`A customer with this mobile number already exists (${c.name})`);
      const self = selfId ? await this.prisma.customer.findUnique({ where: { id: selfId }, select: { userId: true } }) : null;
      const u = await this.prisma.user.findFirst({ where: { mobile, ...(self?.userId ? { id: { not: self.userId } } : {}) }, select: { name: true } });
      if (u) throw new ConflictException(`This mobile number is already used by a login (${u.name})`);
    }
    if (em) {
      const c = await this.prisma.customer.findFirst({ where: { email: { equals: em, mode: 'insensitive' }, ...(selfId ? { id: { not: selfId } } : {}) }, select: { name: true } });
      if (c) throw new ConflictException(`A customer with this email already exists (${c.name})`);
      const self = selfId ? await this.prisma.customer.findUnique({ where: { id: selfId }, select: { userId: true } }) : null;
      const u = await this.prisma.user.findFirst({ where: { email: em, ...(self?.userId ? { id: { not: self.userId } } : {}) }, select: { name: true } });
      if (u) throw new ConflictException(`This email is already used by a login (${u.name})`);
    }
  }

  async create(dto: CreateCustomerDto, actor: AuthUser) {
    this.checkTerms(dto, actor);
    await this.assertNotDuplicate(dto.mobile, dto.email);
    return this.prisma.customer.create({ data: this.normaliseTerms(dto) });
  }

  async findAll(q: { search?: string; page?: number; limit?: number }) {
    const { page, limit, skip, take } = pageArgs(q);
    const where: Prisma.CustomerWhereInput = q.search
      ? {
          OR: [
            { name: { contains: q.search, mode: 'insensitive' } },
            { mobile: { contains: q.search } },
            { gstin: { contains: q.search, mode: 'insensitive' } },
            { referredBy: { contains: q.search, mode: 'insensitive' } },
            { branches: { some: { name: { contains: q.search, mode: 'insensitive' } } } },
          ],
        }
      : {};
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: { _count: { select: { ...TRANSACTION_COUNTS, assets: true, branches: true } } },
      }),
      this.prisma.customer.count({ where }),
    ]);

    // which customers on this page are blocked for overdue invoices
    const blocked = await this.prisma.invoice.groupBy({
      by: ['customerId'],
      where: { customerId: { in: rows.map((c) => c.id) }, ...overdueWhere() },
    });
    const blockedIds = new Set(blocked.map((b) => b.customerId));

    const items = rows.map((c) => ({
      ...c,
      billingBlocked: blockedIds.has(c.id),
      canDelete: c._count.tickets === 0 && c._count.invoices === 0 && c._count.amcContracts === 0,
    }));
    return { items, total, page, limit };
  }

  async findOne(id: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id },
      include: {
        branches: { orderBy: { name: 'asc' } },
        sections: { orderBy: { name: 'asc' } },
        assets: { include: { product: true, customerBranch: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' } },
        tickets: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: { id: true, ticketNo: true, status: true, problem: true, createdAt: true, customerBranch: { select: { id: true, name: true } } },
        },
        _count: { select: TRANSACTION_COUNTS },
      },
    });
    if (!customer) throw new NotFoundException('Customer not found');
    const { _count, ...rest } = customer;
    return {
      ...rest,
      billing: await billingStatus(this.prisma, id),
      canDelete: _count.tickets === 0 && _count.invoices === 0 && _count.amcContracts === 0,
      usage: _count,
    };
  }

  async update(id: string, dto: UpdateCustomerDto, actor: AuthUser) {
    this.checkTerms(dto, actor);
    const current = await this.prisma.customer.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Customer not found');
    // only a changed mobile or email is checked, so an old record can still be edited for other reasons
    await this.assertNotDuplicate(
      dto.mobile !== undefined && dto.mobile !== current.mobile ? dto.mobile : undefined,
      dto.email !== undefined && dto.email?.toLowerCase() !== current.email?.toLowerCase() ? dto.email : undefined,
      id,
    );
    const touchesTerms = dto.paymentTerms !== undefined || dto.creditDays !== undefined;
    return this.prisma.customer.update({ where: { id }, data: touchesTerms ? this.normaliseTerms(dto, current) : dto });
  }

  /**
   * Customers with tickets, invoices or AMC contracts are part of the books and cannot be deleted.
   * A customer with none of those can go, along with their branches, assets and portal login.
   */
  async remove(id: string) {
    const c = await this.prisma.customer.findUnique({ where: { id }, include: { _count: { select: TRANSACTION_COUNTS } } });
    if (!c) throw new NotFoundException('Customer not found');
    const used = Object.entries(c._count).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${k === 'amcContracts' ? 'AMC contract(s)' : `${k.replace(/s$/, '')}(s)`}`);
    if (used.length > 0) {
      throw new ConflictException(`${c.name} has transactions (${used.join(', ')}) and cannot be deleted`);
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.customerAsset.deleteMany({ where: { customerId: id } });
      await tx.customerBranch.deleteMany({ where: { customerId: id } });
      await tx.customer.delete({ where: { id } });
      if (c.userId) {
        await tx.notification.deleteMany({ where: { userId: c.userId } });
        await tx.deviceToken.deleteMany({ where: { userId: c.userId } });
        await tx.user.delete({ where: { id: c.userId } });
      }
    });
    return { ok: true };
  }

  // ---------- branches ----------

  async listBranches(customerId: string) {
    return this.prisma.customerBranch.findMany({
      where: { customerId },
      orderBy: { name: 'asc' },
      include: { _count: { select: { assets: true, tickets: true, invoices: true } } },
    });
  }

  async addBranch(customerId: string, dto: CreateBranchDto) {
    const exists = await this.prisma.customer.findUnique({ where: { id: customerId }, select: { id: true } });
    if (!exists) throw new NotFoundException('Customer not found');
    const clash = await this.prisma.customerBranch.findUnique({ where: { customerId_name: { customerId, name: dto.name.trim() } } });
    if (clash) throw new ConflictException(`A branch called "${dto.name}" already exists`);
    return this.prisma.customerBranch.create({ data: { ...dto, name: dto.name.trim(), customerId } });
  }

  /** `customerId` restricts the change to that customer's own branches (portal users). */
  async updateBranch(branchId: string, dto: UpdateBranchDto, customerId?: string) {
    const b = await this.prisma.customerBranch.findFirst({ where: { id: branchId, ...(customerId ? { customerId } : {}) } });
    if (!b) throw new NotFoundException('Branch not found');
    if (dto.name && dto.name.trim() !== b.name) {
      const clash = await this.prisma.customerBranch.findUnique({ where: { customerId_name: { customerId: b.customerId, name: dto.name.trim() } } });
      if (clash) throw new ConflictException(`A branch called "${dto.name}" already exists`);
    }
    return this.prisma.customerBranch.update({ where: { id: branchId }, data: { ...dto, name: dto.name?.trim() } });
  }

  async removeBranch(branchId: string) {
    const b = await this.prisma.customerBranch.findUnique({
      where: { id: branchId },
      include: { _count: { select: { assets: true, tickets: true, invoices: true } } },
    });
    if (!b) throw new NotFoundException('Branch not found');
    if (b._count.assets + b._count.tickets + b._count.invoices > 0) {
      throw new ConflictException(`"${b.name}" has assets, requests or invoices. Mark it inactive instead of deleting.`);
    }
    await this.prisma.customerBranch.delete({ where: { id: branchId } });
    return { ok: true };
  }

  // ---------- sections / departments ----------

  listSections(customerId: string) {
    return this.prisma.customerSection.findMany({
      where: { customerId },
      orderBy: { name: 'asc' },
      include: { _count: { select: { tickets: true, estimates: true, invoices: true } } },
    });
  }

  async addSection(customerId: string, dto: CreateSectionDto) {
    const exists = await this.prisma.customer.findUnique({ where: { id: customerId }, select: { id: true } });
    if (!exists) throw new NotFoundException('Customer not found');
    const name = dto.name.trim();
    const clash = await this.prisma.customerSection.findUnique({ where: { customerId_name: { customerId, name } } });
    if (clash) throw new ConflictException(`"${name}" already exists for this customer`);
    return this.prisma.customerSection.create({ data: { customerId, name, inchargeName: dto.inchargeName?.trim() || undefined } });
  }

  async updateSection(sectionId: string, dto: UpdateSectionDto) {
    const sec = await this.prisma.customerSection.findUnique({ where: { id: sectionId } });
    if (!sec) throw new NotFoundException('Section not found');
    if (dto.name && dto.name.trim() !== sec.name) {
      const clash = await this.prisma.customerSection.findUnique({ where: { customerId_name: { customerId: sec.customerId, name: dto.name.trim() } } });
      if (clash) throw new ConflictException(`"${dto.name}" already exists for this customer`);
    }
    return this.prisma.customerSection.update({ where: { id: sectionId }, data: { ...dto, name: dto.name?.trim(), inchargeName: dto.inchargeName === undefined ? undefined : dto.inchargeName.trim() || null } });
  }

  // ---------- assets ----------

  private async assertBranchOf(customerId: string, customerBranchId?: string) {
    if (!customerBranchId) return;
    const ok = await this.prisma.customerBranch.findFirst({ where: { id: customerBranchId, customerId }, select: { id: true } });
    if (!ok) throw new BadRequestException('That branch does not belong to this customer');
  }

  async addAsset(customerId: string, dto: CreateAssetDto) {
    const exists = await this.prisma.customer.findUnique({ where: { id: customerId }, select: { id: true } });
    if (!exists) throw new NotFoundException('Customer not found');
    await this.assertBranchOf(customerId, dto.customerBranchId);
    return this.prisma.customerAsset.create({
      data: {
        customerId,
        productId: dto.productId,
        customerBranchId: dto.customerBranchId,
        serialNo: dto.serialNo,
        purchaseDate: dto.purchaseDate ? new Date(dto.purchaseDate) : undefined,
        warrantyEnd: dto.warrantyEnd ? new Date(dto.warrantyEnd) : undefined,
        amcEnd: dto.amcEnd ? new Date(dto.amcEnd) : undefined,
      },
      include: { product: true, customerBranch: { select: { id: true, name: true } } },
    });
  }

  async updateAsset(assetId: string, dto: UpdateAssetDto) {
    const asset = await this.prisma.customerAsset.findUnique({ where: { id: assetId } });
    if (!asset) throw new NotFoundException('Asset not found');
    await this.assertBranchOf(asset.customerId, dto.customerBranchId);
    return this.prisma.customerAsset.update({
      where: { id: assetId },
      data: {
        productId: dto.productId,
        customerBranchId: dto.customerBranchId,
        serialNo: dto.serialNo,
        purchaseDate: dto.purchaseDate ? new Date(dto.purchaseDate) : undefined,
        warrantyEnd: dto.warrantyEnd ? new Date(dto.warrantyEnd) : undefined,
        amcEnd: dto.amcEnd ? new Date(dto.amcEnd) : undefined,
      },
      include: { product: true, customerBranch: { select: { id: true, name: true } } },
    });
  }
}
