import { Module } from '@nestjs/common';
import { TicketsModule } from '../tickets/tickets.module.js';
import { FieldController } from './field.controller.js';
import { FieldService } from './field.service.js';

@Module({ imports: [TicketsModule], controllers: [FieldController], providers: [FieldService] })
export class FieldModule {}
