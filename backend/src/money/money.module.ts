import { Module } from '@nestjs/common';
import { CollectionsController, ReimbursementsController } from './money.controller.js';
import { MoneyService } from './money.service.js';

@Module({ controllers: [CollectionsController, ReimbursementsController], providers: [MoneyService], exports: [MoneyService] })
export class MoneyModule {}
