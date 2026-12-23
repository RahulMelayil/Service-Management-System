import type { UserRole } from '../generated/prisma/client.js';

/**
 * The parts of the system the admin can switch on or off for each role.
 * The dashboard and Service requests list are always there for everyone (they are scoped to what the person may see),
 * and Users, Audit log, TA/DA policy and Role access are admin-only, so none of those appear here.
 */
export const MODULES = [
  { key: 'newTicket', label: 'New service request', group: 'Service', description: 'Raise a service request. Customers raise their own; staff raise one for a customer.' },
  { key: 'customers', label: 'Customers', group: 'Sales', description: 'The customer list, their branches and assets, and payment terms.' },
  { key: 'estimates', label: 'Estimates', group: 'Sales', description: 'Make estimates, follow them up and convert them to job cards.' },
  { key: 'invoices', label: 'Job Cards', group: 'Sales', description: 'Raise, edit and print job cards and record the payments received.' },
  { key: 'amc', label: 'AMC contracts', group: 'Sales', description: 'AMC contracts and their renewals.' },
  { key: 'spares', label: 'Spare parts', group: 'Stock', description: 'Add parts, adjust stock and see stock history. Engineers can always pick parts on their own requests.' },
  { key: 'dealers', label: 'Dealers', group: 'Stock', description: 'The dealers parts are bought from, and their credit terms.' },
  { key: 'purchases', label: 'Purchase invoices', group: 'Stock', description: 'Enter dealer invoices (adds stock) and record payments to dealers.' },
  { key: 'ratings', label: 'Customer ratings', group: 'Insight', description: 'The star ratings and comments customers give after a service, with who attended each call.' },
  { key: 'reports', label: 'Reports', group: 'Insight', description: 'The reports and their Excel downloads.' },
  { key: 'tada', label: 'TA/DA claims', group: 'Staff', description: 'Make, submit and review travel and daily allowance claims.' },
  { key: 'collections', label: 'Collected amount', group: 'Money', description: 'Record money collected from customers and hand it in. The Service head approves and closes each entry.' },
  { key: 'reimbursements', label: 'Reimbursement', group: 'Money', description: 'Claim back money spent for the company. The Service head approves and closes each claim.' },
  { key: 'serviceCentres', label: 'Service centres', group: 'Stock', description: 'The outside service centres, and the components sent to them for warranty or repair.' },
  { key: 'visits', label: 'Marketing visits', group: 'Staff', description: 'Log trips out to customers and prospects, with where the person was.' },
  { key: 'myInvoices', label: 'My job cards', group: 'Customer portal', description: 'A customer viewing their own job cards.' },
  { key: 'myBranches', label: 'My branches', group: 'Customer portal', description: 'A customer managing their own branches.' },
] as const;

export type ModuleKey = (typeof MODULES)[number]['key'];
export const ALL_MODULES: ModuleKey[] = MODULES.map((m) => m.key);

const STAFF_DEFAULT: ModuleKey[] = ['newTicket', 'customers', 'estimates', 'invoices', 'amc', 'spares', 'dealers', 'purchases', 'reports', 'tada', 'collections', 'reimbursements', 'serviceCentres', 'visits'];

/** What each role may use until the admin changes it. Engineers start with their own work only, none of the office modules. */
export const MODULE_DEFAULTS: Record<UserRole, ModuleKey[]> = {
  SUPER_ADMIN: ALL_MODULES,
  SERVICE_HEAD: [...STAFF_DEFAULT, 'ratings'],
  SALES: STAFF_DEFAULT,
  ENGINEER: ['newTicket', 'collections', 'reimbursements', 'visits'], // they can log a request but never take one: only the Service head assigns
  CUSTOMER: ['newTicket', 'myInvoices', 'myBranches'],
};

/** Customers can only ever have their own portal's modules; staff never get the customer portal ones. */
export const CUSTOMER_MODULES: ModuleKey[] = ['newTicket', 'myInvoices', 'myBranches'];
export const PORTAL_ONLY: ModuleKey[] = ['myInvoices', 'myBranches'];
export const CONFIGURABLE_ROLES: UserRole[] = ['SERVICE_HEAD', 'SALES', 'ENGINEER', 'CUSTOMER'];
