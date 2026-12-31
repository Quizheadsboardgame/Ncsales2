import React from 'react';
import { FileDown, X } from 'lucide-react';
import { StallSettings, VendorLedgerEntry } from '../types/ledger';
import {
  calculateVendorFinancials,
  formatCurrency,
  formatWeekRange,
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto">
      <div className="bg-[#11151E] border border-white/[0.10] rounded-2xl max-w-xl w-full my-8 overflow-hidden flex flex-col max-h-[90vh] shadow-[0_32px_90px_rgba(0,0,0,0.75)]">
        <div className="px-6 py-4 bg-[#151A26] border-b border-white/[0.08] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-extrabold text-white truncate tracking-tight">
              Vendor Payout Statement
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              Week {weekNumber}, {year} · {formatWeekRange(startDate, endDate)}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => exportVendorStatementPdf(vendor, year, weekNumber, settings)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-zinc-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-white/[0.08] rounded-lg cursor-pointer transition-colors"
              aria-label="Close statement"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-6 space-y-6">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/[0.08]">
            <div>
              <p className="text-xs text-slate-400">{settings.stallName}</p>
              <h3 className="font-display text-2xl font-extrabold text-white mt-0.5 tracking-tight">
                {vendor.vendorName}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                {[vendor.boothOrSpace || 'Standard pitch', vendor.contactInfo]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-400">Status</p>
              <p
                className={`text-sm font-extrabold capitalize mt-0.5 ${
                  vendor.paymentStatus === 'paid'
                    ? 'text-emerald-400'
                    : vendor.paymentStatus === 'partial'
                    ? 'text-amber-300'
                    : 'text-slate-300'
                }`}
              >
                {vendor.paymentStatus}
              </p>
              {vendor.paymentReference && (
                <p className="text-xs text-slate-400 mt-1 font-mono">{vendor.paymentReference}</p>
              )}
            </div>
          </div>

          <div className="divide-y divide-white/[0.07] text-sm">
            <div className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-white">Gross Sales</p>
                <p className="text-xs text-slate-400">Total stall card & collectibles sales</p>
              </div>
              <span className="font-mono tabular-nums font-bold text-white">
                {formatCurrency(f.grossSales, cur)}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="font-medium text-slate-200">
                  Less: Stall Commission ({f.commissionRate}%)
                </p>
                <p className="text-xs text-slate-400">Stall pitch, showcase & till service fee</p>
              </div>
              <span className="font-mono tabular-nums font-semibold text-amber-300">
                -{formatCurrency(f.commissionAmount, cur)}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-4 bg-white/[0.03] -mx-2 px-2 rounded-lg">
              <span className="font-semibold text-slate-200">Net Sales After Commission</span>
              <span className="font-mono tabular-nums font-bold text-white">
                {formatCurrency(f.netSalesAfterCommission, cur)}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="font-medium text-slate-200">Less: Trade-Ins Taken In</p>
                <p className="text-xs text-slate-400">
                  {vendor.tradeNotes || 'Cards traded in deducted from vendor payout'}
                </p>
              </div>
              <span className="font-mono tabular-nums font-semibold text-violet-300">
                {f.tradeTakenIn > 0 ? `-${formatCurrency(f.tradeTakenIn, cur)}` : `${cur}0.00`}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="font-medium text-slate-200">Less: Cash Withdrawals</p>
                <p className="text-xs text-slate-400">
                  {vendor.cashWithdrawalNotes || 'Cash drawn from stall till'}
                </p>
              </div>
              <span className="font-mono tabular-nums font-semibold text-rose-400">
                {f.cashWithdrawal > 0
                  ? `-${formatCurrency(f.cashWithdrawal, cur)}`
                  : `${cur}0.00`}
              </span>
            </div>

            {f.otherDeductions > 0 && (
              <div className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-slate-200">Less: Other Deductions</p>
                  <p className="text-xs text-slate-400">
                    {vendor.deductionNotes || 'Additional stall deductions'}
                  </p>
                </div>
                <span className="font-mono tabular-nums font-semibold text-slate-300">
                  -{formatCurrency(f.otherDeductions, cur)}
                </span>
              </div>
            )}
          </div>

          <div className="bg-gradient-to-br from-[#192030] to-[#0D111B] border border-amber-400/35 rounded-2xl p-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs text-amber-300 font-bold">Final Net Payout Balance</p>
              <p className="text-xs text-slate-400 mt-0.5">
                {settings.payoutDetails || 'Bank Transfer / Cash at Stall Close'}
              </p>
            </div>
            <div className="text-3xl font-extrabold font-mono tabular-nums text-emerald-400">
              {formatCurrency(f.finalBalance, cur)}
            </div>
          </div>

          {(vendor.notes || vendor.paymentDate) && (
            <div className="text-xs text-slate-300 bg-[#090B10] border border-white/[0.08] rounded-xl p-4 space-y-1">
              {vendor.paymentDate && (
                <p>
                  <span className="font-semibold text-white">Payment Date:</span>{' '}
                  {vendor.paymentDate}
                </p>
              )}
              {vendor.notes && (
                <p>
                  <span className="font-semibold text-white">Notes:</span> {vendor.notes}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
