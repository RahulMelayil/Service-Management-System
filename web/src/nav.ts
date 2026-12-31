export type NavGroup = 'Main' | 'Sales' | 'Service' | 'Insight' | 'Staff' | 'Money' | 'My account' | 'Administration';

export interface NavItem {
  label: string;
  path: string;
  icon: string; // a key in Layout's icon table
  group: NavGroup;
  module?: string; // shown only to roles the admin has given this module
  adminOnly?: boolean; // Super admin only
}

/** Everything in the side menu. No module and not admin-only means everyone sees it. */
export const NAV: NavItem[] = [
  { label: 'Dashboard', path: '/', icon: 'dashboard', group: 'Main' },
  { label: 'Service requests', path: '/tickets', icon: 'tickets', group: 'Main' },
  { label: 'New request', path: '/tickets/new', icon: 'add', group: 'Main', module: 'newTicket' },

  { label: 'Customers', path: '/customers', icon: 'customers', group: 'Sales', module: 'customers' },
  { label: 'Estimates', path: '/estimates', icon: 'estimates', group: 'Sales', module: 'estimates' },
  { label: 'AMC contracts', path: '/amc', icon: 'amc', group: 'Sales', module: 'amc' },

  { label: 'Service centres', path: '/service-centres', icon: 'centres', group: 'Service', module: 'serviceCentres' },

  { label: 'Customer ratings', path: '/ratings', icon: 'ratings', group: 'Insight', module: 'ratings' },
  { label: 'Reports', path: '/reports', icon: 'reports', group: 'Insight', module: 'reports' },
  { label: 'TA/DA', path: '/tada', icon: 'tada', group: 'Staff', module: 'tada' },
  { label: 'Marketing visits', path: '/visits', icon: 'visits', group: 'Staff', module: 'visits' },

  { label: 'Collected amount', path: '/collections', icon: 'wallet', group: 'Money', module: 'collections' },
  { label: 'Reimbursement', path: '/reimbursements', icon: 'claims', group: 'Money', module: 'reimbursements' },

  { label: 'My branches', path: '/my-branches', icon: 'branches', group: 'My account', module: 'myBranches' },

  { label: 'Users', path: '/users', icon: 'users', group: 'Administration', adminOnly: true },
  { label: 'TA/DA policy', path: '/tada-policy', icon: 'policy', group: 'Administration', adminOnly: true },
  { label: 'SLA time', path: '/sla', icon: 'sla', group: 'Administration', adminOnly: true },
  { label: 'Role access', path: '/role-access', icon: 'access', group: 'Administration', adminOnly: true },
  { label: 'Audit log', path: '/audit', icon: 'audit', group: 'Administration', adminOnly: true },
];
