import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { MoneyModule } from '../money/money.module.js';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';
import { DashboardAccessService } from './dashboard-access.service.js';

@Module({
  imports: [UsersModule, MoneyModule],
  controllers: [DashboardController],
  providers: [DashboardService, DashboardAccessService],
})
export class DashboardModule {}
