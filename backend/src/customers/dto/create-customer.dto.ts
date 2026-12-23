import { IsBoolean, IsEmail, IsEnum, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import { PaymentTerms } from '../../generated/prisma/client.js';

export class CreateCustomerDto {
  @IsString()
  @Length(2, 120)
  name!: string;

  @IsOptional()
  @IsBoolean()
  isCompany?: boolean;

  @IsOptional()
  @Matches(/^[0-9]{2}[A-Z0-9]{13}$/, { message: 'gstin must be a valid 15-character GSTIN' })
  gstin?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  // whose reference (c/o) this customer came through
  @IsOptional()
  @IsString()
  @Length(2, 80)
  referredBy?: string;

  @Matches(/^\d{10}$/, { message: 'Mobile number must be exactly 10 digits' })
  mobile!: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @Matches(/^\d{2}$/, { message: 'stateCode must be the 2-digit GST state code' })
  stateCode?: string;

  // Admin only: COD = pay on delivery, CREDIT = pay within creditDays of the invoice date.
  @IsOptional()
  @IsEnum(PaymentTerms)
  paymentTerms?: PaymentTerms;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  creditDays?: number;
}
