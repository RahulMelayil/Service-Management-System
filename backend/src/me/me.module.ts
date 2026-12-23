import { Module } from '@nestjs/common';
import { InvoicesModule } from '../invoices/invoices.module.js';
import { CustomersModule } from '../customers/customers.module.js';
import { MeController } from './me.controller.js';

@Module({ imports: [InvoicesModule, CustomersModule], controllers: [MeController] })
export class MeModule {}
