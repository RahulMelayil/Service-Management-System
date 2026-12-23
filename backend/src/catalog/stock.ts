import { BadRequestException } from '@nestjs/common';
import type { Prisma, StockMovementType } from '../generated/prisma/client.js';

/**
 * The only place spare-part stock changes. Applies the change and writes the ledger line in the
 * caller's transaction, so the count on the part always equals the sum of its movements.
 * An outgoing change that would take stock below zero is refused, even under concurrent requests.
 */
export async function recordStock(
  tx: Prisma.TransactionClient,
  sparePartId: string,
  delta: number,
  type: StockMovementType,
  meta: { refType?: string; refId?: string; note?: string; userId?: string } = {},
) {
  const res = await tx.sparePart.updateMany({
    where: { id: sparePartId, ...(delta < 0 ? { stockQty: { gte: -delta } } : {}) },
    data: { stockQty: { increment: delta } },
  });
  if (res.count === 0) throw new BadRequestException('Not enough stock for this change');
  const { stockQty } = await tx.sparePart.findUniqueOrThrow({ where: { id: sparePartId }, select: { stockQty: true } });
  await tx.stockMovement.create({
    data: {
      sparePartId,
      qty: delta,
      type,
      refType: meta.refType,
      refId: meta.refId,
      note: meta.note,
      balanceAfter: stockQty,
      createdById: meta.userId,
    },
  });
  return stockQty;
}
