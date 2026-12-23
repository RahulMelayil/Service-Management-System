import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { VisitsService } from './visits.service.js';
import { EndVisitDto, ListVisitsQuery, StartVisitDto } from './dto/visit.dto.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequireModule } from '../access/require-module.js';
import type { AuthUser } from '../common/types.js';

/** Marketing visits: staff log trips out; the Service head sees everyone's. */
@Controller('visits')
@RequireModule('visits')
export class VisitsController {
  constructor(private readonly visits: VisitsService) {}

  @Post()
  start(@Body() dto: StartVisitDto, @CurrentUser() user: AuthUser) {
    return this.visits.start(dto, user);
  }

  @Get()
  list(@Query() q: ListVisitsQuery, @CurrentUser() user: AuthUser) {
    return this.visits.list(q, user);
  }

  // before ':id' so "current" is not read as an id
  @Get('current')
  current(@CurrentUser() user: AuthUser) {
    return this.visits.current(user);
  }

  @Post(':id/end')
  @HttpCode(200)
  end(@Param('id', ParseUUIDPipe) id: string, @Body() dto: EndVisitDto, @CurrentUser() user: AuthUser) {
    return this.visits.end(id, dto, user);
  }
}
