import { Body, Controller, Delete, HttpCode, Param, Post } from '@nestjs/common';
import { IsIn, IsString } from 'class-validator';
import { PushService } from './push.service.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { AuthUser } from '../common/types.js';

class RegisterDeviceDto {
  @IsString() token!: string;
  @IsIn(['android', 'ios', 'web']) platform!: string;
}

@Controller('devices')
export class DevicesController {
  constructor(private readonly push: PushService) {}

  @Post()
  @HttpCode(200)
  async register(@CurrentUser() user: AuthUser, @Body() dto: RegisterDeviceDto) {
    await this.push.register(user.id, dto.token, dto.platform);
    return { ok: true };
  }

  @Delete(':token')
  async unregister(@CurrentUser() user: AuthUser, @Param('token') token: string) {
    await this.push.unregister(user.id, token);
    return { ok: true };
  }
}
