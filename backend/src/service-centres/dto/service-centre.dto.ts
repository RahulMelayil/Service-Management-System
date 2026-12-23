import { PartialType } from '@nestjs/mapped-types';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Min,
} from 'class-validator';
import { PageQuery } from '../../common/pagination.js';
import { RepairStatus, WarrantyStatus } from '../../generated/prisma/client.js';

export class CreateServiceCentreDto {
  @IsString() @Length(2, 120) name!: string;
  @IsOptional() @IsString() @Length(2, 80) contactPerson?: string;
  @IsOptional() @Matches(/^\d{10}$/, { message: 'Mobile number must be exactly 10 digits' }) mobile?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() @Length(0, 200) authorisedFor?: string; // brands or products they service
}

export class UpdateServiceCentreDto extends PartialType(CreateServiceCentreDto) {
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ListCentresQuery extends PageQuery {
  @IsOptional() @IsString() search?: string;
}

/** Sending a component of a customer's request out to a centre. */
export class CreateExternalRepairDto {
  @IsUUID() serviceCentreId!: string;
  @IsString() @Length(2, 200) component!: string; // e.g. Motherboard
  @IsOptional() @IsString() @Length(1, 80) serialNo?: string;
  @IsEnum(WarrantyStatus) warrantyStatus!: WarrantyStatus;
  @IsOptional() @IsString() @Length(0, 300) warrantyNote?: string;
  @IsOptional() @IsDateString() sentAt?: string;
  @IsOptional() @IsDateString() expectedBackAt?: string;
  @IsOptional() @IsString() @Length(0, 80) centreRefNo?: string;
  @IsOptional() @IsString() @Length(0, 500) notes?: string;
}

/** Recording where it has got to. */
export class UpdateExternalRepairDto {
  @IsOptional() @IsEnum(RepairStatus) status?: RepairStatus;
  @IsOptional() @IsEnum(WarrantyStatus) warrantyStatus?: WarrantyStatus;
  @IsOptional() @IsString() @Length(0, 300) warrantyNote?: string;
  @IsOptional() @IsDateString() expectedBackAt?: string | null;
  @IsOptional() @IsString() @Length(0, 80) centreRefNo?: string;
  @IsOptional() @IsString() @Length(0, 80) replacementSerialNo?: string;
  @IsOptional() @IsNumber() @Min(0) centreCost?: number | null;
  @IsOptional() @IsBoolean() chargeToCustomer?: boolean;
  @IsOptional() @IsString() @Length(0, 500) notes?: string;
}

export class ListRepairsQuery extends PageQuery {
  @IsOptional() @IsEnum(RepairStatus) status?: RepairStatus;
  @IsOptional() @IsEnum(WarrantyStatus) warrantyStatus?: WarrantyStatus;
  @IsOptional() @IsUUID() serviceCentreId?: string;
  @IsOptional() @IsUUID() ticketId?: string;
  @IsOptional() @IsIn(['atCentre']) view?: 'atCentre'; // still with the centre: sent, in repair, repaired or replaced but not collected
  @IsOptional() @IsString() search?: string;
}
