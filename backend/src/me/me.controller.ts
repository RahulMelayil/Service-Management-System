import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { IsEmail, IsOptional, IsString, Length } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service.js';
import { InvoicesService } from '../invoices/invoices.service.js';
import { CustomersService } from '../customers/customers.service.js';
import { CreateBranchDto, UpdateBranchDto } from '../customers/dto/branch.dto.js';
import { CreateSectionDto } from '../customers/dto/section.dto.js';
import { billingStatus } from '../invoices/credit.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { AuthUser } from '../common/types.js';
import { RequireModule } from '../access/require-module.js';

class UpdateMyProfileDto {
  @IsOptional() @IsString() @Length(2, 80) name?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() city?: string;
}

@Controller('me')
@Roles('CUSTOMER')
export class MeController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly invoices: InvoicesService,
    private readonly customers: CustomersService,
  ) {}

  private async customer(user: AuthUser) {
    const c = await this.prisma.customer.findUnique({ where: { userId: user.id } });
    if (!c) throw new NotFoundException('No customer profile linked to this login');
    return c;
  }

  @Get('profile')
  profile(@CurrentUser() user: AuthUser) {
    return this.customer(user);
  }

  @Patch('profile')
  async update(@CurrentUser() user: AuthUser, @Body() dto: UpdateMyProfileDto) {
    const c = await this.customer(user);
    const updated = await this.prisma.customer.update({ where: { id: c.id }, data: dto });
    if (dto.name) await this.prisma.user.update({ where: { id: user.id }, data: { name: dto.name } });
    return updated;
  }

  @Get('assets')
  async assets(@CurrentUser() user: AuthUser) {
    const c = await this.customer(user);
    return this.prisma.customerAsset.findMany({ where: { customerId: c.id }, include: { product: true }, orderBy: { createdAt: 'desc' } });
  }

  /** The customer's payment terms and what they owe, so they can see why billing might be on hold. */
  @Get('billing')
  async billing(@CurrentUser() user: AuthUser) {
    const c = await this.customer(user);
    return { paymentTerms: c.paymentTerms, creditDays: c.creditDays, ...(await billingStatus(this.prisma, c.id)) };
  }

  @RequireModule('myBranches', 'newTicket')
  @Get('branches')
  async branches(@CurrentUser() user: AuthUser) {
    const c = await this.customer(user);
    return this.customers.listBranches(c.id);
  }

  @RequireModule('myBranches')
  @Post('branches')
  async addBranch(@CurrentUser() user: AuthUser, @Body() dto: CreateBranchDto) {
    const c = await this.customer(user);
    return this.customers.addBranch(c.id, dto);
  }

  @RequireModule('myBranches')
  @Patch('branches/:id')
  async updateBranch(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBranchDto) {
    const c = await this.customer(user);
    return this.customers.updateBranch(id, dto, c.id);
  }

  @RequireModule('newTicket')
  @Get('sections')
  async sections(@CurrentUser() user: AuthUser) {
    const c = await this.customer(user);
    return (await this.customers.listSections(c.id)).filter((s) => s.isActive);
  }

  /** A customer adds a section or department of their own, which then appears in the list when raising a request. */
  @RequireModule('newTicket')
  @Post('sections')
  async addSection(@CurrentUser() user: AuthUser, @Body() dto: CreateSectionDto) {
    const c = await this.customer(user);
    return this.customers.addSection(c.id, dto);
  }

  @RequireModule('myInvoices')
  @Get('invoices')
  async myInvoices(@CurrentUser() user: AuthUser) {
    const c = await this.customer(user);
    return this.prisma.invoice.findMany({
      where: { customerId: c.id, status: { not: 'CANCELLED' } },
      include: { ticket: { select: { id: true, ticketNo: true } }, customer: { select: { id: true, name: true, mobile: true } }, customerBranch: { select: { id: true, name: true } } },
      orderBy: { invoiceDate: 'desc' },
    });
  }

  @RequireModule('myInvoices')
  @Get('invoices/:id')
  async myInvoice(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const c = await this.customer(user);
    const inv = await this.invoices.findOne(id);
    if (inv.customerId !== c.id) throw new NotFoundException('Invoice not found');
    return inv;
  }
}
