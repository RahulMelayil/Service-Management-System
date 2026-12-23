import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { PurchasingService } from './purchasing.service.js';
import {
  CreateDealerDto,
  CreatePurchaseDto,
  ListDealersQuery,
  ListPurchasesQuery,
  PurchasePaymentDto,
  UpdateDealerDto,
} from './dto/purchasing.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { AuthUser } from '../common/types.js';
import { RequireModule } from '../access/require-module.js';

@Controller()
@RequireModule('purchases')
export class PurchasingController {
  constructor(private readonly purchasing: PurchasingService) {}

  @RequireModule('dealers')
  @Post('dealers')
  createDealer(@Body() dto: CreateDealerDto) {
    return this.purchasing.createDealer(dto);
  }

  @RequireModule('dealers')
  @Get('dealers')
  listDealers(@Query() q: ListDealersQuery) {
    return this.purchasing.listDealers(q);
  }

  @RequireModule('dealers', 'purchases')
  @Get('dealers/active')
  activeDealers() {
    return this.purchasing.activeDealers();
  }

  @RequireModule('dealers')
  @Patch('dealers/:id')
  updateDealer(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDealerDto) {
    return this.purchasing.updateDealer(id, dto);
  }

  @RequireModule('dealers')
  @Delete('dealers/:id')
  @Roles('SUPER_ADMIN')
  removeDealer(@Param('id', ParseUUIDPipe) id: string) {
    return this.purchasing.removeDealer(id);
  }

  @Post('purchases')
  createPurchase(@Body() dto: CreatePurchaseDto, @CurrentUser() user: AuthUser) {
    return this.purchasing.createPurchase(dto, user);
  }

  @Get('purchases')
  listPurchases(@Query() q: ListPurchasesQuery) {
    return this.purchasing.listPurchases(q);
  }

  // declared before ':id' so "overdue" is not read as an id
  @Get('purchases/overdue')
  overdue() {
    return this.purchasing.overdue();
  }

  @Get('purchases/:id')
  findPurchase(@Param('id', ParseUUIDPipe) id: string) {
    return this.purchasing.findPurchase(id);
  }

  @Post('purchases/:id/payments')
  addPayment(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PurchasePaymentDto, @CurrentUser() user: AuthUser) {
    return this.purchasing.addPurchasePayment(id, dto, user);
  }

  @Delete('purchases/:id')
  @Roles('SUPER_ADMIN')
  removePurchase(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.purchasing.removePurchase(id, user);
  }
}
