import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UserRole } from '../generated/prisma/client.js';
import { ALL_MODULES, CONFIGURABLE_ROLES, CUSTOMER_MODULES, MODULES, MODULE_DEFAULTS, PORTAL_ONLY, type ModuleKey } from './modules.js';

const TTL_MS = 10_000;

@Injectable()
export class ModuleAccessService {
  private cache = new Map<UserRole, { at: number; modules: ModuleKey[] }>();

  constructor(private readonly prisma: PrismaService) {}

  /** The modules this role may use: the defaults, adjusted by whatever the admin has set. */
  async modulesFor(role: UserRole): Promise<ModuleKey[]> {
    if (role === 'SUPER_ADMIN') return ALL_MODULES;
    const hit = this.cache.get(role);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.modules;

    const rows = await this.prisma.roleModuleAccess.findMany({ where: { role } });
    const set = new Set<ModuleKey>(MODULE_DEFAULTS[role]);
    for (const r of rows) {
      if (!ALL_MODULES.includes(r.module as ModuleKey)) continue;
      if (r.allowed) set.add(r.module as ModuleKey);
      else set.delete(r.module as ModuleKey);
    }
    const modules = ALL_MODULES.filter(
      (m) => set.has(m) && (role === 'CUSTOMER' ? CUSTOMER_MODULES.includes(m) : !PORTAL_ONLY.includes(m)),
    );
    this.cache.set(role, { at: Date.now(), modules });
    return modules;
  }

  /** True if the role has any one of the given modules. */
  async canAny(role: UserRole, keys: string[]) {
    if (role === 'SUPER_ADMIN') return true;
    const mine = await this.modulesFor(role);
    return keys.some((k) => mine.includes(k as ModuleKey));
  }

  /** Every configurable role against every module, for the admin's setup screen. */
  async matrix() {
    const roles = await Promise.all(
      CONFIGURABLE_ROLES.map(async (role) => {
        const on = new Set(await this.modulesFor(role));
        return {
          role,
          modules: Object.fromEntries(ALL_MODULES.map((m) => [m, on.has(m)])),
          locked: ALL_MODULES.filter((m) => (role === 'CUSTOMER' ? !CUSTOMER_MODULES.includes(m) : PORTAL_ONLY.includes(m))),
        };
      }),
    );
    return { modules: MODULES, roles };
  }

  async set(role: UserRole, module: string, allowed: boolean) {
    if (!CONFIGURABLE_ROLES.includes(role)) throw new BadRequestException('The Super admin always has access to everything');
    if (!ALL_MODULES.includes(module as ModuleKey)) throw new BadRequestException('Unknown module');
    const m = module as ModuleKey;
    if (allowed && (role === 'CUSTOMER' ? !CUSTOMER_MODULES.includes(m) : PORTAL_ONLY.includes(m))) {
      throw new BadRequestException(role === 'CUSTOMER' ? 'Customers can only use their own portal pages' : 'That page is only for customers');
    }
    await this.prisma.roleModuleAccess.upsert({
      where: { role_module: { role, module } },
      update: { allowed },
      create: { role, module, allowed },
    });
    this.cache.delete(role);
    return this.matrix();
  }
}
