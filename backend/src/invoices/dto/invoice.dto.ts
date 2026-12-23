import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { InvoiceStatus, InvoiceType } from '../../generated/prisma/client.js';
import { PaymentDto } from '../../tickets/dto/ticket.dto.js';

export class InvoiceLineDto {
  @IsOptional() @IsUUID() productId?: string;
  @IsString() @Length(2, 200) description!: string;
  @IsOptional() @IsString() hsnSac?: string;
  @IsNumber() @Min(0.01) qty!: number;
  @IsOptional() @IsString() @Length(1, 12) unit?: string; // Nos, Mtr, Kg ...
  @IsNumber() @Min(0) unitPrice!: number;
  @IsOptional() @IsNumber() @Min(0) @Max(28) gstRate?: number; // ignored: no tax is applied
}

export class CreateSalesInvoiceDto {
  @IsUUID() customerId!: string;
  @IsOptional() @IsUUID() customerBranchId?: string;
  @IsOptional() @IsUUID() sectionId?: string; // the customer's section / department

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineDto)
  items!: InvoiceLineDto[];

  @IsOptional() @IsString() notes?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => PaymentDto)
  payment?: PaymentDto;

  // received now in several ways, e.g. part cash and part UPI
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => PaymentDto)
  payments?: PaymentDto[];
}

export class UpdateInvoiceDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineDto)
  items?: InvoiceLineDto[];

  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsDateString() invoiceDate?: string;
  @IsOptional() @IsUUID() customerBranchId?: string | null; // null = bill the head office
  @IsOptional() @IsUUID() sectionId?: string | null;
}

export class ListInvoicesQuery {
  @IsOptional() @IsEnum(InvoiceType) type?: InvoiceType;
  @IsOptional() @IsEnum(InvoiceStatus) status?: InvoiceStatus;
  // unpaid = unpaid + partly paid; overdue = unpaid/partly paid and past the due date
  @IsOptional() @IsIn(['unpaid', 'paid', 'overdue']) payment?: 'unpaid' | 'paid' | 'overdue';
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsInt() @Min(1) page?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) limit?: number;
}
