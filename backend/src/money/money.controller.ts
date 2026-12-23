import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { MoneyService } from './money.service.js';
import {
  CreateCollectionDto,
  CreateReimbursementDto,
  DecisionDto,
  ListMoneyQuery,
  UpdateCollectionDto,
  UpdateReimbursementDto,
} from './dto/money.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequireModule } from '../access/require-module.js';
import type { AuthUser } from '../common/types.js';

/** Money collected from customers. Staff enter and correct their own; the Service head approves or closes. */
@Controller('collections')
@RequireModule('collections')
export class CollectionsController {
  constructor(private readonly money: MoneyService) {}

  @Post()
  create(@Body() dto: CreateCollectionDto, @CurrentUser() user: AuthUser) {
    return this.money.createCollection(dto, user);
  }

  @Get()
  list(@Query() q: ListMoneyQuery, @CurrentUser() user: AuthUser) {
    return this.money.listCollections(q, user);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCollectionDto, @CurrentUser() user: AuthUser) {
    return this.money.updateCollection(id, dto, user);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.money.removeCollection(id, user);
  }

  @Post(':id/approve')
  @Roles('SERVICE_HEAD')
  @HttpCode(200)
  approve(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DecisionDto, @CurrentUser() user: AuthUser) {
    return this.money.decideCollection(id, 'approve', dto, user);
  }

  @Post(':id/close')
  @Roles('SERVICE_HEAD')
  @HttpCode(200)
  close(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DecisionDto, @CurrentUser() user: AuthUser) {
    return this.money.decideCollection(id, 'close', dto, user);
  }
}

/** Money staff spent for the company and claim back. Same flow as collections. */
@Controller('reimbursements')
@RequireModule('reimbursements')
export class ReimbursementsController {
  constructor(private readonly money: MoneyService) {}

  @Post()
  create(@Body() dto: CreateReimbursementDto, @CurrentUser() user: AuthUser) {
    return this.money.createReimbursement(dto, user);
  }

  @Get()
  list(@Query() q: ListMoneyQuery, @CurrentUser() user: AuthUser) {
    return this.money.listReimbursements(q, user);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateReimbursementDto, @CurrentUser() user: AuthUser) {
    return this.money.updateReimbursement(id, dto, user);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.money.removeReimbursement(id, user);
  }

  @Post(':id/approve')
  @Roles('SERVICE_HEAD')
  @HttpCode(200)
  approve(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DecisionDto, @CurrentUser() user: AuthUser) {
    return this.money.decideReimbursement(id, 'approve', dto, user);
  }

  @Post(':id/close')
  @Roles('SERVICE_HEAD')
  @HttpCode(200)
  close(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DecisionDto, @CurrentUser() user: AuthUser) {
    return this.money.decideReimbursement(id, 'close', dto, user);
  }
}
