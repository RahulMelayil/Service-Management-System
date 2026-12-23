import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';

@Injectable()
export class NumberSeriesService {
  /** Atomically increments and returns the next number for a key. Call inside a transaction. */
  async next(tx: Prisma.TransactionClient, key: string): Promise<number> {
    const rows = await tx.$queryRaw<{ lastValue: number }[]>`
      INSERT INTO "NumberSeries" ("key", "lastValue") VALUES (${key}, 1)
      ON CONFLICT ("key") DO UPDATE SET "lastValue" = "NumberSeries"."lastValue" + 1
      RETURNING "lastValue"`;
    return Number(rows[0].lastValue);
  }

  static format(prefix: string, n: number, width = 6): string {
    return `${prefix}-${String(n).padStart(width, '0')}`;
  }

  /** Indian financial year label, April-March. 2026-10-29 -> "2026-27" */
  static financialYear(date = new Date()): string {
    const y = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
    return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
  }
}
