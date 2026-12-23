import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { EstimatesService } from './estimates.service.js';
import { CloseLostDto, CreateEstimateDto, FollowUpDto, ListEstimatesQuery, UpdateEstimateDto } from './dto/estimate.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { AuthUser } from '../common/types.js';
import { RequireModule } from '../access/require-module.js';

@Controller('estimates')
@RequireModule('estimates')
export class EstimatesController {
  constructor(private readonly estimates: EstimatesService) {}

  @Post()
  create(@Body() dto: CreateEstimateDto, @CurrentUser() user: AuthUser) {
    return this.estimates.create(dto, user);
  }

  @Get()
  list(@Query() q: ListEstimatesQuery) {
    return this.estimates.list(q);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.estimates.findOne(id);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEstimateDto) {
    return this.estimates.update(id, dto);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@Param('id', ParseUUIDPipe) id: string) {
    return this.estimates.cancel(id);
  }

  @Post(':id/follow-ups')
  addFollowUp(@Param('id', ParseUUIDPipe) id: string, @Body() dto: FollowUpDto, @CurrentUser() user: AuthUser) {
    return this.estimates.addFollowUp(id, dto, user);
  }

  @Post(':id/close-lost')
  @HttpCode(200)
  closeLost(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CloseLostDto, @CurrentUser() user: AuthUser) {
    return this.estimates.closeLost(id, dto, user);
  }

  @Post(':id/reopen')
  @HttpCode(200)
  reopen(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.estimates.reopen(id, user);
  }

  @Post(':id/convert')
  convert(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.estimates.convert(id, user);
  }

  @Delete(':id')
  @Roles('SUPER_ADMIN')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.estimates.remove(id);
  }
}
