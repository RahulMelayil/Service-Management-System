import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDateString, IsEnum, IsIn, IsNumber, IsOptional, IsString, IsUUID, Length, Max, Min, ValidateNested } from 'class-validator';
import { EstimateStatus } from '../../generated/prisma/client.js';
import { PageQuery } from '../../common/pagination.js';

export class EstimateLineDto {
  @IsOptional() @IsUUID() productId?: string;
  @IsString() @Length(2, 200) description!: string;
  @IsOptional() @IsString() hsnSac?: string;
  @IsNumber() @Min(0.01) qty!: number;
  @IsOptional() @IsString() @Length(1, 12) unit?: string; // Nos, Mtr, Kg ...
  @IsNumber() @Min(0) unitPrice!: number;
  @IsOptional() @IsNumber() @Min(0) @Max(28) gstRate?: number; // ignored: no tax is applied
}

export class CreateEstimateDto {
  @IsUUID() customerId!: string;
  @IsOptional() @IsUUID() customerBranchId?: string;
  @IsOptional() @IsUUID() sectionId?: string; // the customer's section / department, e.g. Accounts section

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => EstimateLineDto)
  items!: EstimateLineDto[];

  @IsOptional() @IsDateString() estimateDate?: string;
  @IsOptional() @IsDateString() validUntil?: string;
  @IsOptional() @IsString() notes?: string;
}

export class UpdateEstimateDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => EstimateLineDto)
  items?: EstimateLineDto[];

  @IsOptional() @IsUUID() customerBranchId?: string | null;
  @IsOptional() @IsUUID() sectionId?: string | null;
  @IsOptional() @IsDateString() estimateDate?: string;
  @IsOptional() @IsDateString() validUntil?: string | null;
  @IsOptional() @IsString() notes?: string;
}

export class FollowUpDto {
  @IsString() @Length(2, 500) note!: string;
  // Next date to chase. Leave out for the default (a few days on); send null for "no further follow-up".
  @IsOptional() @IsDateString() nextFollowUpAt?: string | null;
}

export class CloseLostDto {
  @IsString() @Length(2, 200) reason!: string;
}

export class ListEstimatesQuery extends PageQuery {
  @IsOptional() @IsIn(['due']) followUp?: 'due'; // open estimates whose follow-up date has come
  @IsOptional() @IsEnum(EstimateStatus) status?: EstimateStatus;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsString() search?: string;
}
