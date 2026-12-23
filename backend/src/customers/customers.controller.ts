import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CustomersService } from './customers.service.js';
import { CreateCustomerDto } from './dto/create-customer.dto.js';
import { UpdateCustomerDto } from './dto/update-customer.dto.js';
import { CreateAssetDto, UpdateAssetDto } from './dto/asset.dto.js';
import { CreateBranchDto, UpdateBranchDto } from './dto/branch.dto.js';
import { CreateSectionDto, UpdateSectionDto } from './dto/section.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { IsOptional, IsString } from 'class-validator';
import { PageQuery } from '../common/pagination.js';
import type { AuthUser } from '../common/types.js';
import { RequireModule } from '../access/require-module.js';

class ListCustomersQuery extends PageQuery {
  @IsOptional() @IsString() search?: string;
}

@Controller()
@Roles('SERVICE_HEAD', 'SALES', 'ENGINEER') // staff only; which staff is the module right below. Customers never reach this list
@RequireModule('customers')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Post('customers')
  create(@Body() dto: CreateCustomerDto, @CurrentUser() user: AuthUser) {
    return this.customers.create(dto, user);
  }

  @RequireModule('customers', 'newTicket', 'estimates', 'invoices', 'amc')
  @Get('customers')
  findAll(@Query() q: ListCustomersQuery) {
    return this.customers.findAll(q);
  }

  @RequireModule('customers', 'newTicket', 'estimates', 'invoices', 'amc')
  @Get('customers/:id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.customers.findOne(id);
  }

  @Patch('customers/:id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCustomerDto, @CurrentUser() user: AuthUser) {
    return this.customers.update(id, dto, user);
  }

  @Delete('customers/:id')
  @Roles('SUPER_ADMIN')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.customers.remove(id);
  }

  // ---------- branches ----------

  @RequireModule('customers', 'newTicket', 'estimates', 'invoices', 'amc')
  @Get('customers/:id/branches')
  branches(@Param('id', ParseUUIDPipe) id: string) {
    return this.customers.listBranches(id);
  }

  @Post('customers/:id/branches')
  addBranch(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateBranchDto) {
    return this.customers.addBranch(id, dto);
  }

  @Patch('customer-branches/:branchId')
  updateBranch(@Param('branchId', ParseUUIDPipe) branchId: string, @Body() dto: UpdateBranchDto) {
    return this.customers.updateBranch(branchId, dto);
  }

  @Delete('customer-branches/:branchId')
  @Roles('SUPER_ADMIN')
  removeBranch(@Param('branchId', ParseUUIDPipe) branchId: string) {
    return this.customers.removeBranch(branchId);
  }

  // ---------- sections / departments: anyone picking a customer can see them, only the Service head adds or edits ----------

  @RequireModule('customers', 'newTicket', 'estimates', 'invoices', 'amc')
  @Get('customers/:id/sections')
  sections(@Param('id', ParseUUIDPipe) id: string) {
    return this.customers.listSections(id);
  }

  @Post('customers/:id/sections')
  @Roles('SERVICE_HEAD')
  addSection(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateSectionDto) {
    return this.customers.addSection(id, dto);
  }

  @Patch('customer-sections/:sectionId')
  @Roles('SERVICE_HEAD')
  updateSection(@Param('sectionId', ParseUUIDPipe) sectionId: string, @Body() dto: UpdateSectionDto) {
    return this.customers.updateSection(sectionId, dto);
  }

  // ---------- assets ----------

  @Post('customers/:id/assets')
  addAsset(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateAssetDto) {
    return this.customers.addAsset(id, dto);
  }

  @Patch('assets/:assetId')
  updateAsset(@Param('assetId', ParseUUIDPipe) assetId: string, @Body() dto: UpdateAssetDto) {
    return this.customers.updateAsset(assetId, dto);
  }
}
