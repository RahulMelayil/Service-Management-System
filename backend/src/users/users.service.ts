import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { pageArgs } from '../common/pagination.js';
import type { AuthUser } from '../common/types.js';
import { Prisma, UserRole } from '../generated/prisma/client.js';
import { CreateBranchDto, CreateUserDto, UpdateUserDto } from './dto/user.dto.js';

export const userSelect = {
  id: true,
  name: true,
  email: true,
  mobile: true,
  role: true,
  isActive: true,
  branchId: true,
  skills: true,
  taDaGrade: true,
  createdAt: true,
  branch: { select: { id: true, name: true } },
} satisfies Prisma.UserSelect;

export const OPEN_STATUSES = ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'] as const;

/** Everything that ties a user to the books. If any of these is non-zero the user can only be deactivated. */
const USAGE = {
  assignedTickets: true,
  ticketsAssignedBy: true,
  statusChanges: true,
  paymentsCollected: true,
  invoicesCreated: true,
  claims: true,
  claimsApproved: true,
  visits: true,
  attachments: true,
  purchasesCreated: true,
  stockMovements: true,
} as const;

const USAGE_LABEL: Record<keyof typeof USAGE, string> = {
  assignedTickets: 'assigned requests',
  ticketsAssignedBy: 'request assignments',
  statusChanges: 'status updates',
  paymentsCollected: 'payments collected',
  invoicesCreated: 'invoices created',
  claims: 'TA/DA claims',
  claimsApproved: 'TA/DA approvals',
  visits: 'site visits',
  attachments: 'attachments',
  purchasesCreated: 'purchase entries',
  stockMovements: 'stock entries',
};

const usageOf = (counts: Record<string, number>) =>
  (Object.keys(USAGE) as (keyof typeof USAGE)[]).filter((k) => counts[k] > 0).map((k) => `${counts[k]} ${USAGE_LABEL[k]}`);

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateUserDto) {
    const { password, email, ...rest } = dto;
    try {
      return await this.prisma.user.create({
        data: { ...rest, email: email?.toLowerCase(), passwordHash: await bcrypt.hash(password, 10) },
        select: userSelect,
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('A user with this mobile or email already exists');
      }
      throw e;
    }
  }

  async findAll(q: { role?: UserRole; search?: string; page?: number; limit?: number }) {
    const { page, limit, skip, take } = pageArgs(q);
    const where: Prisma.UserWhereInput = {
      role: q.role ?? { not: 'CUSTOMER' },
      ...(q.search ? { OR: [{ name: { contains: q.search, mode: 'insensitive' } }, { mobile: { contains: q.search } }] } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: { ...userSelect, _count: { select: USAGE } },
        orderBy: { name: 'asc' },
        skip,
        take,
      }),
      this.prisma.user.count({ where }),
    ]);
    const items = rows.map(({ _count, ...u }) => ({ ...u, canDelete: usageOf(_count).length === 0 }));
    return { items, total, page, limit };
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id }, select: userSelect });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async update(id: string, dto: UpdateUserDto, actor: AuthUser) {
    const current = await this.findOne(id);
    if (id === actor.id && (dto.isActive === false || (dto.role && dto.role !== current.role))) {
      throw new ForbiddenException('You cannot deactivate yourself or change your own role');
    }
    try {
      return await this.prisma.user.update({
        where: { id },
        data: { ...dto, email: dto.email?.toLowerCase() },
        select: userSelect,
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('Another user already has this mobile or email');
      }
      throw e;
    }
  }

  /** Deleting is only possible for a user with no history. Otherwise the answer is to deactivate. */
  async remove(id: string, actor: AuthUser) {
    if (id === actor.id) throw new ForbiddenException('You cannot delete your own account');
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { name: true, role: true, _count: { select: USAGE } },
    });
    if (!user) throw new NotFoundException('User not found');
    if (user.role === 'CUSTOMER') throw new ForbiddenException('Customer accounts are removed from the Customers page');
    const used = usageOf(user._count);
    if (used.length > 0) {
      throw new ConflictException(`${user.name} has transactions (${used.join(', ')}) and cannot be deleted. Deactivate the user instead.`);
    }
    await this.prisma.$transaction([
      this.prisma.notification.deleteMany({ where: { userId: id } }),
      this.prisma.deviceToken.deleteMany({ where: { userId: id } }),
      this.prisma.user.delete({ where: { id } }),
    ]);
    return { ok: true };
  }

  async resetPassword(id: string, password: string) {
    await this.findOne(id);
    await this.prisma.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(password, 10) } });
    return { ok: true };
  }

  /** Active engineers with their current open-ticket count, used on the assign screen. */
  async engineersWithLoad(branchId?: string) {
    const rows = await this.prisma.user.findMany({
      where: { role: 'ENGINEER', isActive: true, ...(branchId ? { branchId } : {}) },
      select: {
        id: true,
        name: true,
        mobile: true,
        skills: true,
        branchId: true,
        _count: { select: { assignedTickets: { where: { status: { in: [...OPEN_STATUSES] } } } } },
      },
      orderBy: { name: 'asc' },
    });
    return rows.map(({ _count, ...e }) => ({ ...e, openTickets: _count.assignedTickets }));
  }

  listBranches() {
    return this.prisma.branch.findMany({ orderBy: { name: 'asc' } });
  }

  createBranch(dto: CreateBranchDto) {
    return this.prisma.branch.create({ data: dto });
  }
}
