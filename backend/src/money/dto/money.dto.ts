import { PartialType } from '@nestjs/mapped-types';
import { IsDateString, IsEnum, IsIn, IsNumber, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';
import { PageQuery } from '../../common/pagination.js';
import { MoneyStatus, MoneyType, PaymentMode } from '../../generated/prisma/client.js';

/** The ways money actually changes hands (not "on credit"). */
const MODES = ['CASH', 'UPI', 'CARD', 'CHEQUE', 'BANK_TRANSFER'] as const;

export class CreateCollectionDto {
  @IsString() @Length(2, 200) description!: string;
  @IsString() @Length(1, 40) invoiceNo!: string; // the invoice or bill the money is against
  @IsNumber() @Min(0.01) amount!: number;
  @IsIn(MODES) paymentMode!: PaymentMode; // how the customer paid
  @IsEnum(MoneyType) amountType!: MoneyType; // GST or Job
  @IsOptional() @IsDateString() collectedAt?: string;
  @IsOptional() @IsUUID() ticketId?: string;
  @IsOptional() @IsUUID() customerId?: string;
}
export class UpdateCollectionDto extends PartialType(CreateCollectionDto) {}

export class CreateReimbursementDto {
  @IsString() @Length(2, 200) description!: string;
  @IsString() @Length(2, 200) particular!: string; // what exactly was bought or paid for
  @IsNumber() @Min(0.01) amount!: number;
  @IsIn(MODES) paymentMode!: PaymentMode; // how the engineer paid it
  @IsEnum(MoneyType) amountType!: MoneyType; // GST or Job
  @IsOptional() @IsString() @Length(0, 500) narration?: string;
  @IsOptional() @IsDateString() spentAt?: string;
  @IsOptional() @IsUUID() ticketId?: string;
}
export class UpdateReimbursementDto extends PartialType(CreateReimbursementDto) {}

export class DecisionDto {
  @IsOptional() @IsString() @Length(0, 300) note?: string;
}

export class ListMoneyQuery extends PageQuery {
  @IsOptional() @IsEnum(MoneyStatus) status?: MoneyStatus;
  @IsOptional() @IsEnum(MoneyType) amountType?: MoneyType;
  @IsOptional() @IsUUID() staffId?: string; // approvers only; everyone else sees just their own
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @IsString() search?: string;
}
