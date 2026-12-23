import { PartialType } from '@nestjs/mapped-types';
import { IsBoolean, IsDateString, IsEnum, IsNumber, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';
import { ClaimStatus, VehicleType } from '../../generated/prisma/client.js';
import { PageQuery } from '../../common/pagination.js';

export class UpsertPolicyDto {
  @IsString() @Length(1, 20) grade!: string;
  @IsNumber() @Min(0) twoWheelerPerKm!: number;
  @IsNumber() @Min(0) fourWheelerPerKm!: number;
  @IsNumber() @Min(0) daLocal!: number;
  @IsNumber() @Min(0) daOutstation!: number;
  @IsOptional() @IsNumber() @Min(0) lodgingCap?: number;
  @IsOptional() @IsNumber() @Min(0) billRequiredAbove?: number;
}

export class CreateClaimDto {
  @IsDateString() periodFrom!: string;
  @IsDateString() periodTo!: string;
}

export class AddClaimLineDto {
  @IsDateString() date!: string;
  @IsOptional() @IsUUID() ticketId?: string;
  @IsString() @Length(2, 120) fromPlace!: string;
  @IsString() @Length(2, 120) toPlace!: string;
  @IsEnum(VehicleType) vehicle!: VehicleType;
  @IsOptional() @IsNumber() @Min(0) @Max(2000) km?: number;
  @IsOptional() @IsNumber() @Min(0) fare?: number; // public transport / other: actual fare
  @IsOptional() @IsBoolean() isOutstation?: boolean;
  @IsOptional() @IsNumber() @Min(0) otherAmount?: number;
  @IsOptional() @IsString() otherNote?: string;
  @IsOptional() @IsString() billUrl?: string;
}

export class DecideClaimDto {
  @IsOptional() @IsNumber() @Min(0) approvedAmount?: number;
  @IsOptional() @IsString() remarks?: string;
}

export class PayClaimDto {
  @IsString() @Length(2, 60) paymentRef!: string;
}

export class UpdatePolicyDto extends PartialType(UpsertPolicyDto) {}

export class ListClaimsQuery extends PageQuery {
  @IsOptional() @IsEnum(ClaimStatus) status?: ClaimStatus;
  @IsOptional() @IsUUID() staffId?: string;
}
