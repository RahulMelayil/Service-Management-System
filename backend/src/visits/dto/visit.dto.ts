import { IsDateString, IsIn, IsNumber, IsOptional, IsString, IsUUID, Length, Matches, Max, Min } from 'class-validator';
import { PageQuery } from '../../common/pagination.js';

export class StartVisitDto {
  @IsOptional() @IsUUID() customerId?: string; // an existing customer ...
  @IsOptional() @IsString() @Length(2, 120) prospectName?: string; // ... or someone new we are going to meet
  @IsOptional() @IsString() @Length(2, 80) contactPerson?: string;
  @IsOptional() @Matches(/^\d{10}$/, { message: 'Mobile number must be exactly 10 digits' }) contactMobile?: string;
  @IsString() @Length(3, 200) purpose!: string;
  @IsOptional() @IsString() @Length(0, 200) place?: string;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) lat?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) lng?: number;
}

export class EndVisitDto {
  @IsString() @Length(3, 500) outcome!: string;
  @IsOptional() @IsString() @Length(0, 300) nextAction?: string;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) lat?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) lng?: number;
}

export class ListVisitsQuery extends PageQuery {
  @IsOptional() @IsIn(['active', 'done']) status?: 'active' | 'done'; // active = still out
  @IsOptional() @IsUUID() staffId?: string; // managers only; everyone else sees their own
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @IsString() search?: string;
}
