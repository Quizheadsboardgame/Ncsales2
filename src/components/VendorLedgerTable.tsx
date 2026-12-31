import React, { useEffect, useRef, useState } from 'react';
import {
  FileDown,
  FileSpreadsheet,
  FileText,
  Pencil,
  Plus,
  Search,
  Trash2,
  Check,
  X,
  RotateCcw,
} from 'lucide-react';
import {
  PaymentStatus,
  StallSettings,
  VendorLedgerEntry,
  WeeklySummary,
} from '../types/ledger';
import { calculateVendorFinancials, formatCurrency } from '../lib/calculations';

interface NumericCellInputProps {
  value: number;
  onCommit: (nextValue: number) => void;
  prefix?: string;
  suffix?: string;
  ariaLabel: string;
  className?: string;
}

const NumericCellInput: React.FC<NumericCellInputProps> = ({
  value,
  onCommit,
  prefix,
  suffix,
  ariaLabel,
  className = '',
}) => {
  const [draft, setDraft] = useState<string>(value === 0 ? '' : String(value));
  const draftRef = useRef<string>(draft);
  const onCommitRef = useRef(onCommit);
  const isFocusedRef = useRef(false);
  const debounceRef = useRef<number | null>(null);
  const lastCommittedRef = useRef<number>(value);

  onCommitRef.current = onCommit;

  useEffect(() => {
    lastCommittedRef.current = value;
    if (!isFocusedRef.current) {
      const nextDisplay = value === 0 ? '' : String(value);
      draftRef.current = nextDisplay;
      setDraft(nextDisplay);
    }
  }, [value]);

  const parseDraft = (raw: string): number => {
    const parsed = raw.trim() === '' ? 0 : Number(raw);
    return Number.isFinite(parsed) && parsed >= 0
      ? Number(parsed.toFixed(2))
      : lastCommittedRef.current;
  };

  const commitValue = (raw: string, normalizeDisplay: boolean) => {
    if (debounceRef.current) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    const safe = parseDraft(raw);
    if (normalizeDisplay) {
      const nextDisplay = safe === 0 ? '' : String(safe);
      draftRef.current = nextDisplay;
      setDraft(nextDisplay);
    }
    if (safe !== lastCommittedRef.current) {
      lastCommittedRef.current = safe;
      onCommitRef.current(safe);
    }
  };

  useEffect(() => {
    const flushPending = () => {
      if (debounceRef.current !== null || isFocusedRef.current) {
        commitValue(draftRef.current, false);
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPending();
      }
    };
    window.addEventListener('pagehide', flushPending);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushPending);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      flushPending();
    };
  }, []);

  return (
    <div className="relative flex items-center">
      {prefix && (
        <span className="pointer-events-none absolute left-2.5 text-xs text-slate-500 font-mono">
          {prefix}
        </span>
      )}
      <input
        type="number"
        step="0.01"
        min="0"
        inputMode="decimal"
        aria-label={ariaLabel}
        value={draft}
        placeholder="0.00"
        onFocus={() => {
          isFocusedRef.current = true;
        }}
        onChange={(e) => {
          const nextRaw = e.target.value;
          draftRef.current = nextRaw;
          setDraft(nextRaw);
          if (debounceRef.current) window.clearTimeout(debounceRef.current);
          debounceRef.current = window.setTimeout(() => {
            commitValue(nextRaw, false);
          }, 800);
        }}
        onBlur={() => {
          isFocusedRef.current = false;
          commitValue(draftRef.current, true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            (e.target as HTMLInputElement).blur();
          } else if (e.key === 'Escape') {
            if (debounceRef.current) {
              window.clearTimeout(debounceRef.current);
              debounceRef.current = null;
            }
            const resetDisplay = value === 0 ? '' : String(value);
            draftRef.current = resetDisplay;
            setDraft(resetDisplay);
            isFocusedRef.current = false;
            (e.target as HTMLInputElement).blur();
          }
        }}
        className={`w-full py-1.5 text-right text-xs font-mono tabular-nums bg-[#090B10] hover:bg-[#0D1119] focus:bg-[#090B10] placeholder:text-slate-600 border border-white/[0.09] hover:border-white/[0.16] focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/20 rounded-lg transition-colors ${
          prefix ? 'pl-6 pr-2.5' : suffix ? 'pl-2.5 pr-6' : 'px-2.5'
        } ${className}`}
      />
      {suffix && (
        <span className="pointer-events-none absolute right-2 text-xs text-slate-500 font-mono">
          {suffix}
        </span>
      )}
    </div>
  );
};

interface VendorLedgerTableProps {
  year: number;
  weekNumber: number;
  vendors: VendorLedgerEntry[];
  summary: WeeklySummary;
  settings: StallSettings;
  isLoading: boolean;
  onQuickUpdate: (
    vendorId: string,
    patch: Partial<
      Pick<
        VendorLedgerEntry,
        | 'grossSales'
        | 'commissionRate'
        | 'tradeTakenIn'
        | 'cashWithdrawal'
        | 'otherDeductions'
        | 'paymentStatus'
      >
    >
  ) => void;
  onEditVendor: (vendor: VendorLedgerEntry) => void;
  onDeleteVendor: (vendor: VendorLedgerEntry) => void;
  onPreviewStatement: (vendor: VendorLedgerEntry) => void;
  onDownloadVendorPdf: (vendor: VendorLedgerEntry) => void;
  onExportConsolidatedPdf: () => void;
  onExportCsv: () => void;
  onAddVendor: () => void;
  onLoadRoster: () => void;
}

export const VendorLedgerTable: React.FC<VendorLedgerTableProps> = ({
  weekNumber,
  vendors,
  summary,
  settings,
  isLoading,
  onQuickUpdate,
  onEditVendor,
  onDeleteVendor,
  onPreviewStatement,
  onDownloadVendorPdf,
  onExportConsolidatedPdf,
  onExportCsv,
  onAddVendor,
  onLoadRoster,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const cur = settings.currency;

  const filteredVendors = vendors.filter((v) => {
    const matchesStatus = statusFilter === 'all' || v.paymentStatus === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      v.vendorName.toLowerCase().includes(q) ||
      (v.boothOrSpace || '').toLowerCase().includes(q) ||
      (v.notes || '').toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const statusTextClass = (status: PaymentStatus) => {
    if (status === 'paid') return 'text-emerald-400 font-bold';
    if (status === 'partial') return 'text-amber-300 font-bold';
    return 'text-slate-300 font-semibold';
  };

  return (
    <section className="bg-[#11151E] border border-white/[0.08] rounded-2xl overflow-hidden shadow-[0_18px_50px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.05)]">
      {/* Toolbar */}
      <div className="p-4 sm:px-5 border-b border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search vendors or booth..."
              className="w-full pl-9 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 bg-[#090B10] border border-white/[0.10] rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400/25 focus:border-amber-400 transition-colors"
            />
          </div>

          <div
            role="group"
            aria-label="Filter by payout status"
            className="inline-flex items-center p-1 bg-[#090B10] border border-white/[0.08] rounded-xl self-start"
          >
            {(['all', 'pending', 'partial', 'paid'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors capitalize whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === status
                    ? 'bg-[#1D2436] text-white shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={onExportCsv}
            disabled={vendors.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-[#171C28] hover:bg-[#202738] border border-white/[0.09] disabled:opacity-40 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={onExportConsolidatedPdf}
            disabled={vendors.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-zinc-950 bg-amber-400 hover:bg-amber-300 active:scale-[0.98] disabled:opacity-40 rounded-xl shadow-[0_6px_20px_rgba(251,191,36,0.18)] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Export PDF Report</span>
          </button>
        </div>
      </div>

      {/* Loading Skeleton */}
      {isLoading ? (
        <div className="p-6 space-y-3">
          {[1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="h-11 bg-white/[0.04] rounded-xl animate-pulse"
            />
          ))}
        </div>
      ) : vendors.length === 0 ? (
        /* Empty State */
        <div className="py-16 px-6 text-center">
          <h3 className="font-display text-lg font-extrabold text-white tracking-tight">
            No vendors recorded for Week {weekNumber}
          </h3>
          <p className="text-sm text-slate-400 mt-2 max-w-md mx-auto">
            Load your saved stall vendor roster or add your first vendor entry to begin tracking
            sales, trade-ins, and payouts.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={onLoadRoster}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-200 bg-[#19202F] hover:bg-[#222B3F] border border-white/[0.09] rounded-xl transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Load Stall Roster</span>
            </button>
            <button
              type="button"
              onClick={onAddVendor}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-zinc-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Add First Vendor</span>
            </button>
          </div>
        </div>
      ) : filteredVendors.length === 0 ? (
        <div className="py-12 px-6 text-center text-sm text-slate-400">
          No vendors match your current search or filter.
        </div>
      ) : (
        <>
          {/* Desktop High-Density Data Grid */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[#151A26] border-b border-white/[0.08] text-xs font-semibold text-slate-400">
                  <th className="py-3.5 pl-5 pr-3 min-w-[180px]">Vendor</th>
                  <th className="py-3.5 px-2.5 text-right w-[124px]">Gross Sales</th>
                  <th className="py-3.5 px-2 text-right w-[84px]">Comm %</th>
                  <th className="py-3.5 px-2.5 text-right w-[110px]">Commission</th>
                  <th className="py-3.5 px-2.5 text-right w-[120px]">Trade-In</th>
                  <th className="py-3.5 px-2.5 text-right w-[116px]">Cash Out</th>
                  <th className="py-3.5 px-2.5 text-right w-[120px]">Net Payout</th>
                  <th className="py-3.5 px-2.5 text-right w-[100px]">VAT Pot</th>
                  <th className="py-3.5 px-2.5 w-[108px]">Status</th>
                  <th className="py-3.5 pl-2 pr-5 text-right w-[136px]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-xs">
                {filteredVendors.map((v) => {
                  const f = calculateVendorFinancials(v, settings);
                  const isConfirming = confirmDeleteId === v.id;

                  return (
                    <tr
                      key={v.id}
                      className="hover:bg-white/[0.03] transition-colors group"
                    >
                      <td className="py-3 pl-5 pr-3">
                        <div className="font-bold text-white text-[13px] truncate max-w-[195px]">
                          {v.vendorName}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[195px] mt-0.5">
                          {v.boothOrSpace || 'Standard pitch'}
                          {f.otherDeductions > 0
                            ? ` · Deductions -${formatCurrency(f.otherDeductions, cur)}`
                            : ''}
                        </div>
                      </td>

                      <td className="py-3 px-2.5">
                        <NumericCellInput
                          value={v.grossSales}
                          prefix={cur}
                          ariaLabel={`Gross sales for ${v.vendorName}`}
                          onCommit={(val) => onQuickUpdate(v.id, { grossSales: val })}
                          className="font-bold text-white"
                        />
                      </td>

                      <td className="py-3 px-2">
                        <NumericCellInput
                          value={v.commissionRate}
                          suffix="%"
                          ariaLabel={`Commission rate for ${v.vendorName}`}
                          onCommit={(val) =>
                            onQuickUpdate(v.id, { commissionRate: Math.min(100, val) })
                          }
                          className="text-slate-200"
                        />
                      </td>

                      <td className="py-3 px-2.5 text-right font-mono tabular-nums font-bold text-amber-300">
                        {formatCurrency(f.commissionAmount, cur)}
                      </td>

                      <td className="py-3 px-2.5">
                        <NumericCellInput
                          value={v.tradeTakenIn}
                          prefix={cur}
                          ariaLabel={`Trade-ins taken in for ${v.vendorName}`}
                          onCommit={(val) => onQuickUpdate(v.id, { tradeTakenIn: val })}
                          className="text-violet-300 font-semibold"
                        />
                      </td>

                      <td className="py-3 px-2.5">
                        <NumericCellInput
                          value={v.cashWithdrawal}
                          prefix={cur}
                          ariaLabel={`Cash withdrawals for ${v.vendorName}`}
                          onCommit={(val) => onQuickUpdate(v.id, { cashWithdrawal: val })}
                          className="text-rose-300 font-semibold"
                        />
                      </td>

                      <td
                        className={`py-3 px-2.5 text-right font-mono tabular-nums font-extrabold text-[13px] ${
                          f.finalBalance < 0 ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {formatCurrency(f.finalBalance, cur)}
                      </td>

                      <td className="py-3 px-2.5 text-right font-mono tabular-nums font-semibold text-sky-300">
                        {formatCurrency(f.vatAmount, cur)}
                      </td>

                      <td className="py-3 px-2.5">
                        <select
                          aria-label={`Payment status for ${v.vendorName}`}
                          value={v.paymentStatus}
                          onChange={(e) =>
                            onQuickUpdate(v.id, {
                              paymentStatus: e.target.value as PaymentStatus,
                            })
                          }
                          className={`w-full py-1.5 px-2.5 text-xs bg-[#090B10] hover:bg-[#121622] border border-white/[0.10] rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400/25 focus:border-amber-400 cursor-pointer ${statusTextClass(
                            v.paymentStatus
                          )}`}
                        >
                          <option value="pending">Pending</option>
                          <option value="partial">Partial</option>
                          <option value="paid">Paid</option>
                        </select>
                      </td>

                      <td className="py-3 pl-2 pr-5">
                        <div className="flex items-center justify-end gap-1">
                          {isConfirming ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteVendor(v);
                                  setConfirmDeleteId(null);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-lg cursor-pointer"
                                title="Confirm remove vendor"
                              >
                                <Check className="w-3 h-3" />
                                <span>Remove</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                                title="Cancel"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onPreviewStatement(v)}
                                className="p-1.5 text-slate-400 hover:text-white hover:bg-white/[0.08] rounded-lg transition-colors cursor-pointer"
                                title="View vendor statement"
                              >
                                <FileText className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDownloadVendorPdf(v)}
                                className="p-1.5 text-slate-400 hover:text-amber-300 hover:bg-amber-400/10 rounded-lg transition-colors cursor-pointer"
                                title="Download vendor PDF statement"
                              >
                                <FileDown className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onEditVendor(v)}
                                className="p-1.5 text-slate-400 hover:text-white hover:bg-white/[0.08] rounded-lg transition-colors cursor-pointer"
                                title="Edit vendor details & notes"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(v.id)}
                                className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                                title="Remove vendor from this week"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-[#151A26] border-t border-white/[0.10] text-xs font-extrabold text-white">
                  <td className="py-3.5 pl-5 pr-3 font-display text-sm">
                    Totals ({summary.vendorCount} {summary.vendorCount === 1 ? 'vendor' : 'vendors'})
                  </td>
                  <td className="py-3.5 px-2.5 text-right font-mono tabular-nums text-white">
                    {formatCurrency(summary.totalGrossSales, cur)}
                  </td>
                  <td className="py-3.5 px-2 text-right text-slate-500">—</td>
                  <td className="py-3.5 px-2.5 text-right font-mono tabular-nums text-amber-300">
                    {formatCurrency(summary.totalCommissionMade, cur)}
                  </td>
                  <td className="py-3.5 px-2.5 text-right font-mono tabular-nums text-violet-300">
                    -{formatCurrency(summary.totalTradeTakenIn, cur)}
                  </td>
                  <td className="py-3.5 px-2.5 text-right font-mono tabular-nums text-rose-400">
                    -{formatCurrency(summary.totalCashWithdrawals, cur)}
                  </td>
                  <td className="py-3.5 px-2.5 text-right font-mono tabular-nums text-emerald-400 text-[13px]">
                    {formatCurrency(summary.totalVendorPayouts, cur)}
                  </td>
                  <td className="py-3.5 px-2.5 text-right font-mono tabular-nums text-sky-300">
                    {formatCurrency(summary.totalVatToSave, cur)}
                  </td>
                  <td className="py-3.5 px-2.5 text-slate-400 font-semibold tabular-nums">
                    {summary.paidCount}/{summary.vendorCount} paid
                  </td>
                  <td className="py-3.5 pl-2 pr-5" />
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Mobile & Tablet Stacked Cards */}
          <div className="lg:hidden divide-y divide-white/[0.07]">
            {filteredVendors.map((v) => {
              const f = calculateVendorFinancials(v, settings);
              const isConfirming = confirmDeleteId === v.id;

              return (
                <div key={v.id} className="p-4 space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-extrabold text-white truncate">
                        {v.vendorName}
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {v.boothOrSpace || 'Standard pitch'} · Comm {f.commissionRate}% (
                        {formatCurrency(f.commissionAmount, cur)})
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[11px] text-slate-400">Net Payout</div>
                      <div
                        className={`text-lg font-extrabold font-mono tabular-nums ${
                          f.finalBalance < 0 ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {formatCurrency(f.finalBalance, cur)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Gross Sales
                      </label>
                      <NumericCellInput
                        value={v.grossSales}
                        prefix={cur}
                        ariaLabel={`Gross sales for ${v.vendorName}`}
                        onCommit={(val) => onQuickUpdate(v.id, { grossSales: val })}
                        className="font-bold text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Comm %
                      </label>
                      <NumericCellInput
                        value={v.commissionRate}
                        suffix="%"
                        ariaLabel={`Commission rate for ${v.vendorName}`}
                        onCommit={(val) =>
                          onQuickUpdate(v.id, { commissionRate: Math.min(100, val) })
                        }
                        className="text-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Trade-In
                      </label>
                      <NumericCellInput
                        value={v.tradeTakenIn}
                        prefix={cur}
                        ariaLabel={`Trade-ins for ${v.vendorName}`}
                        onCommit={(val) => onQuickUpdate(v.id, { tradeTakenIn: val })}
                        className="text-violet-300 font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Cash Out
                      </label>
                      <NumericCellInput
                        value={v.cashWithdrawal}
                        prefix={cur}
                        ariaLabel={`Cash withdrawal for ${v.vendorName}`}
                        onCommit={(val) => onQuickUpdate(v.id, { cashWithdrawal: val })}
                        className="text-rose-300 font-semibold"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-white/[0.06]">
                    <div className="flex items-center gap-2.5">
                      <select
                        aria-label={`Payment status for ${v.vendorName}`}
                        value={v.paymentStatus}
                        onChange={(e) =>
                          onQuickUpdate(v.id, {
                            paymentStatus: e.target.value as PaymentStatus,
                          })
                        }
                        className={`py-1.5 px-2.5 text-xs bg-[#090B10] border border-white/[0.10] rounded-lg ${statusTextClass(
                          v.paymentStatus
                        )}`}
                      >
                        <option value="pending">Pending</option>
                        <option value="partial">Partial</option>
                        <option value="paid">Paid</option>
                      </select>
                      <span className="text-xs text-sky-300 font-mono font-semibold tabular-nums">
                        VAT {formatCurrency(f.vatAmount, cur)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteVendor(v);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2.5 py-1.5 text-xs font-bold text-white bg-rose-600 rounded-lg cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 text-xs text-slate-300 bg-[#1A2030] rounded-lg cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onPreviewStatement(v)}
                            className="p-2 text-slate-300 hover:text-white hover:bg-white/[0.08] rounded-lg cursor-pointer"
                            aria-label="Preview statement"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDownloadVendorPdf(v)}
                            className="p-2 text-amber-400 hover:bg-amber-400/10 rounded-lg cursor-pointer"
                            aria-label="Download PDF"
                          >
                            <FileDown className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditVendor(v)}
                            className="p-2 text-slate-300 hover:text-white hover:bg-white/[0.08] rounded-lg cursor-pointer"
                            aria-label="Edit vendor"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(v.id)}
                            className="p-2 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg cursor-pointer"
                            aria-label="Remove vendor"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
};
