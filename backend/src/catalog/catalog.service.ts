import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { pageArgs } from '../common/pagination.js';
import type { AuthUser } from '../common/types.js';
import type { Prisma } from '../generated/prisma/client.js';
import {
  AdjustStockDto,
  CreateProductDto,
  CreateSparePartDto,
  UpdateProductDto,
  UpdateSparePartDto,
} from './dto/catalog.dto.js';
import { recordStock } from './stock.js';

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  listProducts(search?: string) {
    return this.prisma.product.findMany({
      where: search
        ? {
            OR: [
              { brand: { contains: search, mode: 'insensitive' } },
              { model: { contains: search, mode: 'insensitive' } },
              { category: { contains: search, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: [{ category: 'asc' }, { brand: 'asc' }, { model: 'asc' }],
      take: 200,
    });
  }

  createProduct(dto: CreateProductDto) {
    return this.prisma.product.create({ data: dto });
  }

  async updateProduct(id: string, dto: UpdateProductDto) {
    const found = await this.prisma.product.findUnique({ where: { id } });
    if (!found) throw new NotFoundException('Product not found');
    return this.prisma.product.update({ where: { id }, data: dto });
  }

  /**
   * With `page` the answer is a page ({ items, total, page, limit }), which is what the Spare parts screen uses.
   * Without it the answer is a plain array of up to 200 parts, which the part pickers on the ticket screens rely on.
   */
  async listSpares(q: { search?: string; lowStock?: boolean; page?: number; limit?: number }) {
    const where: Prisma.SparePartWhereInput = {
      ...(q.search
        ? { OR: [{ name: { contains: q.search, mode: 'insensitive' } }, { partNo: { contains: q.search, mode: 'insensitive' } }] }
        : {}),
      // at or below each part's own minimum stock
      ...(q.lowStock ? { stockQty: { lte: this.prisma.sparePart.fields.minStock } } : {}),
    };
    if (q.page === undefined) {
      return this.prisma.sparePart.findMany({ where, orderBy: { name: 'asc' }, take: 200 });
    }
    const { page, limit, skip, take } = pageArgs(q);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.sparePart.findMany({ where, orderBy: { name: 'asc' }, skip, take }),
      this.prisma.sparePart.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  async createSpare(dto: CreateSparePartDto, actor: AuthUser) {
    const { stockQty, ...data } = dto;
    const clash = await this.prisma.sparePart.findUnique({ where: { partNo: dto.partNo } });
    if (clash) throw new ConflictException(`Part number ${dto.partNo} already exists`);
    return this.prisma.$transaction(async (tx) => {
      const part = await tx.sparePart.create({ data });
      if (stockQty) await recordStock(tx, part.id, stockQty, 'OPENING', { note: 'Opening stock', userId: actor.id });
      return tx.sparePart.findUniqueOrThrow({ where: { id: part.id } });
    });
  }

  async updateSpare(id: string, dto: UpdateSparePartDto) {
    const { stockQty: _ignored, ...data } = dto; // stock changes only through purchases, tickets and adjustStock
    const found = await this.prisma.sparePart.findUnique({ where: { id } });
    if (!found) throw new NotFoundException('Spare part not found');
    return this.prisma.sparePart.update({ where: { id }, data });
  }

  async adjustStock(id: string, dto: AdjustStockDto, actor: AuthUser) {
    const part = await this.prisma.sparePart.findUnique({ where: { id } });
    if (!part) throw new NotFoundException('Spare part not found');
    await this.prisma.$transaction((tx) => recordStock(tx, id, dto.qty, 'ADJUSTMENT', { note: dto.reason, userId: actor.id }));
    return this.prisma.sparePart.findUniqueOrThrow({ where: { id } });
  }

  /** Where the count came from: purchases in, tickets out, manual corrections. */
  async movements(id: string, q: { page?: number; limit?: number }) {
    const part = await this.prisma.sparePart.findUnique({ where: { id }, select: { id: true } });
    if (!part) throw new NotFoundException('Spare part not found');
    const { page, limit, skip, take } = pageArgs(q);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.stockMovement.findMany({
        where: { sparePartId: id },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: { createdBy: { select: { name: true } } },
      }),
      this.prisma.stockMovement.count({ where: { sparePartId: id } }),
    ]);
    return { items, total, page, limit };
  }
}
