import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { TadaService } from './tada.service.js';
import { AddClaimLineDto, CreateClaimDto, DecideClaimDto, ListClaimsQuery, PayClaimDto, UpdatePolicyDto, UpsertPolicyDto } from './dto/tada.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { AuthUser } from '../common/types.js';
import { RequireModule } from '../access/require-module.js';

@Controller('tada')
@RequireModule('tada')
export class TadaController {
  constructor(private readonly tada: TadaService) {}

  @Get('policies')
  policies() {
    return this.tada.listPolicies();
  }

  @Post('policies')
  @Roles('SUPER_ADMIN')
  createPolicy(@Body() dto: UpsertPolicyDto) {
    return this.tada.createPolicy(dto);
  }

  @Patch('policies/:id')
  @Roles('SUPER_ADMIN')
  updatePolicy(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePolicyDto) {
    return this.tada.updatePolicy(id, dto);
  }

  @Delete('policies/:id')
  @Roles('SUPER_ADMIN')
  removePolicy(@Param('id', ParseUUIDPipe) id: string) {
    return this.tada.removePolicy(id);
  }

  @Put('policies')
  @Roles('SUPER_ADMIN')
  upsertPolicy(@Body() dto: UpsertPolicyDto) {
    return this.tada.upsertPolicy(dto);
  }

  @Get('claims')
  list(@Query() q: ListClaimsQuery, @CurrentUser() user: AuthUser) {
    return this.tada.list(q, user);
  }

  @Post('claims')
  @Roles('ENGINEER', 'SERVICE_HEAD')
  create(@Body() dto: CreateClaimDto, @CurrentUser() user: AuthUser) {
    return this.tada.createClaim(dto, user);
  }

  @Get('claims/:id')
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.tada.findOne(id, user);
  }

  @Post('claims/:id/lines')
  addLine(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddClaimLineDto, @CurrentUser() user: AuthUser) {
    return this.tada.addLine(id, dto, user);
  }

  @Delete('claims/:id/lines/:lineId')
  removeLine(@Param('id', ParseUUIDPipe) id: string, @Param('lineId', ParseUUIDPipe) lineId: string, @CurrentUser() user: AuthUser) {
    return this.tada.removeLine(id, lineId, user);
  }

  @Post('claims/:id/submit')
  @HttpCode(200)
  submit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.tada.submit(id, user);
  }

  @Post('claims/:id/reopen')
  @HttpCode(200)
  reopen(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.tada.reopen(id, user);
  }

  @Post('claims/:id/approve')
  @Roles('SERVICE_HEAD')
  @HttpCode(200)
  approve(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DecideClaimDto, @CurrentUser() user: AuthUser) {
    return this.tada.approve(id, dto, user);
  }

  @Post('claims/:id/reject')
  @Roles('SERVICE_HEAD')
  @HttpCode(200)
  reject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DecideClaimDto, @CurrentUser() user: AuthUser) {
    return this.tada.reject(id, dto, user);
  }

  @Post('claims/:id/pay')
  @Roles('SALES')
  @HttpCode(200)
  pay(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PayClaimDto, @CurrentUser() user: AuthUser) {
    return this.tada.pay(id, dto.paymentRef, user);
  }
}
