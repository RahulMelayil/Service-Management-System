import { IsEnum, IsLatitude, IsLongitude, IsOptional, IsString, Matches } from 'class-validator';
import { AttachmentKind } from '../../generated/prisma/client.js';

export class GeoDto {
  @IsLatitude() lat!: number;
  @IsLongitude() lng!: number;
  @IsOptional() @IsString() notes?: string;
}

export class UploadDto {
  @IsEnum(AttachmentKind) kind!: AttachmentKind;
}

export class SignatureDto {
  @Matches(/^data:image\/png;base64,/, { message: 'signature must be a PNG data URL' })
  dataUrl!: string;
}
