import { PartialType } from '@nestjs/mapped-types';
import { IsNumber, IsOptional, IsString, Length, Max, Min } from 'class-validator';

export class CreateProductDto {
  @IsString() @Length(2, 60) category!: string;
  @IsString() @Length(1, 60) brand!: string;
  @IsString() @Length(1, 80) model!: string;
  @IsOptional() @IsString() hsnCode?: string;
  @IsNumber() @Min(0) price!: number;
  @IsOptional() @IsNumber() @Min(0) @Max(28) gstRate?: number;
}
export class UpdateProductDto extends PartialType(CreateProductDto) {}
