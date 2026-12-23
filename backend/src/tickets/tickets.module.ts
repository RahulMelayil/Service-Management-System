import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { SlaModule } from '../sla/sla.module.js';
import { HandoversController, TicketsController } from './tickets.controller.js';
import { TicketsService } from './tickets.service.js';
import { AssignmentService } from './assignment.service.js';

@Module({
  imports: [UsersModule, SlaModule],
  controllers: [TicketsController, HandoversController],
  providers: [TicketsService, AssignmentService],
  exports: [TicketsService],
})
export class TicketsModule {}
