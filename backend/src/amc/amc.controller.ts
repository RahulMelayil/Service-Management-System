import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { AmcService } from './amc.service.js';
import { CreateAmcDto, ListAmcQuery, RenewAmcDto } from './dto/amc.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { RequireModule } from '../access/require-module.js';

@Controller('amc')
@RequireModule('amc')
export class AmcController {
  constructor(private readonly amc: AmcService) {}

  @Post()
  create(@Body() dto: CreateAmcDto) {
    return this.amc.create(dto);
  }

  @Get()
  list(@Query() q: ListAmcQuery) {
    return this.amc.list(q);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.amc.findOne(id);
  }

  @Post(':id/renew')
  renew(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RenewAmcDto) {
    return this.amc.renew(id, dto);
  }
}
