import { IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';

export class ForgotPasswordDto {
  @Matches(/^\d{10}$/, { message: 'Mobile number must be exactly 10 digits' })
  mobile!: string;
}

export class ResetPasswordDto {
  @Matches(/^\d{10}$/, { message: 'Mobile number must be exactly 10 digits' })
  mobile!: string;

  @IsString()
  @Length(6, 6, { message: 'Enter the 6-digit code' })
  code!: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(72)
  newPassword!: string;
}
