import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UserRole } from '../generated/prisma/client.js';
import { ALL_SECTIONS, CONFIGURABLE_ROLES, CUSTOMER_SECTIONS, DASHBOARD_SECTIONS, ROLE_DEFAULTS, type SectionKey } from './sections.js';

@Injectable()
export class DashboardAccessService {
  constructor(private readonly prisma: PrismaService) {}

  /** The sections this role may see: the defaults, adjusted by whatever the admin has set. */
  async sectionsFor(role: UserRole): Promise<SectionKey[]> {
    if (role === 'SUPER_ADMIN') return ALL_SECTIONS;
    const rows = await this.prisma.dashboardAccess.findMany({ where: { role } });
    const set = new Set<SectionKey>(ROLE_DEFAULTS[role]);
    for (const r of rows) {
      if (!ALL_SECTIONS.includes(r.section as SectionKey)) continue;
      if (r.allowed) set.add(r.section as SectionKey);
      else set.delete(r.section as SectionKey);
    }
    return ALL_SECTIONS.filter((s) => set.has(s) && (role !== 'CUSTOMER' || CUSTOMER_SECTIONS.includes(s)));
  }

  async can(role: UserRole, section: SectionKey) {
    return (await this.sectionsFor(role)).includes(section);
  }

  /** Every configurable role against every section, for the admin's setup screen. */
  async matrix() {
    const roles = await Promise.all(
      CONFIGURABLE_ROLES.map(async (role) => {
        const on = new Set(await this.sectionsFor(role));
        return {
          role,
          sections: Object.fromEntries(ALL_SECTIONS.map((s) => [s, on.has(s)])),
          // sections that can never be turned on for this role
          locked: role === 'CUSTOMER' ? ALL_SECTIONS.filter((s) => !CUSTOMER_SECTIONS.includes(s)) : [],
        };
      }),
    );
    return { sections: DASHBOARD_SECTIONS, roles };
  }

  async set(role: UserRole, section: string, allowed: boolean) {
    if (!CONFIGURABLE_ROLES.includes(role)) throw new BadRequestException('The Super admin always sees the whole dashboard');
    if (!ALL_SECTIONS.includes(section as SectionKey)) throw new BadRequestException('Unknown dashboard section');
    if (role === 'CUSTOMER' && allowed && !CUSTOMER_SECTIONS.includes(section as SectionKey)) {
      throw new BadRequestException('Customers can only be shown their own requests and invoices, never company-wide figures');
    }
    await this.prisma.dashboardAccess.upsert({
      where: { role_section: { role, section } },
      update: { allowed },
      create: { role, section, allowed },
    });
    return this.matrix();
  }
}
