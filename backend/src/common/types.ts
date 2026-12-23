import type { UserRole } from '../generated/prisma/client.js';

export interface AuthUser {
  id: string;
  role: UserRole;
  name: string;
  branchId: string | null;
}

export const STAFF_ROLES: UserRole[] = ['SUPER_ADMIN', 'SERVICE_HEAD', 'ENGINEER', 'SALES'];
export const MANAGER_ROLES: UserRole[] = ['SUPER_ADMIN', 'SERVICE_HEAD'];
