import React from 'react';
import { FileDown, X } from 'lucide-react';
import { StallSettings, VendorLedgerEntry } from '../types/ledger';
import {
  calculateVendorFinancials,
  formatCurrency,
  formatShortDate,
  getIsoWeekDateRange,
} from '../lib/calculations';
import { exportVendorStatementPdf } from '../lib/pdfExport';

interface VendorStatementModalProps {
  isOpen: boolean;
  onClose: () => void;
  vendor: VendorLedgerEntry | null;
  year: number;
  weekNumber: number;
  settings: StallSettings;
}

export const VendorStatementModal: React.FC<VendorStatementModalProps> = ({
  isOpen,
  onClose,
  vendor,
  year,
  weekNumber,
  settings,
}) => {
  if (!isOpen || !vendor) return null;

  const f = calculateVendorFinancials(vendor, settings);
  const { startDate, endDate } = getIsoWeekDateRange(year, weekNumber);
  const cur = settings.currency;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full my-8 overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold truncate">Vendor Payout Statement</h2>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              Week {weekNumber}, {year} · {formatShortDate(startDate)} – {formatShortDate(endDate)}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => exportVendorStatementPdf(vendor, year, weekNumber, settings)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              aria-label="Close statement"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-6 space-y-6">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <p className="text-xs text-slate-500">{settings.stallName}</p>
              <h3 className="text-xl font-bold text-slate-900 mt-0.5">{vendor.vendorName}</h3>
              <p className="text-xs text-slate-500 mt-1">
                {[vendor.boothOrSpace || 'Standard pitch', vendor.contactInfo]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Status</p>
              <p
                className={`text-sm font-bold capitalize mt-0.5 ${
                  vendor.paymentStatus === 'paid'
                    ? 'text-emerald-700'
                    : vendor.paymentStatus === 'partial'
                    ? 'text-amber-700'
                    : 'text-slate-700'
                }`}
              >
                {vendor.paymentStatus}
              </p>
              {vendor.paymentReference && (
                <p className="text-xs text-slate-500 mt-1 font-mono">{vendor.paymentReference}</p>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-100 text-sm">
            <div className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-slate-900">Gross Sales</p>
                <p className="text-xs text-slate-500">Total stall card & collectibles sales</p>
              </div>
              <span className="font-mono tabular-nums font-bold text-slate-900">
                {formatCurrency(f.grossSales, cur)}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="font-medium text-slate-800">
                  Less: Stall Commission ({f.commissionRate}%)
                </p>
                <p className="text-xs text-slate-500">Stall pitch, showcase & till service fee</p>
              </div>
              <span className="font-mono tabular-nums font-semibold text-amber-700">
                -{formatCurrency(f.commissionAmount, cur)}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-4 bg-slate-50/70 -mx-2 px-2 rounded-md">
              <span className="font-semibold text-slate-700">Net Sales After Commission</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {formatCurrency(f.netSalesAfterCommission, cur)}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="font-medium text-slate-800">Less: Trade-Ins Taken In</p>
                <p className="text-xs text-slate-500">
                  {vendor.tradeNotes || 'Cards traded in deducted from vendor payout'}
                </p>
              </div>
              <span className="font-mono tabular-nums font-semibold text-purple-700">
                {f.tradeTakenIn > 0 ? `-${formatCurrency(f.tradeTakenIn, cur)}` : `${cur}0.00`}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="font-medium text-slate-800">Less: Cash Withdrawals</p>
                <p className="text-xs text-slate-500">
                  {vendor.cashWithdrawalNotes || 'Cash drawn from stall till'}
                </p>
              </div>
              <span className="font-mono tabular-nums font-semibold text-rose-700">
                {f.cashWithdrawal > 0
                  ? `-${formatCurrency(f.cashWithdrawal, cur)}`
                  : `${cur}0.00`}
              </span>
            </div>

            {f.otherDeductions > 0 && (
              <div className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-slate-800">Less: Other Deductions</p>
                  <p className="text-xs text-slate-500">
                    {vendor.deductionNotes || 'Additional stall deductions'}
                  </p>
                </div>
                <span className="font-mono tabular-nums font-semibold text-slate-700">
                  -{formatCurrency(f.otherDeductions, cur)}
                </span>
              </div>
            )}
          </div>

          <div className="bg-slate-900 text-white rounded-xl p-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs text-slate-400 font-semibold">Final Net Payout Balance</p>
              <p className="text-xs text-slate-400 mt-0.5">
                {settings.payoutDetails || 'Bank Transfer / Cash at Stall Close'}
              </p>
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-amber-400">
              {formatCurrency(f.finalBalance, cur)}
            </div>
          </div>

          {(vendor.notes || vendor.paymentDate) && (
            <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1">
              {vendor.paymentDate && (
                <p>
                  <span className="font-semibold text-slate-800">Payment Date:</span>{' '}
                  {vendor.paymentDate}
                </p>
              )}
              {vendor.notes && (
                <p>
                  <span className="font-semibold text-slate-800">Notes:</span> {vendor.notes}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
