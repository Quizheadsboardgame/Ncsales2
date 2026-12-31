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
      <div className="bg-[#11151E] border border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
        <div>
          <p className="text-xs font-semibold text-slate-400">Gross Stall Turnover</p>
          <p className="text-3xl font-extrabold text-white font-mono tabular-nums mt-2.5 tracking-tight">
            {formatCurrency(summary.totalGrossSales, cur)}
          </p>
        </div>
        <div className="mt-5 pt-3.5 border-t border-white/[0.07] flex items-center justify-between text-xs text-slate-400">
          <span>Active vendors</span>
          <span className="font-semibold text-slate-200 tabular-nums">
            {summary.vendorCount} · {summary.paidCount} paid
          </span>
        </div>
      </div>

      {/* 2. Stall Cash Commission */}
      <div className="bg-[#11151E] border border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
        <div>
          <p className="text-xs font-semibold text-amber-400">Cash Commission Earned</p>
          <p className="text-3xl font-extrabold text-amber-300 font-mono tabular-nums mt-2.5 tracking-tight">
            {formatCurrency(summary.totalCommissionMade, cur)}
          </p>
        </div>
        <div className="mt-5 pt-3.5 border-t border-white/[0.07] flex items-center justify-between text-xs">
          <span className="text-slate-400">Net cash profit (after VAT)</span>
          <span className="font-bold text-white font-mono tabular-nums">
            {formatCurrency(summary.netCashProfit, cur)}
          </span>
        </div>
      </div>

      {/* 3. VAT to Save (Focal Hero Tile — Commission Only) */}
      <div className="bg-gradient-to-br from-[#192030] via-[#131826] to-[#10141F] border border-amber-400/35 rounded-2xl p-5 flex flex-col justify-between shadow-[0_14px_38px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(251,191,36,0.20)]">
        <div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-sky-300">
              VAT to Save ({settings.vatRate}% {settings.vatTreatment})
            </p>
            <button
              type="button"
              onClick={onOpenVatReport}
              className="text-xs font-bold text-amber-400 hover:text-amber-300 inline-flex items-center gap-0.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <span>Breakdown</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-3xl font-extrabold text-white font-mono tabular-nums mt-2.5 tracking-tight">
            {formatCurrency(summary.totalVatToSave, cur)}
          </p>
        </div>
        <div className="mt-5 pt-3.5 border-t border-white/[0.09] flex items-center justify-between gap-2">
          <span className="text-xs text-slate-400">Commission only</span>
          <button
            type="button"
            onClick={onToggleVatSaved}
            className={`inline-flex items-center gap-1.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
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
      <div className="bg-[#11151E] border border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
        <div>
          <p className="text-xs font-semibold text-emerald-400">Net Vendor Payouts</p>
          <p className="text-3xl font-extrabold text-emerald-400 font-mono tabular-nums mt-2.5 tracking-tight">
            {formatCurrency(summary.totalVendorPayouts, cur)}
          </p>
        </div>
        <div className="mt-5 pt-3.5 border-t border-white/[0.07] flex items-center justify-between text-xs text-slate-400">
          <span>Trade-in stock income</span>
          <span className="font-bold text-violet-300 font-mono tabular-nums">
            {formatCurrency(summary.totalStockIncome, cur)}
          </span>
        </div>
      </div>
    </section>
  );
};
