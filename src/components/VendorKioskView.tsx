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
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-3xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <span className="text-sm font-bold truncate block">{settings.stallName}</span>
          </div>
          <button
            type="button"
            onClick={onLock}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Lock Screen</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-amber-700">Private Vendor Statement</p>
            <h1 className="text-2xl font-bold text-slate-900 mt-0.5">{vendorName}</h1>
          </div>

          <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5 self-start">
            <button
              type="button"
              onClick={() => onSelectWeek(prev.year, prev.week)}
              className="p-2 text-slate-600 hover:text-slate-900 cursor-pointer"
              aria-label="Previous week"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
              Week {weekNumber}, {year}
            </span>
            <button
              type="button"
              onClick={() => onSelectWeek(next.year, next.week)}
              className="p-2 text-slate-600 hover:text-slate-900 cursor-pointer"
              aria-label="Next week"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <p className="text-xs text-slate-500 tabular-nums">
          Statement Period: {formatWeekRange(startDate, endDate)}
        </p>

        {vendorRecord && f ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <p className="text-xs text-slate-500">Final Net Payout</p>
                <p className="text-3xl font-extrabold font-mono tabular-nums text-emerald-700 mt-1">
                  {formatCurrency(f.finalBalance, cur)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => exportVendorStatementPdf(vendorRecord, year, weekNumber, settings)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-500 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileDown className="w-4 h-4" />
                <span>Download PDF</span>
              </button>
            </div>

            <div className="divide-y divide-slate-100 text-sm">
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">Gross Sales</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {formatCurrency(f.grossSales, cur)}
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">Stall Commission ({f.commissionRate}%)</span>
                <span className="font-mono tabular-nums text-amber-700">
                  -{formatCurrency(f.commissionAmount, cur)}
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">Trade-Ins Taken In</span>
                <span className="font-mono tabular-nums text-purple-700">
                  -{formatCurrency(f.tradeTakenIn, cur)}
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">Cash Withdrawals</span>
                <span className="font-mono tabular-nums text-rose-700">
                  -{formatCurrency(f.cashWithdrawal, cur)}
                </span>
              </div>
              {f.otherDeductions > 0 && (
                <div className="py-2.5 flex justify-between">
                  <span className="text-slate-600">Other Deductions</span>
                  <span className="font-mono tabular-nums text-slate-700">
                    -{formatCurrency(f.otherDeductions, cur)}
                  </span>
                </div>
              )}
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">Payout Status</span>
                <span className="font-semibold capitalize text-slate-900">
                  {vendorRecord.paymentStatus}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-sm font-semibold text-slate-900">
              No sales recorded for {vendorName} in Week {weekNumber}.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Use the week arrows above to browse previous statements.
            </p>
          </div>
        )}
      </main>
    </div>
  );
};
