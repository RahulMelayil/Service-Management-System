import { Body, Controller, Get, Put } from '@nestjs/common';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, Max, Min, ValidateNested } from 'class-validator';
import { Roles } from '../common/decorators/roles.decorator.js';
import { PRIORITIES, SlaService } from './sla.service.js';
import type { TicketPriority } from '../generated/prisma/client.js';

class SlaItemDto {
  @IsIn(PRIORITIES) priority!: TicketPriority;
  @IsInt() @Min(1, { message: 'SLA must be at least 1 hour' }) @Max(24 * 90) hours!: number;
}

class UpdateSlaDto {
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => SlaItemDto) items!: SlaItemDto[];
  @IsOptional() @IsBoolean() applyToOpen?: boolean;
}

@Controller('sla')
export class SlaController {
  constructor(private readonly sla: SlaService) {}

  @Get()
  @Roles('SERVICE_HEAD', 'ENGINEER', 'SALES')
  get() {
    return this.sla.policy();
  }

  /** Admin only: the response time promised for each priority. */
  @Put()
  @Roles('SUPER_ADMIN')
  update(@Body() dto: UpdateSlaDto) {
    return this.sla.update(dto.items, dto.applyToOpen ?? false);
  }
}
