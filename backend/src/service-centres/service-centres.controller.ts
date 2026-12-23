import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ServiceCentresService } from './service-centres.service.js';
import {
  CreateExternalRepairDto,
  CreateServiceCentreDto,
  ListCentresQuery,
  ListRepairsQuery,
  UpdateExternalRepairDto,
  UpdateServiceCentreDto,
} from './dto/service-centre.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequireModule } from '../access/require-module.js';
import type { AuthUser } from '../common/types.js';

@Controller()
export class ServiceCentresController {
  constructor(private readonly centres: ServiceCentresService) {}

  // ---------- the centres: the Service centres page ----------

  @Get('service-centres')
  @RequireModule('serviceCentres')
  list(@Query() q: ListCentresQuery) {
    return this.centres.listCentres(q);
  }

  // The pick-list used when sending a part out from a request, so anyone who can do that can read it.
  @Get('service-centres/active')
  @Roles('SERVICE_HEAD', 'SALES', 'ENGINEER')
  active() {
    return this.centres.activeCentres();
  }

  @Post('service-centres')
  @RequireModule('serviceCentres')
  create(@Body() dto: CreateServiceCentreDto) {
    return this.centres.createCentre(dto);
  }

  @Patch('service-centres/:id')
  @RequireModule('serviceCentres')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateServiceCentreDto) {
    return this.centres.updateCentre(id, dto);
  }

  @Delete('service-centres/:id')
  @Roles('SUPER_ADMIN')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.centres.removeCentre(id);
  }

  // ---------- parts sent out ----------

  @Get('external-repairs')
  @RequireModule('serviceCentres')
  repairs(@Query() q: ListRepairsQuery) {
    return this.centres.list(q);
  }

  // From a request: the Service head, or the engineer holding it, sends a part out.
  @Post('tickets/:ticketId/external-repairs')
  @Roles('SERVICE_HEAD', 'SALES', 'ENGINEER')
  send(@Param('ticketId', ParseUUIDPipe) ticketId: string, @Body() dto: CreateExternalRepairDto, @CurrentUser() user: AuthUser) {
    return this.centres.send(ticketId, dto, user);
  }

  @Patch('external-repairs/:id')
  @Roles('SERVICE_HEAD', 'SALES', 'ENGINEER')
  updateRepair(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateExternalRepairDto, @CurrentUser() user: AuthUser) {
    return this.centres.update(id, dto, user);
  }
}
