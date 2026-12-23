import {
  Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, StreamableFile, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { createReadStream } from 'node:fs';
import { IsDateString } from 'class-validator';
import { FieldService } from './field.service.js';
import { GeoDto, SignatureDto, UploadDto } from './dto/field.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { AuthUser } from '../common/types.js';

class DateQuery {
  @IsDateString() date!: string;
}

const upload = FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } });

@Controller()
export class FieldController {
  constructor(private readonly field: FieldService) {}

  @Post('tickets/:id/visits/check-in')
  @Roles('ENGINEER')
  @HttpCode(200)
  checkIn(@Param('id', ParseUUIDPipe) id: string, @Body() dto: GeoDto, @CurrentUser() user: AuthUser) {
    return this.field.checkIn(id, dto, user);
  }

  @Post('tickets/:id/visits/check-out')
  @Roles('ENGINEER')
  @HttpCode(200)
  checkOut(@Param('id', ParseUUIDPipe) id: string, @Body() dto: GeoDto, @CurrentUser() user: AuthUser) {
    return this.field.checkOut(id, dto, user);
  }

  @Get('tickets/:id/visits')
  visits(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.field.visits(id, user);
  }

  @Get('me/travel-suggestion')
  @Roles('ENGINEER')
  travel(@Query() q: DateQuery, @CurrentUser() user: AuthUser) {
    return this.field.travelSuggestion(user, q.date);
  }

  @Post('tickets/:id/attachments')
  @UseInterceptors(upload)
  uploadToTicket(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.field.upload(id, file, dto.kind, user);
  }

  @Post('tickets/:id/signature')
  @Roles('ENGINEER', 'SERVICE_HEAD')
  signature(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SignatureDto, @CurrentUser() user: AuthUser) {
    return this.field.saveSignature(id, dto.dataUrl, user);
  }

  @Get('tickets/:id/attachments')
  list(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.field.list(id, user);
  }

  /** TA/DA bill photo; returns the attachment id to put in the claim line's billUrl. */
  @Post('bills')
  @UseInterceptors(upload)
  uploadBill(@UploadedFile() file: Express.Multer.File, @CurrentUser() user: AuthUser) {
    return this.field.upload(null, file, 'BILL', user);
  }

  @Get('files/:id')
  async file(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    const f = await this.field.resolveFile(id, user);
    return new StreamableFile(createReadStream(f.fullPath), {
      type: f.mimeType,
      disposition: `inline; filename="${encodeURIComponent(f.fileName)}"`,
    });
  }
}
