import { IsString, Matches, MinLength } from 'class-validator';

export class LoginDto {
  @Matches(/^\d{10}$/, { message: 'Mobile number must be exactly 10 digits' })
  username!: string; // the person's 10-digit mobile number

  @IsString()
  @MinLength(6)
  password!: string;
}

export class RefreshDto {
  @IsString()
  refreshToken!: string;
}

export class ChangePasswordDto {
  @IsString()
  currentPassword!: string;

  @IsString()
  @MinLength(8)
  newPassword!: string;
}
