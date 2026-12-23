import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TicketsService } from './tickets.service.js';
import { AssignmentService } from './assignment.service.js';
import {
  AddChargeDto,
  AddSpareDto,
  ApproveHandoverDto,
  AssignTicketDto,
  CloseTicketDto,
  CreateTicketDto,
  HandoverRequestDto,
  ListHandoversQuery,
  ListTicketsQuery,
  PaymentsInputDto,
  RejectHandoverDto,
  UpdateStatusDto,
} from './dto/ticket.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { AuthUser } from '../common/types.js';
import { RequireModule } from '../access/require-module.js';

@Controller('tickets')
export class TicketsController {
  constructor(
    private readonly tickets: TicketsService,
    private readonly assignment: AssignmentService,
    private readonly config: ConfigService,
  ) {}

  @Post()
  @RequireModule('newTicket')
  async create(@Body() dto: CreateTicketDto, @CurrentUser() user: AuthUser) {
    const ticket = await this.tickets.create(dto, user);
    // Only the Service head hands calls out: one an engineer logs is never assigned to anyone automatically.
    if (this.config.get('AUTO_ASSIGN') === 'true' && user.role !== 'ENGINEER') {
      await this.assignment.autoAssign(ticket.id, user).catch(() => undefined); // leave unassigned if it fails
    }
    return ticket;
  }

  @Get()
  findAll(@Query() q: ListTicketsQuery, @CurrentUser() user: AuthUser) {
    return this.tickets.findAll(q, user);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.tickets.findOne(id, user);
  }

  @Get(':id/receipt')
  receipt(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.tickets.receipt(id, user);
  }

  @Post(':id/handover-request')
  @Roles('ENGINEER')
  requestHandover(@Param('id', ParseUUIDPipe) id: string, @Body() dto: HandoverRequestDto, @CurrentUser() user: AuthUser) {
    return this.tickets.requestHandover(id, dto, user);
  }

  @Get(':id/assignment-suggestions')
  @Roles('SERVICE_HEAD')
  suggestions(@Param('id', ParseUUIDPipe) id: string) {
    return this.assignment.suggest(id);
  }

  @Post(':id/auto-assign')
  @Roles('SERVICE_HEAD')
  @HttpCode(200)
  autoAssign(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.assignment.autoAssign(id, user);
  }

  @Post(':id/assign')
  @Roles('SERVICE_HEAD')
  @HttpCode(200)
  assign(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignTicketDto, @CurrentUser() user: AuthUser) {
    return this.tickets.assign(id, dto, user);
  }

  @Patch(':id/status')
  @Roles('SERVICE_HEAD', 'ENGINEER')
  changeStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStatusDto, @CurrentUser() user: AuthUser) {
    return this.tickets.changeStatus(id, dto, user);
  }

  @Post(':id/spares')
  @Roles('SERVICE_HEAD', 'ENGINEER')
  addSpare(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddSpareDto, @CurrentUser() user: AuthUser) {
    return this.tickets.addSpare(id, dto, user);
  }

  @Delete(':id/spares/:lineId')
  @Roles('SERVICE_HEAD', 'ENGINEER')
  removeSpare(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('lineId', ParseUUIDPipe) lineId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tickets.removeSpare(id, lineId, user);
  }

  @Post(':id/charges')
  @Roles('SERVICE_HEAD', 'ENGINEER')
  addCharge(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddChargeDto, @CurrentUser() user: AuthUser) {
    return this.tickets.addCharge(id, dto, user);
  }

  @Delete(':id/charges/:lineId')
  @Roles('SERVICE_HEAD', 'ENGINEER')
  removeCharge(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('lineId', ParseUUIDPipe) lineId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tickets.removeCharge(id, lineId, user);
  }

  @Post(':id/close')
  @Roles('SERVICE_HEAD', 'ENGINEER')
  @HttpCode(200)
  close(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CloseTicketDto, @CurrentUser() user: AuthUser) {
    return this.tickets.close(id, dto, user);
  }

  @Post(':id/payments')
  @Roles('SERVICE_HEAD', 'ENGINEER', 'SALES')
  addPayment(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PaymentsInputDto, @CurrentUser() user: AuthUser) {
    return this.tickets.addPayment(id, dto, user);
  }
}

/** Handover requests: engineers ask, the Service head decides. */
@Controller('handovers')
export class HandoversController {
  constructor(private readonly tickets: TicketsService) {}

  @Get()
  @Roles('SERVICE_HEAD', 'ENGINEER')
  list(@Query() q: ListHandoversQuery, @CurrentUser() user: AuthUser) {
    return this.tickets.listHandovers(q, user);
  }

  @Post(':id/approve')
  @Roles('SERVICE_HEAD')
  @HttpCode(200)
  approve(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ApproveHandoverDto, @CurrentUser() user: AuthUser) {
    return this.tickets.approveHandover(id, dto, user);
  }

  @Post(':id/reject')
  @Roles('SERVICE_HEAD')
  @HttpCode(200)
  reject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectHandoverDto, @CurrentUser() user: AuthUser) {
    return this.tickets.rejectHandover(id, dto, user);
  }
}
