import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { PageQuery } from '../../common/pagination.js';
import { PaymentMode } from '../../generated/prisma/client.js';

export class CreateDealerDto {
  @IsString() @Length(2, 120) name!: string;
  @IsOptional() @IsString() @Length(2, 80) contactPerson?: string;

  @IsOptional()
  @Matches(/^\d{10}$/, { message: 'Mobile number must be exactly 10 digits' })
  mobile?: string;

  @IsOptional() @IsEmail() email?: string;

  @IsOptional()
  @Matches(/^[0-9]{2}[A-Z0-9]{13}$/, { message: 'gstin must be a valid 15-character GSTIN' })
  gstin?: string;

  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() city?: string;

  // days the dealer allows before we must pay; purchases from this dealer fall due that long after the invoice date
  @IsOptional() @IsInt() @Min(0) @Max(365) creditDays?: number;
}

export class UpdateDealerDto extends PartialType(CreateDealerDto) {
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class PurchaseLineDto {
  @IsUUID() sparePartId!: string;
  @IsInt() @Min(1) qty!: number;
  @IsNumber() @Min(0) unitCost!: number; // price per unit before GST
  @IsOptional() @IsNumber() @Min(0) @Max(28) gstRate?: number;
}

export class CreatePurchaseDto {
  @IsUUID() dealerId!: string;
  @IsString() @Length(1, 40) invoiceNo!: string; // the dealer's own invoice number
  @IsDateString() invoiceDate!: string;
  @IsOptional() @IsDateString() dueDate?: string; // defaults to invoice date + the dealer's credit days

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PurchaseLineDto)
  items!: PurchaseLineDto[];

  @IsOptional() @IsString() notes?: string;
}

export class ListDealersQuery extends PageQuery {
  @IsOptional() @IsString() search?: string;
}

export class PurchasePaymentDto {
  @IsNumber() @Min(0.01) amount!: number;
  @IsEnum(PaymentMode) mode!: PaymentMode;
  @IsOptional() @IsString() reference?: string;
  @IsOptional() @IsDateString() paidAt?: string;
}

export class ListPurchasesQuery extends PageQuery {
  // unpaid = unpaid + part-paid; overdue = unpaid/part-paid and past the due date
  @IsOptional() @IsIn(['unpaid', 'paid', 'overdue']) payment?: 'unpaid' | 'paid' | 'overdue';
  @IsOptional() @IsUUID() dealerId?: string;
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
}
