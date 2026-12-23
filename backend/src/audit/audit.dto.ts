import { IsDateString, IsOptional, IsString, IsUUID } from 'class-validator';
import { PageQuery } from '../common/pagination.js';

export class ListAuditQuery extends PageQuery {
  @IsOptional() @IsString() entity?: string;
  @IsOptional() @IsString() action?: string;
  @IsOptional() @IsUUID() userId?: string;
  @IsOptional() @IsUUID() entityId?: string;
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
}
