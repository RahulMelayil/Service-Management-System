import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { InvoicesService } from './invoices.service.js';
import { CreateSalesInvoiceDto, ListInvoicesQuery, UpdateInvoiceDto } from './dto/invoice.dto.js';
import { PaymentsInputDto } from '../tickets/dto/ticket.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { AuthUser } from '../common/types.js';
import { RequireModule } from '../access/require-module.js';

@Controller()
@RequireModule('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Post('tickets/:ticketId/invoice')
  fromTicket(@Param('ticketId', ParseUUIDPipe) ticketId: string, @CurrentUser() user: AuthUser) {
    return this.invoices.createFromTicket(ticketId, user);
  }

  @Post('invoices')
  createSales(@Body() dto: CreateSalesInvoiceDto, @CurrentUser() user: AuthUser) {
    return this.invoices.createSales(dto, user);
  }

  @Get('invoices')
  list(@Query() q: ListInvoicesQuery) {
    return this.invoices.list(q);
  }

  @Get('invoices/:id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.invoices.findOne(id);
  }

  @Patch('invoices/:id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateInvoiceDto) {
    return this.invoices.update(id, dto);
  }

  @Post('invoices/:id/payments')
  addPayment(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PaymentsInputDto, @CurrentUser() user: AuthUser) {
    return this.invoices.addPayment(id, dto, user);
  }

  @Post('invoices/:id/cancel')
  @Roles('SUPER_ADMIN')
  @HttpCode(200)
  cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.invoices.cancel(id, user);
  }
}
