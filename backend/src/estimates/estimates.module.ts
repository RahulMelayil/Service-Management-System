import { Module } from '@nestjs/common';
import { InvoicesModule } from '../invoices/invoices.module.js';
import { EstimatesController } from './estimates.controller.js';
import { EstimatesService } from './estimates.service.js';

@Module({ imports: [InvoicesModule], controllers: [EstimatesController], providers: [EstimatesService] })
export class EstimatesModule {}
