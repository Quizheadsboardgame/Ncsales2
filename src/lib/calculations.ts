import {
  CurrencySymbol,
  SCHEMA_LIMITS,
  StallSettings,
  VendorFinancials,
  VendorLedgerEntry,
  WeeklySummary,
} from '../types/ledger';

/**
 * Returns the Sunday-to-Saturday week year and week number (1..53) for a given Date.
 * Each Sun–Sat week belongs to the year containing its middle day (Wednesday / Jan 4 rule).
 */
export function getIsoWeek(date: Date = new Date()): { year: number; week: number } {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const sunday = new Date(d);
  sunday.setUTCDate(d.getUTCDate() - d.getUTCDay());

  const wednesday = new Date(sunday);
  wednesday.setUTCDate(sunday.getUTCDate() + 3);
  const weekYear = wednesday.getUTCFullYear();

  const jan4 = new Date(Date.UTC(weekYear, 0, 4));
  const week1Sunday = new Date(jan4);
  week1Sunday.setUTCDate(jan4.getUTCDate() - jan4.getUTCDay());

  const week = Math.round((sunday.getTime() - week1Sunday.getTime()) / (7 * 86_400_000)) + 1;
  return { year: weekYear, week };
}

/**
 * Returns how many Sunday-to-Saturday weeks exist in a given year (52 or 53).
 */
export function getIsoWeeksInYear(year: number): number {
  const dec28 = new Date(Date.UTC(year, 11, 28));
  return getIsoWeek(dec28).week;
}

/**
 * Returns the Sunday (startDate) and Saturday (endDate) UTC dates for a year/week.
 */
export function getIsoWeekDateRange(
  year: number,
  weekNumber: number
): { startDate: Date; endDate: Date } {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const week1Sunday = new Date(jan4);
  week1Sunday.setUTCDate(jan4.getUTCDate() - jan4.getUTCDay());

  const startDate = new Date(week1Sunday);
  startDate.setUTCDate(week1Sunday.getUTCDate() + (weekNumber - 1) * 7);

  const endDate = new Date(startDate);
  endDate.setUTCDate(startDate.getUTCDate() + 6);

  return { startDate, endDate };
}

export function getAdjacentWeek(
  year: number,
  weekNumber: number,
  delta: -1 | 1
): { year: number; week: number } {
  if (delta === -1) {
    if (weekNumber > 1) return { year, week: weekNumber - 1 };
    const prevYear = year - 1;
    return { year: prevYear, week: getIsoWeeksInYear(prevYear) };
  }
  const weeksInYear = getIsoWeeksInYear(year);
  if (weekNumber < weeksInYear) return { year, week: weekNumber + 1 };
  return { year: year + 1, week: 1 };
}

export function makeWeekId(year: number, weekNumber: number): string {
  return `${year}-W${weekNumber}`;
}

export function formatShortDate(date: Date): string {
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatShortDateWithWeekday(date: Date): string {
  return date.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatWeekRange(startDate: Date, endDate: Date): string {
  return `${formatShortDateWithWeekday(startDate)} – ${formatShortDateWithWeekday(endDate)}`;
}

export function formatCurrency(amount: number, currency: CurrencySymbol = '£'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const negative = safe < 0;
  const formatted = Math.abs(safe).toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return negative ? `-${currency}${formatted}` : `${currency}${formatted}`;
}

export function roundMoney(value: number): number {
  return Number((Number.isFinite(value) ? value : 0).toFixed(2));
}

export function calculateVendorFinancials(
  vendor: Pick<
    VendorLedgerEntry,
    'grossSales' | 'commissionRate' | 'tradeTakenIn' | 'cashWithdrawal' | 'otherDeductions'
  >,
  settings: Pick<StallSettings, 'vatRate' | 'vatTreatment'>
): VendorFinancials {
  const grossSales = Math.max(0, Number(vendor.grossSales) || 0);
  const commissionRate = Math.min(100, Math.max(0, Number(vendor.commissionRate) || 0));
  const tradeTakenIn = Math.max(0, Number(vendor.tradeTakenIn) || 0);
  const cashWithdrawal = Math.max(0, Number(vendor.cashWithdrawal) || 0);
  const otherDeductions = Math.max(0, Number(vendor.otherDeductions) || 0);

  const commissionAmount = roundMoney((grossSales * commissionRate) / 100);
  const netSalesAfterCommission = roundMoney(grossSales - commissionAmount);
  const finalBalance = roundMoney(
    netSalesAfterCommission - tradeTakenIn - cashWithdrawal - otherDeductions
  );

  const vatRate = Math.min(100, Math.max(0, Number(settings.vatRate) || 0));
  const vatAmount =
    settings.vatTreatment === 'inclusive'
      ? roundMoney((commissionAmount * vatRate) / (100 + vatRate))
      : roundMoney((commissionAmount * vatRate) / 100);

  const netCashIncome = roundMoney(commissionAmount - vatAmount);

  return {
    grossSales,
    commissionRate,
    commissionAmount,
    tradeTakenIn,
    cashWithdrawal,
    otherDeductions,
    netSalesAfterCommission,
    finalBalance,
    vatAmount,
    netCashIncome,
    stockIncome: tradeTakenIn,
  };
}

export function calculateWeeklySummary(
  vendors: VendorLedgerEntry[],
  settings: Pick<StallSettings, 'vatRate' | 'vatTreatment'>
): WeeklySummary {
  let totalGrossSales = 0;
  let totalTradeTakenIn = 0;
  let totalCashWithdrawals = 0;
  let totalOtherDeductions = 0;
  let totalCommissionMade = 0;
  let totalVendorPayouts = 0;
  let totalVatToSave = 0;
  let paidCount = 0;
  let partialCount = 0;
  let pendingCount = 0;

  for (const v of vendors) {
    const f = calculateVendorFinancials(v, settings);
    totalGrossSales += f.grossSales;
    totalTradeTakenIn += f.tradeTakenIn;
    totalCashWithdrawals += f.cashWithdrawal;
    totalOtherDeductions += f.otherDeductions;
    totalCommissionMade += f.commissionAmount;
    totalVendorPayouts += f.finalBalance;
    totalVatToSave += f.vatAmount;

    if (v.paymentStatus === 'paid') paidCount++;
    else if (v.paymentStatus === 'partial') partialCount++;
    else pendingCount++;
  }

  totalGrossSales = roundMoney(totalGrossSales);
  totalTradeTakenIn = roundMoney(totalTradeTakenIn);
  totalCashWithdrawals = roundMoney(totalCashWithdrawals);
  totalOtherDeductions = roundMoney(totalOtherDeductions);
  totalCommissionMade = roundMoney(totalCommissionMade);
  totalVendorPayouts = roundMoney(totalVendorPayouts);
  totalVatToSave = roundMoney(totalVatToSave);

  const netCashProfit = roundMoney(totalCommissionMade - totalVatToSave);

  return {
    totalGrossSales,
    totalTradeTakenIn,
    totalCashWithdrawals,
    totalOtherDeductions,
    totalCommissionMade,
    totalVendorPayouts,
    totalVatToSave,
    netCashProfit,
    totalStockIncome: totalTradeTakenIn,
    vendorCount: vendors.length,
    paidCount,
    partialCount,
    pendingCount,
  };
}

// --- Defensive Payload Sanitizers (Synchronized with firebase-blueprint.json) ---

export function sanitizeText(value: string | undefined | null, maxLength: number): string {
  return String(value ?? '').trim().slice(0, maxLength);
}

export function sanitizeMoney(value: number | string | undefined | null): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return roundMoney(Math.min(SCHEMA_LIMITS.MONEY_MAX, num));
}

export function sanitizePercent(value: number | string | undefined | null): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return roundMoney(Math.min(SCHEMA_LIMITS.PERCENT_MAX, num));
}

export function sanitizePin(value: string | undefined | null): string {
  const digits = String(value ?? '').replace(/\D/g, '').slice(0, SCHEMA_LIMITS.PIN_MAX);
  return digits.length >= 4 ? digits : '';
}

export function sanitizeOwnerPin(value: string | undefined | null): string {
  const digits = String(value ?? '').replace(/\D/g, '').slice(0, SCHEMA_LIMITS.PIN_MAX);
  return digits.length >= 4 ? digits : '0907';
}

export function makeSafeDocId(prefix: string, label: string): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'item';
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${slug}-${Date.now().toString(36)}-${rand}`.slice(0, SCHEMA_LIMITS.ID_MAX);
}
