import type { DocCompany } from '../components/DocumentView';

export type Role ='SUPER_ADMIN' | 'SERVICE_HEAD' | 'ENGINEER' | 'SALES' | 'CUSTOMER';
export type TicketStatus = 'NEW' | 'ASSIGNED' | 'IN_PROGRESS' | 'ON_HOLD' | 'CLOSED' | 'INVOICED' | 'CANCELLED';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type ServiceType = 'WARRANTY' | 'AMC' | 'CHARGEABLE' | 'INSTALLATION' | 'SALE' | 'OTHER'; // CHARGEABLE is shown as "Service"
export type PaymentMode = 'CASH' | 'UPI' | 'CARD' | 'CHEQUE' | 'BANK_TRANSFER' | 'CREDIT';
export type ChargeType = 'LABOUR' | 'VISIT' | 'OTHER';

export interface SessionUser {
  id: string;
  name: string;
  role: Role;
  email: string | null;
  mobile: string;
  branchId: string | null;
  modules?: string[]; // the parts of the system this person's role may use (the admin sets these)
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export type PaymentTerms = 'COD' | 'CREDIT';

export interface Customer {
  id: string;
  name: string;
  isCompany: boolean;
  gstin: string | null;
  email: string | null;
  mobile: string;
  address: string | null;
  city: string | null;
  stateCode?: string | null;
  paymentTerms: PaymentTerms;
  creditDays: number;
  referredBy?: string | null; // whose reference (c/o) this customer came through
  userId?: string | null;
  billingBlocked?: boolean; // list only
  canDelete?: boolean; // false once the customer has requests, invoices or AMC contracts
  _count?: { tickets: number; assets: number; invoices?: number; amcContracts?: number; branches?: number };
}

export interface CustomerSection {
  id: string;
  customerId: string;
  name: string;
  inchargeName?: string | null;
  isActive: boolean;
  _count?: { tickets: number; estimates: number; invoices: number };
}

export interface CustomerBranch {
  id: string;
  customerId: string;
  name: string;
  address: string | null;
  city: string | null;
  stateCode: string | null;
  gstin: string | null;
  contactName: string | null;
  contactMobile: string | null;
  isActive: boolean;
  _count?: { assets: number; tickets: number; invoices: number };
}

export interface BillingStatus {
  blocked: boolean;
  outstanding: number;
  overdueAmount: number;
  overdue: { id: string; invoiceNo: string; dueDate: string | null; balance: number }[];
}

export interface Dealer {
  id: string;
  name: string;
  contactPerson: string | null;
  mobile: string | null;
  email: string | null;
  gstin: string | null;
  address: string | null;
  city: string | null;
  isActive: boolean;
  creditDays: number; // days the dealer allows before payment is due
  payable?: number; // what we owe this dealer
  overduePayable?: number; // the part of it past due
  canDelete?: boolean;
  _count?: { purchases: number };
}

export type PurchaseStatus = 'UNPAID' | 'PARTIAL' | 'PAID';

export interface PurchaseRow {
  id: string;
  invoiceNo: string;
  invoiceDate: string;
  dueDate: string | null;
  subtotal: string;
  taxAmount: string;
  total: string;
  amountPaid: string;
  status: PurchaseStatus;
  balance: number;
  isOverdue: boolean;
  notes: string | null;
  dealer: { id: string; name: string };
  _count: { items: number };
}

export interface PurchaseDetail extends Omit<PurchaseRow, '_count'> {
  createdBy: { name: string };
  payments: { id: string; amount: string; mode: PaymentMode; reference: string | null; paidAt: string; createdBy: { name: string } }[];
  items: { id: string; qty: number; unitCost: string; gstRate: string; total: string; sparePart: { id: string; partNo: string; name: string; stockQty: number } }[];
}

export interface StockMovementRow {
  id: string;
  qty: number;
  type: 'OPENING' | 'PURCHASE' | 'PURCHASE_REVERSAL' | 'TICKET_USE' | 'TICKET_RETURN' | 'ADJUSTMENT';
  note: string | null;
  balanceAfter: number;
  createdAt: string;
  createdBy: { name: string } | null;
}

export interface Product {
  id: string;
  category: string;
  brand: string;
  model: string;
  hsnCode: string | null;
  price: string;
  gstRate: string;
}

export interface Asset {
  id: string;
  serialNo: string | null;
  purchaseDate: string | null;
  warrantyEnd: string | null;
  amcEnd: string | null;
  customerBranchId?: string | null;
  customerBranch?: { id: string; name: string } | null;
  product: Product;
}

export interface SparePart {
  id: string;
  partNo: string;
  name: string;
  hsnCode: string | null;
  unitPrice: string;
  gstRate: string;
  stockQty: number;
  minStock: number;
}

export interface UserRow {
  id: string;
  name: string;
  email: string | null;
  mobile: string;
  role: Role;
  isActive: boolean;
  skills: string[];
  taDaGrade?: string | null;
  branchId?: string | null;
  branch: { id: string; name: string } | null;
  canDelete?: boolean; // false once the user has any transactions
}

export interface EngineerLoad {
  id: string;
  name: string;
  mobile: string;
  skills: string[];
  openTickets: number;
}

export interface TicketListItem {
  id: string;
  ticketNo: string;
  status: TicketStatus;
  priority: Priority;
  serviceType: ServiceType;
  problem: string;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  slaDueAt: string | null;
  paymentState?: 'PENDING' | 'COLLECTED' | null; // once billed: payment pending or collected (staff only)
  customer: { id: string; name: string; mobile: string };
  customerBranch?: { id: string; name: string } | null;
  section?: { id: string; name: string; inchargeName?: string | null } | null;
  sectionIncharge?: string | null; // incharge of the section, as given on the request
  itemDescription?: string | null; // the product or service
  serialNo?: string | null;
  handovers?: { id: string }[]; // pending handover requests
  assignedTo: { id: string; name: string } | null;
  asset: { id: string; serialNo: string | null; product: { brand: string; model: string; category: string } } | null;
}

export interface TicketDetail extends Omit<TicketListItem, 'customer' | 'assignedTo'> {
  source: string;
  resolution: string | null;
  closedAt: string | null;
  assignedAt: string | null;
  customer: Customer & { userId: string | null };
  customerBranch?: CustomerBranch | null;
  itemReceived: boolean;
  accessories: string | null;
  itemCondition: string | null;
  receivedAt: string | null;
  createdBy: { id: string; name: string } | null;
  createdById: string | null;
  closeBillNo: string | null;
  closeBillAmount: string | null;
  closeCost: string | null;
  closePaymentCollected: boolean | null;
  externalRepairs: ExternalRepairRow[];
  handovers: HandoverRow[];
  assignedTo: { id: string; name: string; mobile: string } | null;
  asset: (Asset & { product: Product }) | null;
  statusHistory: {
    id: string;
    fromStatus: TicketStatus | null;
    toStatus: TicketStatus;
    remarks: string | null;
    createdAt: string;
    changedBy: { id: string; name: string; role: Role };
  }[];
  spares: { id: string; qty: number; unitPrice: string; gstRate: string; chargeable: boolean; sparePart: { id: string; partNo: string; name: string } }[];
  charges: { id: string; type: ChargeType; description: string | null; amount: string; gstRate: string }[];
  payments: { id: string; amount: string; mode: PaymentMode; reference: string | null; paidAt: string; collectedBy: { id: string; name: string } }[];
  totals: { taxable: number; tax: number; total: number; paid: number; balance: number };
  invoice?: { id: string; invoiceNo: string } | null;
  feedback?: { rating: number; comment: string | null } | null;
}

export interface DashboardSummary {
  sections: string[]; // the dashboard sections this person's role may see; the rest are not sent
  counts?: Partial<Record<TicketStatus, number>>;
  unassigned?: number;
  open?: number;
  overdue?: number;
  closedThisMonth?: number;
  estimates?: {
    open: { count: number; amount: number };
    followUpsDue: number; // today or earlier
    followUpsOverdue: number; // earlier than today
    converted: number; // last 6 months
    conversionRate: number; // % of estimates made in the last 6 months that became invoices
  };
  collectedToday?: number;
  collectedThisMonth?: number;
  staffMoney?: { collected: { count: number; amount: number }; reimbursed: { count: number; amount: number } }; // this month, rejected left out
  paymentPending?: number; // billed requests whose payment has not been collected
  engineers?: EngineerLoad[];
  // everyone except engineers; customers see their own invoices
  invoices?: {
    unpaid: { count: number; amount: number }; // unpaid + part-paid, amount = balance still owed
    partial: { count: number };
    paid: { count: number; amount: number };
    overdue: { count: number; amount: number };
  };
  blockedCustomers?: number; // staff only: customers whose billing is on hold
  profit?: {
    month: string; // "2026-10"
    jobs: number;
    income: number;
    cost: number;
    profit: number;
    margin: number | null; // % of income
    previous: { month: string; profit: number; margin: number | null } | null;
  };
  payables?: { unpaid: { count: number; amount: number }; overdue: { count: number; amount: number } }; // owed to dealers
  // customers only
  total?: number;
  pending?: number;
  closed?: number;
  recent?: {
    id: string;
    ticketNo: string;
    problem: string;
    status: TicketStatus;
    createdAt: string;
    assignedTo: { name: string; mobile: string } | null;
  }[];
}

// ---------- Phase 2 ----------

export type InvoiceStatus = 'UNPAID' | 'PARTIAL' | 'PAID' | 'CANCELLED';
export type ClaimStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'PAID';
export type VehicleType = 'TWO_WHEELER' | 'FOUR_WHEELER' | 'PUBLIC_TRANSPORT' | 'OTHER';

export interface InvoiceRow {
  id: string;
  invoiceNo: string;
  type: 'SALES' | 'SERVICE';
  status: InvoiceStatus;
  invoiceDate: string;
  dueDate: string | null;
  isOverdue?: boolean;
  total: string;
  amountPaid: string;
  customer: { id: string; name: string; mobile: string };
  customerBranch?: { id: string; name: string } | null;
  section?: { id: string; name: string; inchargeName?: string | null } | null;
  ticket: { id: string; ticketNo: string } | null;
}

export interface InvoiceDetail extends Omit<InvoiceRow, 'customer' | 'customerBranch'> {
  canEdit: boolean;
  customerBranch: CustomerBranch | null;
  section?: { id: string; name: string; inchargeName?: string | null } | null;
  subtotal: string;
  cgst: string;
  sgst: string;
  igst: string;
  isInterState: boolean;
  placeOfSupply: string | null;
  notes: string | null;
  balance: number;
  customer: Customer;
  roundOff: string;
  items: { id: string; productId?: string | null; description: string; hsnSac: string | null; qty: string; unit: string; unitPrice: string; gstRate: string; taxable: string; taxAmount: string; total: string }[];
  payments: { id: string; amount: string; mode: PaymentMode; reference: string | null; paidAt: string; collectedBy: { name: string } }[];
  createdBy: { name: string };
  company: DocCompany;
}

export type EstimateStatus = 'OPEN' | 'CONVERTED' | 'LOST' | 'CANCELLED';

export interface EstimateRow {
  id: string;
  estimateNo: string;
  status: EstimateStatus;
  estimateDate: string;
  validUntil: string | null;
  total: string;
  nextFollowUpAt: string | null;
  followUpDue: boolean; // open and the follow-up date has come
  lostReason: string | null;
  customer: { id: string; name: string; mobile: string };
  customerBranch: { id: string; name: string } | null;
  section?: { id: string; name: string; inchargeName?: string | null } | null;
  invoice: { id: string; invoiceNo: string } | null;
}

export interface EstimateDetail extends Omit<EstimateRow, 'customer' | 'customerBranch'> {
  placeOfSupply: string | null;
  isInterState: boolean;
  subtotal: string;
  cgst: string;
  sgst: string;
  igst: string;
  roundOff: string;
  notes: string | null;
  canEdit: boolean;
  customer: Customer;
  customerBranch: CustomerBranch | null;
  section?: { id: string; name: string; inchargeName?: string | null } | null;
  items: InvoiceDetail['items'];
  createdBy: { name: string };
  closedAt: string | null;
  followUps: { id: string; note: string; contactedAt: string; nextFollowUpAt: string | null; createdBy: { name: string } }[];
  company: DocCompany;
}

export interface ReportColumn {
  key: string;
  header: string;
  type?: 'text' | 'number' | 'money' | 'date' | 'percent';
}

export interface ReportResult {
  title: string;
  columns: ReportColumn[];
  rows: Record<string, unknown>[];
  totals?: Record<string, unknown>;
  extra?: Record<string, unknown>;
}

export interface ClaimRow {
  id: string;
  claimNo: string;
  status: ClaimStatus;
  periodFrom: string;
  periodTo: string;
  totalAmount: string;
  approvedAmount: string | null;
  staff: { id: string; name: string };
}

export interface ClaimDetail extends ClaimRow {
  totalTa: string;
  totalDa: string;
  totalOther: string;
  remarks: string | null;
  paymentRef: string | null;
  approvedBy: { name: string } | null;
  warnings: string[];
  lines: {
    id: string;
    date: string;
    fromPlace: string;
    toPlace: string;
    km: string;
    vehicle: VehicleType;
    isOutstation: boolean;
    taAmount: string;
    daAmount: string;
    otherAmount: string;
    otherNote: string | null;
    ticket: { id: string; ticketNo: string } | null;
  }[];
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  userName: string;
  userRole: string;
  action: string; // UPDATE, DELETE, CANCEL, ASSIGN ...
  entity: string;
  entityId: string | null;
  label: string | null;
  detail: string | null;
  changes: Record<string, unknown> | null; // UPDATE: { field: { from, to } }, DELETE: the record as it was
  request: unknown;
  method: string;
  path: string;
  ip: string | null;
}

export interface OverduePayments {
  count: number;
  amount: number;
  items: { id: string; invoiceNo: string; dealer: { id: string; name: string; mobile: string | null }; dueDate: string; balance: number; daysOverdue: number }[];
}

export interface AnalyticsRow {
  id: string;
  name: string;
  total: number;
  count: number;
  months: Record<string, number>;
  lastInvoiceAt?: string | null; // customers only
}

export interface AnalyticsBlock {
  rows: AnalyticsRow[];
  monthTotals: Record<string, number>;
  grandTotal: number;
}

export interface Analytics {
  months: string[]; // "2026-10"
  customers?: AnalyticsBlock; // monthly sales to each customer (only if the role may see it)
  dealers?: AnalyticsBlock; // monthly purchases from each dealer (only if the role may see it)
}

export interface EstimateOverview {
  months: string[];
  funnel: {
    made: { count: number; amount: number };
    open: { count: number; amount: number };
    converted: { count: number; amount: number };
    lost: { count: number; amount: number };
    conversionRate: number; // converted / made, by count
    valueRate: number; // the same by value
    winRate: number; // converted / (converted + lost)
    avgDaysToConvert: number | null;
  };
  monthly: { month: string; made: number; converted: number; lost: number; madeValue: number; convertedValue: number }[];
  byCustomer: { id: string; name: string; made: number; converted: number; lost: number; open: number; madeValue: number; convertedValue: number; rate: number }[];
  converted: {
    id: string; estimateNo: string; customer: { id: string; name: string }; estimateDate: string; convertedAt: string | null;
    total: number; daysToConvert: number | null;
    invoice: { id: string; invoiceNo: string; total: number; status: InvoiceStatus } | null;
  }[];
  lostReasons: { reason: string; count: number }[];
  followUps: {
    dueCount: number; overdueCount: number; upcomingCount: number;
    items: {
      id: string; estimateNo: string; customer: { id: string; name: string; mobile: string }; createdBy: string; estimateDate: string;
      total: number; nextFollowUpAt: string; daysOverdue: number; followUpCount: number; lastNote: string | null; lastContactAt: string | null;
    }[];
  };
}

export interface ProfitOverview {
  months: string[];
  rows: {
    month: string;
    jobs: number;
    income: number; // bill amount of requests closed in the month
    cost: number; // cost of the service entered at closing
    profit: number;
    margin: number | null; // % of income, none when there was no income
  }[];
  totals: {
    jobs: number;
    income: number;
    cost: number;
    profit: number;
    margin: number | null;
  };
  bestMonth: { month: string; profit: number } | null;
}

export interface EngineerPerformance {
  since: string;
  months: number;
  rows: {
    id: string; name: string; active: boolean;
    assigned: number; attended: number; closed: number; pending: number; overdue: number;
    avgHoursToClose: number | null; slaMetPct: number | null; rating: number | null; rated: number;
  }[];
  totals: { assigned: number; attended: number; closed: number; pending: number; overdue: number };
}

export interface AppAlert {
  id: string;
  severity: 'error' | 'warning' | 'info';
  title: string;
  detail?: string;
  count: number;
  link: string;
}

// ---------- service centres ----------

export type WarrantyStatus = 'IN_WARRANTY' | 'OUT_OF_WARRANTY';
export type RepairStatus = 'SENT' | 'IN_REPAIR' | 'REPAIRED' | 'REPLACED' | 'REJECTED' | 'RECEIVED_BACK';

export interface ServiceCentre {
  id: string;
  name: string;
  contactPerson: string | null;
  mobile: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  authorisedFor: string | null;
  isActive: boolean;
  atCentre?: number; // parts there now
  canDelete?: boolean;
}

export interface ExternalRepairRow {
  id: string;
  ticketId: string;
  component: string;
  serialNo: string | null;
  warrantyStatus: WarrantyStatus;
  warrantyNote: string | null;
  sentAt: string;
  expectedBackAt: string | null;
  centreRefNo: string | null;
  status: RepairStatus;
  receivedBackAt: string | null;
  replacementSerialNo: string | null;
  centreCost: string | null;
  chargeToCustomer: boolean;
  notes: string | null;
  serviceCentre: { id: string; name: string; mobile?: string | null };
  ticket?: { id: string; ticketNo: string; customer: { id: string; name: string } };
  daysAway?: number;
  overdue?: boolean;
}

// ---------- handover ----------

export type HandoverStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface HandoverRow {
  id: string;
  reason: string;
  status: HandoverStatus;
  createdAt: string;
  decidedAt: string | null;
  decisionNote: string | null;
  requestedBy: { id: string; name: string };
  suggestedTo: { id: string; name: string } | null;
  newEngineer: { id: string; name: string } | null;
  decidedBy: { id: string; name: string } | null;
  ticket?: { id: string; ticketNo: string; problem: string; status: TicketStatus; customer: { name: string } };
}

// ---------- money collected and reimbursed ----------

export type MoneyStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CLOSED';
export type MoneyType = 'GST' | 'JOB';

export interface MoneyRow {
  id: string;
  voucherNo: string;
  description: string;
  amount: string;
  paymentMode: PaymentMode;
  amountType: MoneyType;
  status: MoneyStatus;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
  staff: { id: string; name: string };
  decidedBy: { name: string } | null;
  ticket: { id: string; ticketNo: string } | null;
  customer?: { id: string; name: string } | null;
  invoiceNo?: string; // collections
  collectedAt?: string; // collections
  particular?: string; // reimbursements
  narration?: string | null; // reimbursements
  spentAt?: string; // reimbursements
}

export type MoneySummary = Record<MoneyStatus, { count: number; amount: number }>;

export interface MoneyBucket {
  PENDING: { count: number; amount: number };
  APPROVED: { count: number; amount: number };
  REJECTED: { count: number; amount: number };
  CLOSED: { count: number; amount: number };
  total: { count: number; amount: number }; // everything except rejected
  gst: number;
  job: number;
}

export interface EngineerMoney {
  since: string;
  months: number;
  rows: { id: string; name: string; active: boolean; collected: MoneyBucket; reimbursed: MoneyBucket }[];
  totals: { collected: MoneyBucket; reimbursed: MoneyBucket };
}

// ---------- marketing visits ----------

export interface VisitRow {
  id: string;
  purpose: string;
  place: string | null;
  prospectName: string | null;
  contactPerson: string | null;
  contactMobile: string | null;
  startedAt: string;
  startLat: number | null;
  startLng: number | null;
  endedAt: string | null;
  endLat: number | null;
  endLng: number | null;
  outcome: string | null;
  nextAction: string | null;
  minutes: number;
  staff: { id: string; name: string; role: Role };
  customer: { id: string; name: string; mobile: string } | null;
}
