import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { NumberSeriesService } from '../common/number-series.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { D } from '../common/money.js';
import { pageArgs } from '../common/pagination.js';
import type { AuthUser } from '../common/types.js';
import type { Prisma } from '../generated/prisma/client.js';
import { AddClaimLineDto, CreateClaimDto, DecideClaimDto, ListClaimsQuery, UpdatePolicyDto, UpsertPolicyDto } from './dto/tada.dto.js';

const isManager = (u: AuthUser) => u.role === 'SUPER_ADMIN' || u.role === 'SERVICE_HEAD';
const dateOnly = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00.000Z`);

@Injectable()
export class TadaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly series: NumberSeriesService,
    private readonly notify: NotificationsService,
  ) {}

  /** Each policy with how many staff are on that grade, so the screen can tell which can be deleted. */
  async listPolicies() {
    const [policies, users] = await Promise.all([
      this.prisma.taDaPolicy.findMany({ orderBy: { grade: 'asc' } }),
      this.prisma.user.groupBy({ by: ['taDaGrade'], where: { taDaGrade: { not: null } }, _count: { _all: true } }),
    ]);
    const used = new Map(users.map((u) => [u.taDaGrade, u._count._all]));
    return policies.map((p) => {
      const staff = used.get(p.grade) ?? 0;
      return { ...p, staffCount: staff, canDelete: p.grade !== 'DEFAULT' && staff === 0 };
    });
  }

  /** A new grade. Use update to change an existing one, so a typo cannot silently overwrite rates. */
  async createPolicy(dto: UpsertPolicyDto) {
    const exists = await this.prisma.taDaPolicy.findUnique({ where: { grade: dto.grade } });
    if (exists) throw new ConflictException(`A policy for grade "${dto.grade}" already exists. Edit it instead.`);
    return this.prisma.taDaPolicy.create({ data: dto });
  }

  /**
   * Change the rates, or rename the grade (staff on the old name move to the new one).
   * Claims already written keep the amounts they were calculated with.
   */
  async updatePolicy(id: string, dto: UpdatePolicyDto) {
    const p = await this.prisma.taDaPolicy.findUnique({ where: { id } });
    if (!p) throw new NotFoundException('Policy not found');
    const renaming = dto.grade !== undefined && dto.grade !== p.grade;
    if (renaming && p.grade === 'DEFAULT') throw new BadRequestException('The DEFAULT policy is the fallback for staff without a grade and cannot be renamed');
    if (renaming && (await this.prisma.taDaPolicy.findUnique({ where: { grade: dto.grade } }))) {
      throw new ConflictException(`A policy for grade "${dto.grade}" already exists`);
    }
    return this.prisma.$transaction(async (tx) => {
      if (renaming) await tx.user.updateMany({ where: { taDaGrade: p.grade }, data: { taDaGrade: dto.grade } });
      return tx.taDaPolicy.update({ where: { id }, data: dto });
    });
  }

  /** The DEFAULT policy stays, and a grade that staff are still on cannot go: move them first. */
  async removePolicy(id: string) {
    const p = await this.prisma.taDaPolicy.findUnique({ where: { id } });
    if (!p) throw new NotFoundException('Policy not found');
    if (p.grade === 'DEFAULT') throw new BadRequestException('The DEFAULT policy is the fallback for staff without a grade and cannot be deleted');
    const staff = await this.prisma.user.count({ where: { taDaGrade: p.grade } });
    if (staff > 0) throw new ConflictException(`${staff} staff member(s) are on grade "${p.grade}". Change their grade first.`);
    await this.prisma.taDaPolicy.delete({ where: { id } });
    return { ok: true };
  }

  upsertPolicy(dto: UpsertPolicyDto) {
    return this.prisma.taDaPolicy.upsert({ where: { grade: dto.grade }, update: dto, create: dto });
  }

  async createClaim(dto: CreateClaimDto, actor: AuthUser) {
    const from = dateOnly(dto.periodFrom);
    const to = dateOnly(dto.periodTo);
    if (from > to) throw new BadRequestException('periodFrom must be before periodTo');
    return this.prisma.$transaction(async (tx) => {
      const year = new Date().getFullYear();
      const n = await this.series.next(tx, `TA-${year}`);
      return tx.taDaClaim.create({
        data: { claimNo: NumberSeriesService.format(`TA-${year}`, n), staffId: actor.id, periodFrom: from, periodTo: to },
      });
    });
  }

  async list(q: ListClaimsQuery, actor: AuthUser) {
    const where: Prisma.TaDaClaimWhereInput = {};
    if (q.status) where.status = q.status;
    if (isManager(actor) || actor.role === 'SALES') {
      if (q.staffId) where.staffId = q.staffId;
    } else {
      where.staffId = actor.id;
    }
    const { page, limit, skip, take } = pageArgs(q);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.taDaClaim.findMany({
        where,
        include: { staff: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.taDaClaim.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  async findOne(id: string, actor: AuthUser) {
    const claim = await this.prisma.taDaClaim.findUnique({
      where: { id },
      include: {
        staff: { select: { id: true, name: true, taDaGrade: true } },
        approvedBy: { select: { name: true } },
        lines: { orderBy: [{ date: 'asc' }, { createdAt: 'asc' }], include: { ticket: { select: { id: true, ticketNo: true } } } },
      },
    });
    if (!claim) throw new NotFoundException('Claim not found');
    if (!isManager(actor) && actor.role !== 'SALES' && claim.staffId !== actor.id) throw new ForbiddenException();
    return { ...claim, warnings: await this.warnings(claim.staffId, claim.id, claim.lines) };
  }

  async addLine(claimId: string, dto: AddClaimLineDto, actor: AuthUser) {
    const claim = await this.ownDraft(claimId, actor);
    const date = dateOnly(dto.date);
    if (date < claim.periodFrom || date > claim.periodTo) throw new BadRequestException('Date is outside the claim period');

    const policy = await this.policyFor(claim.staffId);
    let ta = D(0);
    if (dto.vehicle === 'TWO_WHEELER') ta = D(dto.km ?? 0).times(policy.twoWheelerPerKm);
    else if (dto.vehicle === 'FOUR_WHEELER') ta = D(dto.km ?? 0).times(policy.fourWheelerPerKm);
    else ta = D(dto.fare ?? 0);

    // DA is paid once per day: only the first line of a date carries it
    const sameDay = await this.prisma.taDaClaimLine.count({ where: { claimId, date } });
    const da = sameDay === 0 ? D(dto.isOutstation ? policy.daOutstation : policy.daLocal) : D(0);

    const other = D(dto.otherAmount ?? 0);
    if (other.greaterThan(policy.billRequiredAbove) && !dto.billUrl) {
      throw new BadRequestException(`A bill photo is required for expenses above ₹${policy.billRequiredAbove}`);
    }

    await this.prisma.taDaClaimLine.create({
      data: {
        claimId,
        date,
        ticketId: dto.ticketId,
        fromPlace: dto.fromPlace,
        toPlace: dto.toPlace,
        vehicle: dto.vehicle,
        km: dto.km ?? 0,
        isOutstation: dto.isOutstation ?? false,
        taAmount: ta.toDecimalPlaces(2),
        daAmount: da,
        otherAmount: other,
        otherNote: dto.otherNote,
        billUrl: dto.billUrl,
      },
    });
    await this.recalc(claimId);
    return this.findOne(claimId, actor);
  }

  async removeLine(claimId: string, lineId: string, actor: AuthUser) {
    await this.ownDraft(claimId, actor);
    const line = await this.prisma.taDaClaimLine.findFirst({ where: { id: lineId, claimId } });
    if (!line) throw new NotFoundException('Line not found');
    await this.prisma.taDaClaimLine.delete({ where: { id: lineId } });
    // if the deleted line carried the day's DA, move it to the next line of that day
    if (D(line.daAmount).greaterThan(0)) {
      const next = await this.prisma.taDaClaimLine.findFirst({ where: { claimId, date: line.date }, orderBy: { createdAt: 'asc' } });
      if (next) await this.prisma.taDaClaimLine.update({ where: { id: next.id }, data: { daAmount: line.daAmount } });
    }
    await this.recalc(claimId);
    return this.findOne(claimId, actor);
  }

  async submit(claimId: string, actor: AuthUser) {
    const claim = await this.ownDraft(claimId, actor);
    const lines = await this.prisma.taDaClaimLine.count({ where: { claimId } });
    if (lines === 0) throw new BadRequestException('Add at least one line before submitting');
    await this.prisma.taDaClaim.update({ where: { id: claim.id }, data: { status: 'SUBMITTED' } });
    void this.notify.emit({ type: 'TADA_SUBMITTED', claimId });
    return this.findOne(claimId, actor);
  }

  async approve(claimId: string, dto: DecideClaimDto, actor: AuthUser) {
    const claim = await this.submitted(claimId);
    const amount = dto.approvedAmount ?? Number(claim.totalAmount);
    if (amount > Number(claim.totalAmount)) throw new BadRequestException('Approved amount cannot exceed the claimed amount');
    await this.prisma.taDaClaim.update({
      where: { id: claimId },
      data: { status: 'APPROVED', approvedAmount: amount, approvedById: actor.id, approvedAt: new Date(), remarks: dto.remarks },
    });
    void this.notify.emit({ type: 'TADA_DECIDED', claimId });
    return this.findOne(claimId, actor);
  }

  async reject(claimId: string, dto: DecideClaimDto, actor: AuthUser) {
    await this.submitted(claimId);
    if (!dto.remarks) throw new BadRequestException('Give a reason for rejecting');
    await this.prisma.taDaClaim.update({
      where: { id: claimId },
      data: { status: 'REJECTED', approvedById: actor.id, approvedAt: new Date(), remarks: dto.remarks },
    });
    void this.notify.emit({ type: 'TADA_DECIDED', claimId });
    return this.findOne(claimId, actor);
  }

  /** A rejected claim can be reopened by its owner, edited and resubmitted. */
  async reopen(claimId: string, actor: AuthUser) {
    const claim = await this.prisma.taDaClaim.findUnique({ where: { id: claimId } });
    if (!claim || claim.staffId !== actor.id) throw new NotFoundException('Claim not found');
    if (claim.status !== 'REJECTED') throw new BadRequestException('Only rejected claims can be reopened');
    await this.prisma.taDaClaim.update({ where: { id: claimId }, data: { status: 'DRAFT' } });
    return this.findOne(claimId, actor);
  }

  async pay(claimId: string, paymentRef: string, actor: AuthUser) {
    const claim = await this.prisma.taDaClaim.findUnique({ where: { id: claimId } });
    if (!claim) throw new NotFoundException('Claim not found');
    if (claim.status !== 'APPROVED') throw new BadRequestException('Only approved claims can be paid');
    await this.prisma.taDaClaim.update({ where: { id: claimId }, data: { status: 'PAID', paidAt: new Date(), paymentRef } });
    void this.notify.emit({ type: 'TADA_DECIDED', claimId });
    return this.findOne(claimId, actor);
  }

  // ---------- helpers ----------

  private async policyFor(staffId: string) {
    const staff = await this.prisma.user.findUniqueOrThrow({ where: { id: staffId } });
    const policy =
      (staff.taDaGrade && (await this.prisma.taDaPolicy.findUnique({ where: { grade: staff.taDaGrade } }))) ||
      (await this.prisma.taDaPolicy.findUnique({ where: { grade: 'DEFAULT' } }));
    if (!policy) throw new BadRequestException('No TA/DA policy set. Ask the admin to create a "DEFAULT" policy.');
    return policy;
  }

  private async ownDraft(claimId: string, actor: AuthUser) {
    const claim = await this.prisma.taDaClaim.findUnique({ where: { id: claimId } });
    if (!claim || claim.staffId !== actor.id) throw new NotFoundException('Claim not found');
    if (claim.status !== 'DRAFT') throw new BadRequestException('Only draft claims can be edited');
    return claim;
  }

  private async submitted(claimId: string) {
    const claim = await this.prisma.taDaClaim.findUnique({ where: { id: claimId } });
    if (!claim) throw new NotFoundException('Claim not found');
    if (claim.status !== 'SUBMITTED') throw new BadRequestException('Claim is not awaiting approval');
    return claim;
  }

  private async recalc(claimId: string) {
    const agg = await this.prisma.taDaClaimLine.aggregate({
      where: { claimId },
      _sum: { taAmount: true, daAmount: true, otherAmount: true },
    });
    const ta = D(agg._sum.taAmount);
    const da = D(agg._sum.daAmount);
    const other = D(agg._sum.otherAmount);
    await this.prisma.taDaClaim.update({
      where: { id: claimId },
      data: { totalTa: ta, totalDa: da, totalOther: other, totalAmount: ta.plus(da).plus(other) },
    });
  }

  /** Flags for the approver: duplicate dates across claims, and DA on days with no ticket activity. */
  private async warnings(staffId: string, claimId: string, lines: { date: Date; daAmount: Prisma.Decimal }[]) {
    const out: string[] = [];
    const dates = [...new Set(lines.map((l) => l.date.toISOString().slice(0, 10)))];
    for (const d of dates) {
      const dup = await this.prisma.taDaClaimLine.count({
        where: { date: new Date(`${d}T00:00:00.000Z`), claimId: { not: claimId }, claim: { staffId, status: { not: 'REJECTED' } } },
      });
      if (dup > 0) out.push(`${d}: also claimed in another claim`);

      const hasDa = lines.some((l) => l.date.toISOString().slice(0, 10) === d && D(l.daAmount).greaterThan(0));
      if (hasDa) {
        const start = new Date(`${d}T00:00:00`);
        const end = new Date(`${d}T23:59:59.999`);
        const activity = await this.prisma.ticketStatusHistory.count({ where: { changedById: staffId, createdAt: { gte: start, lte: end } } });
        if (activity === 0) out.push(`${d}: DA claimed but no ticket activity recorded that day`);
      }
    }
    return out;
  }
}
