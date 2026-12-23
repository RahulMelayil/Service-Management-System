import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { UsersService } from './users.service.js';
import { CreateBranchDto, CreateUserDto, ResetPasswordDto, UpdateUserDto } from './dto/user.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { PageQuery } from '../common/pagination.js';
import { UserRole } from '../generated/prisma/client.js';
import type { AuthUser } from '../common/types.js';

class ListUsersQuery extends PageQuery {
  @IsOptional() @IsEnum(UserRole) role?: UserRole;
  @IsOptional() @IsString() search?: string;
}

@Controller()
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('users')
  @Roles('SERVICE_HEAD', 'SALES')
  findAll(@Query() q: ListUsersQuery) {
    return this.users.findAll(q);
  }

  @Get('users/engineers')
  @Roles('SERVICE_HEAD', 'ENGINEER') // engineers read it to suggest who could take over a call
  engineers(@Query('branchId') branchId?: string) {
    return this.users.engineersWithLoad(branchId);
  }

  @Get('users/:id')
  @Roles('SERVICE_HEAD')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.findOne(id);
  }

  @Post('users')
  @Roles('SUPER_ADMIN')
  create(@Body() dto: CreateUserDto) {
    return this.users.create(dto);
  }

  @Patch('users/:id')
  @Roles('SUPER_ADMIN')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUserDto, @CurrentUser() actor: AuthUser) {
    return this.users.update(id, dto, actor);
  }

  @Delete('users/:id')
  @Roles('SUPER_ADMIN')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUser) {
    return this.users.remove(id, actor);
  }

  @Post('users/:id/reset-password')
  @Roles('SUPER_ADMIN')
  @HttpCode(200)
  resetPassword(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ResetPasswordDto) {
    return this.users.resetPassword(id, dto.password);
  }

  @Get('branches')
  branches() {
    return this.users.listBranches();
  }

  @Post('branches')
  @Roles('SUPER_ADMIN')
  createBranch(@Body() dto: CreateBranchDto) {
    return this.users.createBranch(dto);
  }
}
