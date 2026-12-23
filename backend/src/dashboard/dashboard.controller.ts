import { Body, Controller, ForbiddenException, Get, Put, Query } from '@nestjs/common';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { DashboardService } from './dashboard.service.js';
import { DashboardAccessService } from './dashboard-access.service.js';
import { MoneyService } from '../money/money.service.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { UserRole } from '../generated/prisma/client.js';
import type { AuthUser } from '../common/types.js';

class BranchQuery {
  @IsOptional() @IsUUID() branchId?: string; // customers: one of their own branches; leave out for all branches
}

class MonthsQuery {
  @IsOptional() @IsInt() @Min(1) @Max(24) months?: number;
  @IsOptional() @IsInt() @Min(2000) @Max(2100) year?: number; // profit only: that calendar year instead of the last N months
}

class SetAccessDto {
  @IsEnum(UserRole) role!: UserRole;
  @IsString() section!: string;
  @IsBoolean() allowed!: boolean;
}

@Controller('dashboard')
export class DashboardController {
  constructor(
    private readonly dashboard: DashboardService,
    private readonly access: DashboardAccessService,
    private readonly money: MoneyService,
  ) {}

  @Get('summary')
  summary(@CurrentUser() user: AuthUser, @Query() q: BranchQuery) {
    return this.dashboard.summary(user, q.branchId);
  }

  /** Sales by customer and purchases by dealer; each part only if the role has been given it. */
  @Get('analytics')
  async analytics(@CurrentUser() user: AuthUser, @Query() q: MonthsQuery) {
    const sections = await this.access.sectionsFor(user.role);
    const sales = sections.includes('analyticsSales');
    const purchases = sections.includes('analyticsPurchases');
    if (!sales && !purchases) throw new ForbiddenException('You do not have access to this part of the dashboard');
    const data = await this.dashboard.analytics(q.months);
    return { months: data.months, customers: sales ? data.customers : undefined, dealers: purchases ? data.dealers : undefined };
  }

  @Get('profit')
  async profit(@CurrentUser() user: AuthUser, @Query() q: MonthsQuery) {
    if (!(await this.access.can(user.role, 'profit'))) throw new ForbiddenException('You do not have access to this part of the dashboard');
    return this.dashboard.profitOverview(q.months, q.year);
  }

  /** Per-engineer figures. An engineer who has been given this section sees only their own row. */
  @Get('engineer-performance')
  async engineerPerformance(@CurrentUser() user: AuthUser, @Query() q: MonthsQuery) {
    if (!(await this.access.can(user.role, 'engineerPerformance'))) throw new ForbiddenException('You do not have access to this part of the dashboard');
    return this.dashboard.engineerPerformance(q.months, user.role === 'ENGINEER' ? user.id : undefined);
  }

  /** Money each engineer has collected and claimed back. An engineer given this sees only their own row. */
  @Get('engineer-money')
  async engineerMoney(@CurrentUser() user: AuthUser, @Query() q: MonthsQuery) {
    if (!(await this.access.can(user.role, 'engineerMoney'))) throw new ForbiddenException('You do not have access to this part of the dashboard');
    return this.money.perEngineer(q.months, user.role === 'ENGINEER' ? user.id : undefined);
  }

  @Get('estimates')
  async estimates(@CurrentUser() user: AuthUser, @Query() q: MonthsQuery) {
    if (!(await this.access.can(user.role, 'estimates'))) throw new ForbiddenException('You do not have access to this part of the dashboard');
    return this.dashboard.estimateOverview(q.months);
  }

  // ---------- who sees what (admin) ----------

  @Get('permissions')
  @Roles('SUPER_ADMIN')
  permissions() {
    return this.access.matrix();
  }

  @Put('permissions')
  @Roles('SUPER_ADMIN')
  setPermission(@Body() dto: SetAccessDto) {
    return this.access.set(dto.role, dto.section, dto.allowed);
  }
}
