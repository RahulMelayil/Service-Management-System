import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AmcController } from './amc.controller.js';
import { AmcService } from './amc.service.js';

@Module({
  imports: [ScheduleModule.forRoot()],
  controllers: [AmcController],
  providers: [AmcService],
})
export class AmcModule {}
