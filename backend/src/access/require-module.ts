import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ModuleAccessService } from './module-access.service.js';
import type { ModuleKey } from './modules.js';
import type { AuthUser } from '../common/types.js';

export const MODULE_KEY = 'requiredModules';

/**
 * Lets a route through only for roles the admin has given the module to (any one of the listed ones).
 * On a method it replaces the class's setting, so one controller can serve several modules.
 */
export const RequireModule = (...modules: ModuleKey[]) => SetMetadata(MODULE_KEY, modules);

@Injectable()
export class ModuleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly access: ModuleAccessService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<ModuleKey[] | undefined>(MODULE_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!required || required.length === 0) return true;
    const user = ctx.switchToHttp().getRequest().user as AuthUser | undefined;
    if (!user) return false;
    if (await this.access.canAny(user.role, required)) return true;
    throw new ForbiddenException('Your role does not have access to this part of the system');
  }
}
