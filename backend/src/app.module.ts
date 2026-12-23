import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module.js';
import { CommonModule } from './common/common.module.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { RolesGuard } from './common/guards/roles.guard.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { CustomersModule } from './customers/customers.module.js';
import { TicketsModule } from './tickets/tickets.module.js';
import { SlaModule } from './sla/sla.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { InvoicesModule } from './invoices/invoices.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { TadaModule } from './tada/tada.module.js';
import { FieldModule } from './field/field.module.js';
import { MeModule } from './me/me.module.js';
import { FeedbackModule } from './feedback/feedback.module.js';
import { AmcModule } from './amc/amc.module.js';
import { PurchasingModule } from './purchasing/purchasing.module.js';
import { EstimatesModule } from './estimates/estimates.module.js';
import { AuditModule } from './audit/audit.module.js';
import { AccessModule } from './access/access.module.js';
import { ModuleGuard } from './access/require-module.js';
import { AlertsModule } from './alerts/alerts.module.js';
import { ServiceCentresModule } from './service-centres/service-centres.module.js';
import { MoneyModule } from './money/money.module.js';
import { VisitsModule } from './visits/visits.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]), // 300 requests/minute per IP by default
    PrismaModule,
    CommonModule,
    NotificationsModule,
    AuthModule,
    UsersModule,
    CatalogModule,
    CustomersModule,
    TicketsModule,
    SlaModule,
    DashboardModule,
    InvoicesModule,
    ReportsModule,
    TadaModule,
    FieldModule,
    MeModule,
    FeedbackModule,
    AmcModule,
    PurchasingModule,
    EstimatesModule,
    AuditModule,
    AccessModule,
    AlertsModule,
    ServiceCentresModule,
    MoneyModule,
    VisitsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard }, // every route needs login unless @Public()
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: ModuleGuard }, // after login and roles: the module rights the admin has set
  ],
})
export class AppModule {}
