import { PartialType } from '@nestjs/mapped-types';
import { IsBoolean, IsOptional, IsString, Length, ValidateIf } from 'class-validator';

export class CreateSectionDto {
  @IsString()
  @Length(2, 80)
  name!: string;

  @IsOptional() @ValidateIf((o) => o.inchargeName !== '') @IsString() @Length(2, 80) inchargeName?: string; // an empty string clears it; // section / department in-charge
}

export class UpdateSectionDto extends PartialType(CreateSectionDto) {
  @IsOptional() @IsBoolean() isActive?: boolean;
}
