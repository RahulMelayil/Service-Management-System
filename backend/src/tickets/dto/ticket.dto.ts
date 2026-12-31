import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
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
import {
  ChargeType,
  PaymentMode,
  ServiceType,
  TicketPriority,
  TicketSource,
  TicketStatus,
} from '../../generated/prisma/client.js';

export class CreateTicketDto {
  @IsOptional() @IsUUID() customerId?: string; // required for staff, ignored for customers
  @IsOptional() @IsUUID() assetId?: string;
  @IsOptional() @IsUUID() customerBranchId?: string; // required when the customer has branches
  @IsOptional() @IsUUID() sectionId?: string; // the customer's section / department
  @IsOptional() @IsString() @Length(2, 80) sectionIncharge?: string; // section / department incharge name
  @IsOptional() @IsString() @Length(2, 200) itemDescription?: string; // the product or service
  @IsOptional() @IsString() @Length(1, 80) serialNo?: string;
  @IsOptional() @IsBoolean() itemReceived?: boolean; // an item was taken from the customer: issues an acknowledgement receipt
  @IsOptional() @IsString() @Length(0, 300) accessories?: string; // what came with it: charger, bag ...
  @IsOptional() @IsString() @Length(0, 300) itemCondition?: string; // its condition when received
  @IsOptional() @IsUUID() branchId?: string;
  @IsOptional() @IsEnum(ServiceType) serviceType?: ServiceType;
  @IsString() @Length(5, 2000) problem!: string;
  @IsOptional() @IsEnum(TicketPriority) priority?: TicketPriority;
  @IsOptional() @IsEnum(TicketSource) source?: TicketSource;
}

export class ListTicketsQuery {
  @IsOptional() @IsEnum(TicketStatus) status?: TicketStatus;
  @IsOptional() @IsString() open?: string; // "true" = ASSIGNED / IN_PROGRESS / ON_HOLD
  // The dashboard's own groupings, so a tile and the list it opens always agree.
  @IsOptional() @IsIn(['unassigned', 'open', 'pending', 'overdue', 'closed', 'closedThisMonth', 'handover', 'paymentPending']) bucket?: string;
  @IsOptional() @IsEnum(ServiceType) serviceType?: ServiceType;
  @IsOptional() @IsInt() @Min(1) @Max(3650) minAgeDays?: number; // open calls received at least this many days ago
  @IsOptional() @IsUUID() assignedToId?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() customerBranchId?: string;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsInt() @Min(1) page?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) limit?: number;
}

export class AssignTicketDto {
  @IsUUID() engineerId!: string;
  @IsOptional() @IsString() remarks?: string;
}

export class UpdateStatusDto {
  @IsEnum(TicketStatus) status!: TicketStatus;
  @IsOptional() @IsString() @Length(0, 500) remarks?: string;
}

export class AddChargeDto {
  @IsEnum(ChargeType) type!: ChargeType;
  @IsOptional() @IsString() description?: string;
  @IsNumber() @Min(0) amount!: number;
  @IsOptional() @IsNumber() @Min(0) @Max(28) gstRate?: number;
}

export class PaymentDto {
  @IsNumber() @Min(0.01) amount!: number;
  @IsEnum(PaymentMode) mode!: PaymentMode;
  @IsOptional() @IsString() reference?: string;
}

/** One payment, or a list of them for a customer who pays part cash and part by UPI, cheque and so on. */
export class PaymentsInputDto {
  @IsOptional() @IsNumber() @Min(0.01) amount?: number;
  @IsOptional() @IsEnum(PaymentMode) mode?: PaymentMode;
  @IsOptional() @IsString() reference?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => PaymentDto)
  payments?: PaymentDto[];
}

export class CloseTicketDto {
  @IsString() @Length(5, 2000) resolution!: string;

  // The bill is raised in another application: its number and amount, our cost and what was collected are recorded.
  @IsString() @Length(1, 40) @Matches(/\S/, { message: 'Enter the bill number' }) billNo!: string;
  @IsNumber() @Min(0) billAmount!: number; // with cost, this is what the monthly profit is worked out from
  @IsNumber() @Min(0) cost!: number; // our cost of the service
  @IsOptional() @IsNumber() @Min(0) amountCollected?: number; // compulsory, 0 when nothing was collected; `payments` says how it was paid

  // still sent, in place of amountCollected, by copies of the engineer app installed before this change
  @IsOptional() @IsBoolean() paymentCollected?: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => PaymentDto)
  payment?: PaymentDto;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => PaymentDto)
  payments?: PaymentDto[];
}

export class HandoverRequestDto {
  @IsString() @Length(3, 300) reason!: string;
  @IsOptional() @IsUUID() suggestedToId?: string; // the engineer they would like to take it
}

export class ApproveHandoverDto {
  @IsUUID() engineerId!: string; // who takes the call; the Service head may choose someone other than the suggestion
  @IsOptional() @IsString() @Length(0, 300) note?: string;
}

export class RejectHandoverDto {
  @IsOptional() @IsString() @Length(0, 300) note?: string;
}

export class ListHandoversQuery {
  @IsOptional() @IsIn(['PENDING', 'APPROVED', 'REJECTED']) status?: 'PENDING' | 'APPROVED' | 'REJECTED';
  @IsOptional() @IsInt() @Min(1) page?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) limit?: number;
}
