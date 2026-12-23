import { PartialType } from '@nestjs/mapped-types';
import { IsInt, IsNumber, IsOptional, IsString, Length, Max, Min } from 'class-validator';

export class CreateProductDto {
  @IsString() @Length(2, 60) category!: string;
  @IsString() @Length(1, 60) brand!: string;
  @IsString() @Length(1, 80) model!: string;
  @IsOptional() @IsString() hsnCode?: string;
  @IsNumber() @Min(0) price!: number;
  @IsOptional() @IsNumber() @Min(0) @Max(28) gstRate?: number;
}
export class UpdateProductDto extends PartialType(CreateProductDto) {}

export class CreateSparePartDto {
  @IsString() @Length(1, 40) partNo!: string;
  @IsString() @Length(2, 120) name!: string;
  @IsOptional() @IsString() hsnCode?: string;
  @IsNumber() @Min(0) unitPrice!: number;
  @IsOptional() @IsNumber() @Min(0) @Max(28) gstRate?: number;
  @IsOptional() @IsInt() @Min(0) stockQty?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100000) minStock?: number; // at or below this the part is flagged for purchase
}
export class UpdateSparePartDto extends PartialType(CreateSparePartDto) {}

export class AdjustStockDto {
  @IsInt() qty!: number; // positive = stock in, negative = stock out / correction
  @IsString() @Length(3, 200) reason!: string;
}
