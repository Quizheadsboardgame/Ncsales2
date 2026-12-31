export type CurrencySymbol = '£' | '$' | '€';
export type VatTreatment = 'exclusive' | 'inclusive';
export type PaymentStatus = 'pending' | 'partial' | 'paid';

export interface StallSettings {
  stallId: string;
  accessKey: string;
  stallName: string;
  ownerName: string;
  contactEmail: string;
  phone: string;
  payoutDetails: string;
  currency: CurrencySymbol;
  defaultCommissionRate: number;
  vatRate: number;
  vatTreatment: VatTreatment;
  rosterSeeded: boolean;
}

export interface VendorRosterItem {
  id: string;
  stallId: string;
  accessKey: string;
  vendorName: string;
  boothOrSpace: string;
  contactInfo: string;
  defaultCommissionRate: number;
  pin: string;
  sortOrder: number;
}

export interface WeekLedgerMeta {
  id: string;
  stallId: string;
  accessKey: string;
  year: number;
  weekNumber: number;
  notes: string;
  vatSavedConfirmed: boolean;
}

export interface VendorLedgerEntry {
  id: string;
  stallId: string;
  accessKey: string;
  weekId: string;
  vendorName: string;
  boothOrSpace: string;
  contactInfo: string;
  grossSales: number;
  commissionRate: number;
  tradeTakenIn: number;
  tradeNotes: string;
  cashWithdrawal: number;
  cashWithdrawalNotes: string;
  otherDeductions: number;
  deductionNotes: string;
  paymentStatus: PaymentStatus;
  paymentDate: string;
  paymentReference: string;
  notes: string;
  pin: string;
  sortOrder: number;
}

export interface VendorFinancials {
  grossSales: number;
  commissionRate: number;
  commissionAmount: number;
  tradeTakenIn: number;
  cashWithdrawal: number;
  otherDeductions: number;
  netSalesAfterCommission: number;
  finalBalance: number;
  vatAmount: number;
  netCashIncome: number;
  stockIncome: number;
}

export interface WeeklySummary {
  totalGrossSales: number;
  totalTradeTakenIn: number;
  totalCashWithdrawals: number;
  totalOtherDeductions: number;
  totalCommissionMade: number;
  totalVendorPayouts: number;
  totalVatToSave: number;
  netCashProfit: number;
  totalStockIncome: number;
  vendorCount: number;
  paidCount: number;
  partialCount: number;
  pendingCount: number;
}

export type PortalSession =
  | { mode: 'locked' }
  | { mode: 'owner'; stallId: string; accessKey: string }
  | { mode: 'vendor'; stallId: string; vendorName: string };

/**
 * Verbatim validation bounds synchronized with firebase-blueprint.json & firestore.rules
 */
export const SCHEMA_LIMITS = {
  ID_MAX: 128,
  STALL_NAME_MAX: 120,
  OWNER_NAME_MAX: 100,
  EMAIL_MAX: 160,
  PHONE_MAX: 40,
  PAYOUT_DETAILS_MAX: 200,
  VENDOR_NAME_MAX: 120,
  BOOTH_MAX: 80,
  CONTACT_MAX: 160,
  TRADE_NOTES_MAX: 500,
  CASH_NOTES_MAX: 500,
  DEDUCTION_NOTES_MAX: 500,
  PAYMENT_DATE_MAX: 32,
  PAYMENT_REF_MAX: 120,
  NOTES_MAX: 1000,
  PIN_MAX: 8,
  MONEY_MAX: 10_000_000,
  PERCENT_MAX: 100,
  PIN_REGEX: /^$|^[0-9]{4,8}$/,
  ID_REGEX: /^[a-zA-Z0-9_\-]+$/,
} as const;

export const DEFAULT_ROSTER_SEED: Array<{
  vendorName: string;
  pin: string;
  boothOrSpace: string;
}> = [
  { vendorName: 'Pete', pin: '1001', boothOrSpace: 'Showcase A' },
  { vendorName: 'Kieron', pin: '1002', boothOrSpace: 'Showcase B' },
  { vendorName: 'Roy', pin: '1003', boothOrSpace: 'Showcase C' },
  { vendorName: 'Charlie', pin: '1004', boothOrSpace: 'Binder Wall' },
  { vendorName: 'Connor', pin: '1005', boothOrSpace: 'Graded Case' },
  { vendorName: 'Newton Collectables', pin: '1006', boothOrSpace: 'Main Counter' },
  { vendorName: 'Ollie', pin: '1007', boothOrSpace: 'Showcase D' },
  { vendorName: 'Issac', pin: '1008', boothOrSpace: 'Showcase E' },
];

export const DEFAULT_SETTINGS_TEMPLATE: Omit<StallSettings, 'stallId' | 'accessKey'> = {
  stallName: 'Newtons Collectables Pokémon Stall',
  ownerName: 'Stall Manager',
  contactEmail: 'stall@newtonscollectables.com',
  phone: '',
  payoutDetails: 'Bank Transfer / Cash at Stall Close',
  currency: '£',
  defaultCommissionRate: 10,
  vatRate: 20,
  vatTreatment: 'exclusive',
  rosterSeeded: false,
};
