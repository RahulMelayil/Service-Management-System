import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';
import { NumberSeriesService } from '../common/number-series.service.js';
import { pageArgs } from '../common/pagination.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { SmsProvider } from '../notifications/sms.provider.js';
import { CreateAmcDto, ListAmcQuery, RenewAmcDto } from './dto/amc.dto.js';

const day = (s: string | Date) => new Date(`${(typeof s === 'string' ? s : s.toISOString()).slice(0, 10)}T00:00:00.000Z`);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

@Injectable()
export class AmcService {
  private readonly log = new Logger(AmcService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly series: NumberSeriesService,
    private readonly notify: NotificationsService,
    private readonly sms: SmsProvider,
  ) {}

  async create(dto: CreateAmcDto, renewedFromId?: string) {
    const start = day(dto.startDate);
    const end = day(dto.endDate);
    if (end <= start) throw new BadRequestException('End date must be after start date');
    const assetIds = dto.assetIds ?? [];
    const assets = await this.prisma.customerAsset.findMany({ where: { id: { in: assetIds }, customerId: dto.customerId } });
    if (assets.length !== assetIds.length) throw new BadRequestException('Some assets do not belong to this customer');

    return this.prisma.$transaction(async (tx) => {
      const year = new Date().getFullYear();
      const n = await this.series.next(tx, `AMC-${year}`);
      const contract = await tx.amcContract.create({
        data: {
          contractNo: NumberSeriesService.format(`AMC-${year}`, n),
          customerId: dto.customerId,
          startDate: start,
          endDate: end,
          value: dto.value,
          visitsIncluded: dto.visitsIncluded ?? 4,
          notes: dto.notes,
          renewedFromId,
        },
      });
      if (assetIds.length > 0) await tx.customerAsset.updateMany({ where: { id: { in: assetIds } }, data: { amcContractId: contract.id, amcEnd: end } });
      return contract;
    });
  }

  async list(q: ListAmcQuery) {
    const today = day(new Date());
    const where = {
      ...(q.customerId ? { customerId: q.customerId } : {}),
      ...(q.expiringInDays ? { endDate: { gte: today, lte: addDays(today, q.expiringInDays) }, renewal: { is: null } } : {}),
    };
    const { page, limit, skip, take } = pageArgs(q);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.amcContract.findMany({
        where,
        include: { customer: { select: { id: true, name: true, mobile: true } }, _count: { select: { assets: true } }, renewal: { select: { id: true } } },
        orderBy: { endDate: 'asc' },
        skip,
        take,
      }),
      this.prisma.amcContract.count({ where }),
    ]);
    const items = rows.map((c) => ({
      ...c,
      state: c.renewal ? 'RENEWED' : c.endDate < today ? 'EXPIRED' : c.startDate > today ? 'UPCOMING' : 'ACTIVE',
      daysLeft: Math.round((c.endDate.getTime() - today.getTime()) / 86_400_000),
    }));
    return { items, total, page, limit };
  }

  async findOne(id: string) {
    const c = await this.prisma.amcContract.findUnique({
      where: { id },
      include: { customer: true, assets: { include: { product: true } }, renewal: { select: { id: true, contractNo: true } } },
    });
    if (!c) throw new NotFoundException('AMC contract not found');
    // A contract with no assets listed covers the customer's equipment in general, so count the customer's AMC visits.
    const visitsUsed = await this.prisma.serviceRequest.count({
      where: {
        ...(c.assets.length > 0 ? { assetId: { in: c.assets.map((a) => a.id) } } : { customerId: c.customerId }),
        serviceType: 'AMC',
        status: { notIn: ['CANCELLED'] },
        createdAt: { gte: c.startDate, lte: addDays(c.endDate, 1) },
      },
    });
    return { ...c, visitsUsed };
  }

  async renew(id: string, dto: RenewAmcDto) {
    const old = await this.findOne(id);
    if (old.renewal) throw new BadRequestException(`Already renewed as ${old.renewal.contractNo}`);
    return this.create(
      {
        customerId: old.customerId,
        assetIds: old.assets.map((a) => a.id),
        startDate: addDays(old.endDate, 1).toISOString(),
        endDate: dto.endDate,
        value: dto.value,
        visitsIncluded: dto.visitsIncluded ?? old.visitsIncluded,
        notes: `Renewal of ${old.contractNo}`,
      },
      old.id,
    );
  }

  /** Every day at 9:00 AM IST: remind about contracts ending in 30 and 7 days. */
  @Cron('0 9 * * *', { timeZone: 'Asia/Kolkata' })
  async expiryReminders() {
    const today = day(new Date());
    for (const days of [30, 7]) {
      const due = await this.prisma.amcContract.findMany({
        where: { endDate: addDays(today, days), renewal: { is: null } },
        include: { customer: true },
      });
      for (const c of due) {
        await this.sms.send(c.customer.mobile, `Your AMC ${c.contractNo} ends in ${days} days (${c.endDate.toISOString().slice(0, 10)}). Please contact us to renew.`).catch(() => undefined);
      }
      if (due.length) {
        const managers = await this.prisma.user.findMany({ where: { role: { in: ['SERVICE_HEAD', 'SALES'] }, isActive: true }, select: { id: true } });
        await this.notify.inApp(managers.map((m) => m.id), `${due.length} AMC(s) end in ${days} days`, due.map((c) => `${c.contractNo} – ${c.customer.name}`).join(', '), '/amc');
      }
      this.log.log(`AMC reminders (${days} days): ${due.length}`);
    }
  }
}
