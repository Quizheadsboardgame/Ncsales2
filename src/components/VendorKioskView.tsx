import React from 'react';
import { ChevronLeft, ChevronRight, FileDown, Lock } from 'lucide-react';
import { StallSettings, VendorLedgerEntry } from '../types/ledger';
import {
  calculateVendorFinancials,
  formatCurrency,
  formatWeekRange,
  getAdjacentWeek,
  getIsoWeekDateRange,
} from '../lib/calculations';
import { exportVendorStatementPdf } from '../lib/pdfExport';

interface VendorKioskViewProps {
  vendorName: string;
  settings: StallSettings;
  vendors: VendorLedgerEntry[];
  year: number;
  weekNumber: number;
  onSelectWeek: (year: number, weekNumber: number) => void;
  onLock: () => void;
}

export const VendorKioskView: React.FC<VendorKioskViewProps> = ({
  vendorName,
  settings,
  vendors,
  year,
  weekNumber,
  onSelectWeek,
  onLock,
}) => {
  const vendorRecord = vendors.find(
    (v) => v.vendorName.toLowerCase() === vendorName.toLowerCase()
  );
  const { startDate, endDate } = getIsoWeekDateRange(year, weekNumber);
  const prev = getAdjacentWeek(year, weekNumber, -1);
  const next = getAdjacentWeek(year, weekNumber, 1);
  const cur = settings.currency;
  const f = vendorRecord ? calculateVendorFinancials(vendorRecord, settings) : null;

  return (
    <div className="min-h-screen bg-[#090B10] bg-[radial-gradient(ellipse_75%_40%_at_50%_0%,rgba(251,191,36,0.08),transparent_65%)] text-slate-100 flex flex-col">
      <header className="bg-[#090B10]/85 backdrop-blur-xl border-b border-white/[0.08]">
        <div className="max-w-3xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="inline-flex items-center gap-2.5 min-w-0">
            <img
              src="/pwa-192x192.png?v=2"
              alt="Newtons Collectables logo"
              className="w-8 h-8 rounded-lg object-cover border border-white/15 shrink-0"
            />
            <span className="font-display text-base font-extrabold tracking-tight text-white truncate">
              {settings.stallName}
            </span>
          </div>
          <button
            type="button"
            onClick={onLock}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-[#171C28] hover:bg-[#22293A] border border-white/[0.09] rounded-xl cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Lock Screen</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-amber-400">Private Vendor Statement</p>
            <h1 className="font-display text-3xl font-extrabold text-white mt-0.5 tracking-tight">
              {vendorName}
            </h1>
          </div>

          <div className="inline-flex items-center bg-[#11151E] border border-white/[0.10] rounded-xl p-1 self-start">
            <button
              type="button"
              onClick={() => onSelectWeek(prev.year, prev.week)}
              className="p-2 text-slate-400 hover:text-white hover:bg-[#19202F] rounded-lg cursor-pointer transition-colors"
              aria-label="Previous week"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3.5 font-display text-sm font-bold text-white tabular-nums whitespace-nowrap">
              Week {weekNumber}, {year}
            </span>
            <button
              type="button"
              onClick={() => onSelectWeek(next.year, next.week)}
              className="p-2 text-slate-400 hover:text-white hover:bg-[#19202F] rounded-lg cursor-pointer transition-colors"
              aria-label="Next week"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <p className="text-xs text-slate-400 tabular-nums">
          Statement Period: <span className="text-slate-200 font-semibold">{formatWeekRange(startDate, endDate)}</span>
        </p>

        {vendorRecord && f ? (
          <div className="bg-[#11151E] border border-white/[0.09] rounded-2xl p-6 space-y-5 shadow-[0_18px_50px_rgba(0,0,0,0.45)]">
            <div className="flex items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
              <div>
                <p className="text-xs font-semibold text-slate-400">Final Net Payout</p>
                <p className="text-4xl font-extrabold font-mono tabular-nums text-emerald-400 mt-1.5 tracking-tight">
                  {formatCurrency(f.finalBalance, cur)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => exportVendorStatementPdf(vendorRecord, year, weekNumber, settings)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-zinc-950 bg-amber-400 hover:bg-amber-300 rounded-xl cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <FileDown className="w-4 h-4" />
                <span>Download PDF</span>
              </button>
            </div>

            <div className="divide-y divide-white/[0.07] text-sm">
              <div className="py-3 flex justify-between">
                <span className="text-slate-400">Gross Sales</span>
                <span className="font-mono tabular-nums font-bold text-white">
                  {formatCurrency(f.grossSales, cur)}
                </span>
              </div>
              <div className="py-3 flex justify-between">
                <span className="text-slate-400">Stall Commission ({f.commissionRate}%)</span>
                <span className="font-mono tabular-nums font-semibold text-amber-300">
                  -{formatCurrency(f.commissionAmount, cur)}
                </span>
              </div>
              <div className="py-3 flex justify-between">
                <span className="text-slate-400">Trade-Ins Taken In</span>
                <span className="font-mono tabular-nums font-semibold text-violet-300">
                  -{formatCurrency(f.tradeTakenIn, cur)}
                </span>
              </div>
              <div className="py-3 flex justify-between">
                <span className="text-slate-400">Cash Withdrawals</span>
                <span className="font-mono tabular-nums font-semibold text-rose-400">
                  -{formatCurrency(f.cashWithdrawal, cur)}
                </span>
              </div>
              {f.otherDeductions > 0 && (
                <div className="py-3 flex justify-between">
                  <span className="text-slate-400">Other Deductions</span>
                  <span className="font-mono tabular-nums text-slate-300">
                    -{formatCurrency(f.otherDeductions, cur)}
                  </span>
                </div>
              )}
              <div className="py-3 flex justify-between">
                <span className="text-slate-400">Payout Status</span>
                <span
                  className={`font-bold capitalize ${
                    vendorRecord.paymentStatus === 'paid'
                      ? 'text-emerald-400'
                      : vendorRecord.paymentStatus === 'partial'
                      ? 'text-amber-300'
                      : 'text-slate-200'
                  }`}
                >
                  {vendorRecord.paymentStatus}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-[#11151E] border border-white/[0.08] rounded-2xl p-10 text-center">
            <p className="font-display text-base font-bold text-white">
              No sales recorded for {vendorName} in Week {weekNumber}.
            </p>
            <p className="text-xs text-slate-400 mt-1.5">
              Use the week arrows above to browse previous statements.
            </p>
          </div>
        )}
      </main>
    </div>
  );
};
