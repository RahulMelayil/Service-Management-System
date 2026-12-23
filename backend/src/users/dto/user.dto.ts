import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsArray, IsBoolean, IsEmail, IsEnum, IsOptional, IsString, IsUUID, Length, Matches, MinLength } from 'class-validator';
import { UserRole } from '../../generated/prisma/client.js';

export class CreateUserDto {
  @IsString()
  @Length(2, 80)
  name!: string;

  @Matches(/^\d{10}$/, { message: 'Mobile number must be exactly 10 digits' })
  mobile!: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsEnum(UserRole)
  role!: UserRole;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  skills?: string[];

  @IsOptional()
  @IsString()
  taDaGrade?: string;
}

export class UpdateUserDto extends PartialType(OmitType(CreateUserDto, ['password'] as const)) {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ResetPasswordDto {
  @IsString()
  @MinLength(8)
  password!: string;
}

export class CreateBranchDto {
  @IsString()
  @Length(2, 80)
  name!: string;

  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() gstin?: string;
  @IsOptional() @Matches(/^\d{10}$/, { message: 'Mobile number must be exactly 10 digits' }) phone?: string;
}
