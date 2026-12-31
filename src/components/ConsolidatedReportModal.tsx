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
  formatShortDate,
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl max-w-5xl w-full my-8 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-bold">
              Consolidated Sales & VAT Pot Report
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              Week {weekNumber}, {year} · {formatShortDate(startDate)} – {formatShortDate(endDate)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportConsolidatedCsv(year, weekNumber, vendors, settings)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportConsolidatedPdf(year, weekNumber, vendors, settings, vatSavedConfirmed)
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Download PDF Report</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg ml-1 cursor-pointer"
              aria-label="Close report"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-6 space-y-6 bg-slate-50/60 flex-1">
          {/* Primary Split: Commission Profit vs VAT Pot */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold text-amber-700">
                  Total Cash Earned (Stall Commission)
                </p>
                <p className="text-3xl font-extrabold font-mono tabular-nums text-slate-900 mt-1.5">
                  {formatCurrency(summary.totalCommissionMade, cur)}
                </p>
                <p className="text-xs text-slate-500 mt-1.5">
                  Commission earned across {summary.vendorCount} vendors on{' '}
                  <span className="font-mono font-semibold text-slate-700">
                    {formatCurrency(summary.totalGrossSales, cur)}
                  </span>{' '}
                  gross sales.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">Net Cash Profit (after VAT)</span>
                <span className="font-mono tabular-nums font-bold text-slate-900 text-sm">
                  {formatCurrency(summary.netCashProfit, cur)}
                </span>
              </div>
            </div>

            <div className="bg-slate-900 text-white border border-slate-800 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-blue-300">
                    VAT to Transfer to Tax Pot
                  </p>
                  <button
                    type="button"
                    onClick={onToggleVatSaved}
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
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
                <p className="text-3xl font-extrabold font-mono tabular-nums text-white mt-1.5">
                  {formatCurrency(summary.totalVatToSave, cur)}
                </p>
                <p className="text-xs text-slate-300 mt-1.5">
                  {settings.vatTreatment === 'inclusive'
                    ? `Calculated as ${settings.vatRate}% VAT inclusive within commission fees.`
                    : `Calculated as ${settings.vatRate}% VAT on stall commission only (not gross vendor sales).`}
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <span>Reserve Pot Status</span>
                <span className="font-semibold text-white">
                  {vatSavedConfirmed ? 'Saved in Reserve Pot' : 'Pending Transfer'}
                </span>
              </div>
            </div>
          </div>

          {/* Accounting Classification: Cash Profit vs Stock Income + Quick VAT Config */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-xs font-bold text-slate-900">
                Accounting Classification: Cash Profit vs Stock Income
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Trade-ins taken in ({formatCurrency(summary.totalTradeTakenIn, cur)}) are classified
                as <strong className="text-slate-900">stock income (inventory acquired)</strong>,
                not cash profit, and are deducted from vendor balances.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <span className="text-slate-500 block">Gross Turnover</span>
                  <span className="font-mono tabular-nums font-bold text-slate-900">
                    {formatCurrency(summary.totalGrossSales, cur)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Stock Income</span>
                  <span className="font-mono tabular-nums font-bold text-purple-700">
                    {formatCurrency(summary.totalStockIncome, cur)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Cash Out</span>
                  <span className="font-mono tabular-nums font-bold text-rose-700">
                    -{formatCurrency(summary.totalCashWithdrawals, cur)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Vendor Payouts</span>
                  <span className="font-mono tabular-nums font-bold text-emerald-700">
                    {formatCurrency(summary.totalVendorPayouts, cur)}
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-xs font-bold text-slate-900">Quick VAT Configuration</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    VAT Rate (%)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="100"
                    value={vatRateDraft}
                    onChange={(e) => setVatRateDraft(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Treatment
                  </label>
                  <select
                    value={vatTreatmentDraft}
                    onChange={(e) => setVatTreatmentDraft(e.target.value as VatTreatment)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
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
                className="w-full py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
              >
                {isUpdatingVat ? 'Syncing VAT Settings...' : 'Apply & Sync VAT Settings'}
              </button>
            </div>
          </div>

          {/* Vendor Breakdown Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                    <th className="py-2.5 px-4">Vendor</th>
                    <th className="py-2.5 px-3 text-right">Gross Sales</th>
                    <th className="py-2.5 px-3 text-right">Comm Earned</th>
                    <th className="py-2.5 px-3 text-right">Trade (Stock)</th>
                    <th className="py-2.5 px-3 text-right">Cash Out</th>
                    <th className="py-2.5 px-3 text-right">Net Payout</th>
                    <th className="py-2.5 px-4 text-right">VAT Pot</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {vendors.map((v) => {
                    const f = calculateVendorFinancials(v, settings);
                    return (
                      <tr key={v.id}>
                        <td className="py-2.5 px-4 font-semibold text-slate-900">
                          {v.vendorName}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatCurrency(f.grossSales, cur)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700 font-semibold">
                          {formatCurrency(f.commissionAmount, cur)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-purple-700">
                          {f.tradeTakenIn > 0
                            ? `-${formatCurrency(f.tradeTakenIn, cur)}`
                            : `${cur}0.00`}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-700">
                          {f.cashWithdrawal > 0
                            ? `-${formatCurrency(f.cashWithdrawal, cur)}`
                            : `${cur}0.00`}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-700">
                          {formatCurrency(f.finalBalance, cur)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-blue-700">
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
