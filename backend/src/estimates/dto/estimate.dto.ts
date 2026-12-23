import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDateString, IsEnum, IsIn, IsOptional, IsString, IsUUID, Length, ValidateNested } from 'class-validator';
import { EstimateStatus } from '../../generated/prisma/client.js';
import { PageQuery } from '../../common/pagination.js';
import { InvoiceLineDto } from '../../invoices/dto/invoice.dto.js';

export class CreateEstimateDto {
  @IsUUID() customerId!: string;
  @IsOptional() @IsUUID() customerBranchId?: string;
  @IsOptional() @IsUUID() sectionId?: string; // the customer's section / department, e.g. Accounts section

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineDto)
  items!: InvoiceLineDto[];

  @IsOptional() @IsDateString() estimateDate?: string;
  @IsOptional() @IsDateString() validUntil?: string;
  @IsOptional() @IsString() notes?: string;
}

export class UpdateEstimateDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineDto)
  items?: InvoiceLineDto[];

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
