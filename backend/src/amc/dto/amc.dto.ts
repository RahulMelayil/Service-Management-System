import { IsArray, IsDateString, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { PageQuery } from '../../common/pagination.js';

export class CreateAmcDto {
  @IsUUID() customerId!: string;
  // Optional: a contract can cover equipment we did not sell, which is not on our asset list.
  @IsOptional() @IsArray() @IsUUID('all', { each: true }) assetIds?: string[];
  @IsDateString() startDate!: string;
  @IsDateString() endDate!: string;
  @IsNumber() @Min(0) value!: number;
  @IsOptional() @IsInt() @Min(0) @Max(52) visitsIncluded?: number;
  @IsOptional() @IsString() notes?: string;
}

export class RenewAmcDto {
  @IsDateString() endDate!: string;
  @IsNumber() @Min(0) value!: number;
  @IsOptional() @IsInt() @Min(0) @Max(52) visitsIncluded?: number;
}

export class ListAmcQuery extends PageQuery {
  @IsOptional() @IsInt() @Min(1) @Max(365) expiringInDays?: number;
  @IsOptional() @IsUUID() customerId?: string;
}
