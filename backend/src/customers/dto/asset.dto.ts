import { PartialType } from '@nestjs/mapped-types';
import { IsDateString, IsOptional, IsString, IsUUID } from 'class-validator';

export class CreateAssetDto {
  @IsUUID() productId!: string;
  @IsOptional() @IsUUID() customerBranchId?: string; // which of the customer's branches holds it
  @IsOptional() @IsString() serialNo?: string;
  @IsOptional() @IsDateString() purchaseDate?: string;
  @IsOptional() @IsDateString() warrantyEnd?: string;
  @IsOptional() @IsDateString() amcEnd?: string;
}
export class UpdateAssetDto extends PartialType(CreateAssetDto) {}
