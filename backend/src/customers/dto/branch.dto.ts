import { PartialType } from '@nestjs/mapped-types';
import { IsBoolean, IsOptional, IsString, Length, Matches } from 'class-validator';

export class CreateBranchDto {
  @IsString()
  @Length(2, 80)
  name!: string;

  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() city?: string;

  @IsOptional()
  @Matches(/^\d{2}$/, { message: 'stateCode must be the 2-digit GST state code' })
  stateCode?: string;

  @IsOptional()
  @Matches(/^[0-9]{2}[A-Z0-9]{13}$/, { message: 'gstin must be a valid 15-character GSTIN' })
  gstin?: string;

  @IsOptional() @IsString() @Length(2, 80) contactName?: string;

  @IsOptional()
  @Matches(/^\d{10}$/, { message: 'Mobile number must be exactly 10 digits' })
  contactMobile?: string;
}

export class UpdateBranchDto extends PartialType(CreateBranchDto) {
  @IsOptional() @IsBoolean() isActive?: boolean;
}
