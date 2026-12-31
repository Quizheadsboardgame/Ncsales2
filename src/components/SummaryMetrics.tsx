import React from 'react';
import { CheckCircle2, CircleDashed, ArrowUpRight } from 'lucide-react';
import { StallSettings, WeeklySummary } from '../types/ledger';
import { formatCurrency } from '../lib/calculations';

interface SummaryMetricsProps {
  summary: WeeklySummary;
  settings: StallSettings;
  vatSavedConfirmed: boolean;
  onToggleVatSaved: () => void;
  onOpenVatReport: () => void;
}

export const SummaryMetrics: React.FC<SummaryMetricsProps> = ({
  summary,
  settings,
  vatSavedConfirmed,
  onToggleVatSaved,
  onOpenVatReport,
}) => {
  const cur = settings.currency;

  return (
    <section
      aria-label="Weekly financial summary"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6"
    >
      {/* 1. Gross Turnover */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
        <div>
          <p className="text-xs font-semibold text-slate-500">Gross Stall Turnover</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-2 tracking-tight">
            {formatCurrency(summary.totalGrossSales, cur)}
          </p>
        </div>
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>Active vendors</span>
          <span className="font-semibold text-slate-700 tabular-nums">
            {summary.vendorCount} · {summary.paidCount} paid
          </span>
        </div>
      </div>

      {/* 2. Stall Cash Commission */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
        <div>
          <p className="text-xs font-semibold text-amber-700">Cash Commission Earned</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-2 tracking-tight">
            {formatCurrency(summary.totalCommissionMade, cur)}
          </p>
        </div>
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          <span className="text-slate-500">Net cash profit (after VAT)</span>
          <span className="font-semibold text-slate-900 font-mono tabular-nums">
            {formatCurrency(summary.netCashProfit, cur)}
          </span>
        </div>
      </div>

      {/* 3. VAT to Save (Commission Only) */}
      <div className="bg-slate-900 text-white border border-slate-800 rounded-xl p-5 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-300">
              VAT to Save ({settings.vatRate}% {settings.vatTreatment})
            </p>
            <button
              type="button"
              onClick={onOpenVatReport}
              className="text-xs font-medium text-amber-400 hover:text-amber-300 inline-flex items-center gap-0.5 whitespace-nowrap cursor-pointer"
            >
              <span>Breakdown</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-2xl font-bold text-white font-mono tabular-nums mt-2 tracking-tight">
            {formatCurrency(summary.totalVatToSave, cur)}
          </p>
        </div>
        <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
          <span className="text-xs text-slate-400">Commission only</span>
          <button
            type="button"
            onClick={onToggleVatSaved}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              vatSavedConfirmed
                ? 'text-emerald-400 hover:text-emerald-300'
                : 'text-amber-400 hover:text-amber-300'
            }`}
          >
            {vatSavedConfirmed ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Saved in Tax Pot</span>
              </>
            ) : (
              <>
                <CircleDashed className="w-3.5 h-3.5" />
                <span>Mark Transferred</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 4. Net Vendor Payouts & Stock Income */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
        <div>
          <p className="text-xs font-semibold text-emerald-700">Net Vendor Payouts</p>
          <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-2 tracking-tight">
            {formatCurrency(summary.totalVendorPayouts, cur)}
          </p>
        </div>
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>Trade-in stock income</span>
          <span className="font-semibold text-purple-700 font-mono tabular-nums">
            {formatCurrency(summary.totalStockIncome, cur)}
          </span>
        </div>
      </div>
    </section>
  );
};
