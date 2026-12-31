import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CircleDashed,
  FileDown,
  FileSpreadsheet,
  X,
} from 'lucide-react';
import { StallSettings, VatTreatment, VendorLedgerEntry } from '../types/ledger';
import {
  calculateVendorFinancials,
  calculateWeeklySummary,
  formatCurrency,
  formatWeekRange,
  getIsoWeekDateRange,
} from '../lib/calculations';
import { exportConsolidatedCsv, exportConsolidatedPdf } from '../lib/pdfExport';

interface ConsolidatedReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  year: number;
  weekNumber: number;
  vendors: VendorLedgerEntry[];
  settings: StallSettings;
  vatSavedConfirmed: boolean;
  onToggleVatSaved: () => void;
  onUpdateVatSettings: (vatRate: number, vatTreatment: VatTreatment) => Promise<void>;
}

export const ConsolidatedReportModal: React.FC<ConsolidatedReportModalProps> = ({
  isOpen,
  onClose,
  year,
  weekNumber,
  vendors,
  settings,
  vatSavedConfirmed,
  onToggleVatSaved,
  onUpdateVatSettings,
}) => {
  const [vatRateDraft, setVatRateDraft] = useState(String(settings.vatRate));
  const [vatTreatmentDraft, setVatTreatmentDraft] = useState<VatTreatment>(settings.vatTreatment);
  const [isUpdatingVat, setIsUpdatingVat] = useState(false);

  useEffect(() => {
    setVatRateDraft(String(settings.vatRate));
    setVatTreatmentDraft(settings.vatTreatment);
  }, [settings.vatRate, settings.vatTreatment, isOpen]);

  if (!isOpen) return null;

  const summary = calculateWeeklySummary(vendors, settings);
  const { startDate, endDate } = getIsoWeekDateRange(year, weekNumber);
  const cur = settings.currency;
  const vatDirty =
    Number(vatRateDraft) !== settings.vatRate || vatTreatmentDraft !== settings.vatTreatment;

  const handleSaveVat = async () => {
    setIsUpdatingVat(true);
    try {
      await onUpdateVatSettings(Number(vatRateDraft) || 0, vatTreatmentDraft);
    } finally {
      setIsUpdatingVat(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto">
      <div className="bg-[#11151E] border border-white/[0.10] rounded-2xl max-w-5xl w-full my-8 overflow-hidden flex flex-col max-h-[90vh] shadow-[0_32px_90px_rgba(0,0,0,0.75)]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#151A26] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="font-display text-lg font-extrabold text-white tracking-tight">
              Consolidated Sales & VAT Pot Report
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              Week {weekNumber}, {year} · {formatWeekRange(startDate, endDate)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportConsolidatedCsv(year, weekNumber, vendors, settings)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-[#1B2232] hover:bg-[#242D42] border border-white/[0.09] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportConsolidatedPdf(year, weekNumber, vendors, settings, vatSavedConfirmed)
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-zinc-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Download PDF Report</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-white/[0.08] rounded-lg ml-1 cursor-pointer transition-colors"
              aria-label="Close report"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-6 space-y-6 bg-[#0B0E15] flex-1">
          {/* Primary Split: Commission Profit vs VAT Pot */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#11151E] border border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold text-amber-400">
                  Total Cash Earned (Stall Commission)
                </p>
                <p className="text-3xl font-extrabold font-mono tabular-nums text-white mt-2">
                  {formatCurrency(summary.totalCommissionMade, cur)}
                </p>
                <p className="text-xs text-slate-400 mt-2">
                  Commission earned across {summary.vendorCount} vendors on{' '}
                  <span className="font-mono font-semibold text-slate-200">
                    {formatCurrency(summary.totalGrossSales, cur)}
                  </span>{' '}
                  gross sales.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-white/[0.07] flex items-center justify-between text-xs">
                <span className="text-slate-400">Net Cash Profit (after VAT)</span>
                <span className="font-mono tabular-nums font-bold text-amber-300 text-sm">
                  {formatCurrency(summary.netCashProfit, cur)}
                </span>
              </div>
            </div>

            <div className="bg-gradient-to-br from-[#192030] via-[#131826] to-[#11151E] border border-amber-400/35 rounded-2xl p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-sky-300">
                    VAT to Transfer to Tax Pot
                  </p>
                  <button
                    type="button"
                    onClick={onToggleVatSaved}
                    className={`inline-flex items-center gap-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      vatSavedConfirmed
                        ? 'text-emerald-400 hover:text-emerald-300'
                        : 'text-amber-400 hover:text-amber-300'
                    }`}
                  >
                    {vatSavedConfirmed ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Transferred to Tax Pot</span>
                      </>
                    ) : (
                      <>
                        <CircleDashed className="w-3.5 h-3.5" />
                        <span>Mark as Transferred</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-3xl font-extrabold font-mono tabular-nums text-white mt-2">
                  {formatCurrency(summary.totalVatToSave, cur)}
                </p>
                <p className="text-xs text-slate-300 mt-2">
                  {settings.vatTreatment === 'inclusive'
                    ? `Calculated as ${settings.vatRate}% VAT inclusive within commission fees.`
                    : `Calculated as ${settings.vatRate}% VAT on stall commission only (not gross vendor sales).`}
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-white/[0.09] flex items-center justify-between text-xs text-slate-400">
                <span>Reserve Pot Status</span>
                <span className="font-bold text-white">
                  {vatSavedConfirmed ? 'Saved in Reserve Pot' : 'Pending Transfer'}
                </span>
              </div>
            </div>
          </div>

          {/* Accounting Classification: Cash Profit vs Stock Income + Quick VAT Config */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 bg-[#11151E] border border-white/[0.08] rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-white">
                Accounting Classification: Cash Profit vs Stock Income
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Trade-ins taken in ({formatCurrency(summary.totalTradeTakenIn, cur)}) are classified
                as <strong className="text-white">stock income (inventory acquired)</strong>, not
                cash profit, and are deducted from vendor balances.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-white/[0.07] text-xs">
                <div>
                  <span className="text-slate-400 block">Gross Turnover</span>
                  <span className="font-mono tabular-nums font-bold text-white">
                    {formatCurrency(summary.totalGrossSales, cur)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Stock Income</span>
                  <span className="font-mono tabular-nums font-bold text-violet-300">
                    {formatCurrency(summary.totalStockIncome, cur)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Cash Out</span>
                  <span className="font-mono tabular-nums font-bold text-rose-400">
                    -{formatCurrency(summary.totalCashWithdrawals, cur)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Vendor Payouts</span>
                  <span className="font-mono tabular-nums font-bold text-emerald-400">
                    {formatCurrency(summary.totalVendorPayouts, cur)}
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#11151E] border border-white/[0.08] rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-white">
                Quick VAT Configuration
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    VAT Rate (%)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="100"
                    value={vatRateDraft}
                    onChange={(e) => setVatRateDraft(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono tabular-nums text-white bg-[#090B10] border border-white/[0.10] rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400/25 focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Treatment
                  </label>
                  <select
                    value={vatTreatmentDraft}
                    onChange={(e) => setVatTreatmentDraft(e.target.value as VatTreatment)}
                    className="w-full px-2.5 py-2 text-xs text-white bg-[#090B10] border border-white/[0.10] rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400/25 focus:border-amber-400"
                  >
                    <option value="exclusive">Exclusive (+VAT)</option>
                    <option value="inclusive">Inclusive (in Comm)</option>
                  </select>
                </div>
              </div>
              <button
                type="button"
                disabled={!vatDirty || isUpdatingVat}
                onClick={handleSaveVat}
                className="w-full py-2.5 text-xs font-bold text-zinc-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-35 rounded-xl transition-colors cursor-pointer"
              >
                {isUpdatingVat ? 'Syncing VAT Settings...' : 'Apply & Sync VAT Settings'}
              </button>
            </div>
          </div>

          {/* Vendor Breakdown Table */}
          <div className="bg-[#11151E] border border-white/[0.08] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[#151A26] border-b border-white/[0.08] font-semibold text-slate-400">
                    <th className="py-3 px-4">Vendor</th>
                    <th className="py-3 px-3 text-right">Gross Sales</th>
                    <th className="py-3 px-3 text-right">Comm Earned</th>
                    <th className="py-3 px-3 text-right">Trade (Stock)</th>
                    <th className="py-3 px-3 text-right">Cash Out</th>
                    <th className="py-3 px-3 text-right">Net Payout</th>
                    <th className="py-3 px-4 text-right">VAT Pot</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {vendors.map((v) => {
                    const f = calculateVendorFinancials(v, settings);
                    return (
                      <tr key={v.id} className="hover:bg-white/[0.03] transition-colors">
                        <td className="py-2.5 px-4 font-bold text-white">{v.vendorName}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                          {formatCurrency(f.grossSales, cur)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-300 font-semibold">
                          {formatCurrency(f.commissionAmount, cur)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-violet-300">
                          {f.tradeTakenIn > 0
                            ? `-${formatCurrency(f.tradeTakenIn, cur)}`
                            : `${cur}0.00`}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-400">
                          {f.cashWithdrawal > 0
                            ? `-${formatCurrency(f.cashWithdrawal, cur)}`
                            : `${cur}0.00`}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-400">
                          {formatCurrency(f.finalBalance, cur)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-sky-300">
                          {formatCurrency(f.vatAmount, cur)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
