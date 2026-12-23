import type { UserRole } from '../generated/prisma/client.js';

/** The parts of the dashboard the admin can show or hide for each role. */
export const DASHBOARD_SECTIONS = [
  { key: 'tickets', label: 'Request counts', description: 'Unassigned, open, overdue and closed requests. For customers: their own requests and the recent list.' },
  { key: 'collections', label: 'Collections', description: 'Money collected today and this month. An engineer sees only their own.' },
  { key: 'invoices', label: 'Job cards', description: 'Unpaid, overdue and paid job cards, and customers whose billing is blocked. Customers see their own.' },
  { key: 'payables', label: 'Payable to dealers', description: 'What is owed to dealers and what is past its credit period.' },
  { key: 'profit', label: 'Monthly profit', description: 'Income from closed service requests, their cost, and the profit and margin each month. Sensitive: off for everyone but the Service head by default.' },
  { key: 'engineerPerformance', label: 'Engineer performance', description: 'Calls assigned, attended, closed and pending for each engineer. An engineer given this sees only their own row.' },
  { key: 'engineerMoney', label: 'Engineer collections and reimbursements', description: 'For each engineer: the money collected and the reimbursements claimed, by status. An engineer given this sees only their own row.' },
  { key: 'analyticsSales', label: 'Sales by customer', description: 'Monthly sales to each customer, with when they were last billed.' },
  { key: 'analyticsPurchases', label: 'Purchases by dealer', description: 'Monthly purchases from each dealer.' },
  { key: 'estimates', label: 'Estimates and follow-ups', description: 'Estimate-to-job-card conversion, follow-ups due, and the conversion list.' },
] as const;

export type SectionKey = (typeof DASHBOARD_SECTIONS)[number]['key'];
export const ALL_SECTIONS: SectionKey[] = DASHBOARD_SECTIONS.map((s) => s.key);

/** What each role sees until the admin changes it: the dashboard as it was before this setting existed. */
export const ROLE_DEFAULTS: Record<UserRole, SectionKey[]> = {
  SUPER_ADMIN: ALL_SECTIONS,
  SERVICE_HEAD: ALL_SECTIONS,
  SALES: ['tickets', 'collections', 'invoices', 'payables', 'analyticsSales', 'analyticsPurchases', 'estimates'],
  ENGINEER: ['tickets', 'collections'],
  CUSTOMER: ['tickets', 'invoices'],
};

/**
 * Customers must never be shown company-wide figures, so these are the only sections they can ever have.
 * The Super admin always sees everything, so that role cannot be locked out and is not configurable.
 */
export const CUSTOMER_SECTIONS: SectionKey[] = ['tickets', 'invoices'];
export const CONFIGURABLE_ROLES: UserRole[] = ['SERVICE_HEAD', 'SALES', 'ENGINEER', 'CUSTOMER'];
