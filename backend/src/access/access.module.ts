import { Global, Module } from '@nestjs/common';
import { AccessController } from './access.controller.js';
import { ModuleAccessService } from './module-access.service.js';

@Global()
@Module({
  controllers: [AccessController],
  providers: [ModuleAccessService],
  exports: [ModuleAccessService],
})
export class AccessModule {}
