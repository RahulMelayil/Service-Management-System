import { Body, Controller, Get, Put } from '@nestjs/common';
import { IsBoolean, IsEnum, IsString } from 'class-validator';
import { ModuleAccessService } from './module-access.service.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UserRole } from '../generated/prisma/client.js';

class SetModuleDto {
  @IsEnum(UserRole) role!: UserRole;
  @IsString() module!: string;
  @IsBoolean() allowed!: boolean;
}

@Controller('access')
@Roles('SUPER_ADMIN')
export class AccessController {
  constructor(private readonly access: ModuleAccessService) {}

  @Get('modules')
  modules() {
    return this.access.matrix();
  }

  @Put('modules')
  setModule(@Body() dto: SetModuleDto) {
    return this.access.set(dto.role, dto.module, dto.allowed);
  }
}
