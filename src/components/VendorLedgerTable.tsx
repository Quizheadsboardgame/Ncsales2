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
        <span className="pointer-events-none absolute left-2.5 text-xs text-slate-400 font-mono">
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
        className={`w-full py-1.5 text-right text-xs font-mono tabular-nums bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/25 rounded-md transition-colors ${
          prefix ? 'pl-6 pr-2' : suffix ? 'pl-2 pr-6' : 'px-2'
        } ${className}`}
      />
      {suffix && (
        <span className="pointer-events-none absolute right-2 text-xs text-slate-400 font-mono">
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
    if (status === 'paid') return 'text-emerald-700 font-semibold';
    if (status === 'partial') return 'text-amber-700 font-semibold';
    return 'text-slate-600 font-medium';
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search vendors or booth..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
            />
          </div>

          <div
            role="group"
            aria-label="Filter by payout status"
            className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start"
          >
            {(['all', 'pending', 'partial', 'paid'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors capitalize whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onExportCsv}
            disabled={vendors.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={onExportConsolidatedPdf}
            disabled={vendors.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-500 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
              className="h-11 bg-slate-100 rounded-lg animate-pulse"
            />
          ))}
        </div>
      ) : vendors.length === 0 ? (
        /* Empty State */
        <div className="py-16 px-6 text-center">
          <h3 className="text-base font-bold text-slate-900">
            No vendors recorded for Week {weekNumber}
          </h3>
          <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
            Load your saved stall vendor roster or add your first vendor entry to begin tracking
            sales, trade-ins, and payouts.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={onLoadRoster}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Load Stall Roster</span>
            </button>
            <button
              type="button"
              onClick={onAddVendor}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add First Vendor</span>
            </button>
          </div>
        </div>
      ) : filteredVendors.length === 0 ? (
        <div className="py-12 px-6 text-center text-sm text-slate-500">
          No vendors match your current search or filter.
        </div>
      ) : (
        <>
          {/* Desktop High-Density Data Grid */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 pl-4 pr-3 min-w-[175px]">Vendor</th>
                  <th className="py-3 px-2.5 text-right w-[122px]">Gross Sales</th>
                  <th className="py-3 px-2 text-right w-[82px]">Comm %</th>
                  <th className="py-3 px-2.5 text-right w-[108px]">Commission</th>
                  <th className="py-3 px-2.5 text-right w-[118px]">Trade-In</th>
                  <th className="py-3 px-2.5 text-right w-[114px]">Cash Out</th>
                  <th className="py-3 px-2.5 text-right w-[118px]">Net Payout</th>
                  <th className="py-3 px-2.5 text-right w-[98px]">VAT Pot</th>
                  <th className="py-3 px-2.5 w-[106px]">Status</th>
                  <th className="py-3 pl-2 pr-4 text-right w-[132px]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredVendors.map((v) => {
                  const f = calculateVendorFinancials(v, settings);
                  const isConfirming = confirmDeleteId === v.id;

                  return (
                    <tr
                      key={v.id}
                      className="hover:bg-slate-50/80 transition-colors group"
                    >
                      <td className="py-2.5 pl-4 pr-3">
                        <div className="font-semibold text-slate-900 truncate max-w-[190px]">
                          {v.vendorName}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[190px]">
                          {v.boothOrSpace || 'Standard pitch'}
                          {f.otherDeductions > 0
                            ? ` · Deductions -${formatCurrency(f.otherDeductions, cur)}`
                            : ''}
                        </div>
                      </td>

                      <td className="py-2.5 px-2.5">
                        <NumericCellInput
                          value={v.grossSales}
                          prefix={cur}
                          ariaLabel={`Gross sales for ${v.vendorName}`}
                          onCommit={(val) => onQuickUpdate(v.id, { grossSales: val })}
                          className="font-semibold text-slate-900"
                        />
                      </td>

                      <td className="py-2.5 px-2">
                        <NumericCellInput
                          value={v.commissionRate}
                          suffix="%"
                          ariaLabel={`Commission rate for ${v.vendorName}`}
                          onCommit={(val) =>
                            onQuickUpdate(v.id, { commissionRate: Math.min(100, val) })
                          }
                          className="text-slate-700"
                        />
                      </td>

                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold text-amber-700">
                        {formatCurrency(f.commissionAmount, cur)}
                      </td>

                      <td className="py-2.5 px-2.5">
                        <NumericCellInput
                          value={v.tradeTakenIn}
                          prefix={cur}
                          ariaLabel={`Trade-ins taken in for ${v.vendorName}`}
                          onCommit={(val) => onQuickUpdate(v.id, { tradeTakenIn: val })}
                          className="text-purple-700"
                        />
                      </td>

                      <td className="py-2.5 px-2.5">
                        <NumericCellInput
                          value={v.cashWithdrawal}
                          prefix={cur}
                          ariaLabel={`Cash withdrawals for ${v.vendorName}`}
                          onCommit={(val) => onQuickUpdate(v.id, { cashWithdrawal: val })}
                          className="text-rose-700"
                        />
                      </td>

                      <td
                        className={`py-2.5 px-2.5 text-right font-mono tabular-nums font-bold ${
                          f.finalBalance < 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatCurrency(f.finalBalance, cur)}
                      </td>

                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-medium text-blue-700">
                        {formatCurrency(f.vatAmount, cur)}
                      </td>

                      <td className="py-2.5 px-2.5">
                        <select
                          aria-label={`Payment status for ${v.vendorName}`}
                          value={v.paymentStatus}
                          onChange={(e) =>
                            onQuickUpdate(v.id, {
                              paymentStatus: e.target.value as PaymentStatus,
                            })
                          }
                          className={`w-full py-1.5 px-2 text-xs bg-slate-50 hover:bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-500/30 cursor-pointer ${statusTextClass(
                            v.paymentStatus
                          )}`}
                        >
                          <option value="pending">Pending</option>
                          <option value="partial">Partial</option>
                          <option value="paid">Paid</option>
                        </select>
                      </td>

                      <td className="py-2.5 pl-2 pr-4">
                        <div className="flex items-center justify-end gap-1">
                          {isConfirming ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteVendor(v);
                                  setConfirmDeleteId(null);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-md cursor-pointer"
                                title="Confirm remove vendor"
                              >
                                <Check className="w-3 h-3" />
                                <span>Remove</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="p-1 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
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
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                                title="View vendor statement"
                              >
                                <FileText className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDownloadVendorPdf(v)}
                                className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded-md transition-colors cursor-pointer"
                                title="Download vendor PDF statement"
                              >
                                <FileDown className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onEditVendor(v)}
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                                title="Edit vendor details & notes"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(v.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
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
                <tr className="bg-slate-50 border-t border-slate-200 text-xs font-bold text-slate-900">
                  <td className="py-3 pl-4 pr-3">
                    Totals ({summary.vendorCount} {summary.vendorCount === 1 ? 'vendor' : 'vendors'})
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono tabular-nums">
                    {formatCurrency(summary.totalGrossSales, cur)}
                  </td>
                  <td className="py-3 px-2 text-right text-slate-400">—</td>
                  <td className="py-3 px-2.5 text-right font-mono tabular-nums text-amber-700">
                    {formatCurrency(summary.totalCommissionMade, cur)}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono tabular-nums text-purple-700">
                    -{formatCurrency(summary.totalTradeTakenIn, cur)}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono tabular-nums text-rose-700">
                    -{formatCurrency(summary.totalCashWithdrawals, cur)}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono tabular-nums text-emerald-700">
                    {formatCurrency(summary.totalVendorPayouts, cur)}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono tabular-nums text-blue-700">
                    {formatCurrency(summary.totalVatToSave, cur)}
                  </td>
                  <td className="py-3 px-2.5 text-slate-500 font-medium tabular-nums">
                    {summary.paidCount}/{summary.vendorCount} paid
                  </td>
                  <td className="py-3 pl-2 pr-4" />
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Mobile & Tablet Stacked Cards */}
          <div className="lg:hidden divide-y divide-slate-200">
            {filteredVendors.map((v) => {
              const f = calculateVendorFinancials(v, settings);
              const isConfirming = confirmDeleteId === v.id;

              return (
                <div key={v.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 truncate">{v.vendorName}</h3>
                      <p className="text-xs text-slate-500">
                        {v.boothOrSpace || 'Standard pitch'} · Comm {f.commissionRate}% (
                        {formatCurrency(f.commissionAmount, cur)})
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[11px] text-slate-500">Net Payout</div>
                      <div
                        className={`text-base font-bold font-mono tabular-nums ${
                          f.finalBalance < 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatCurrency(f.finalBalance, cur)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Gross Sales
                      </label>
                      <NumericCellInput
                        value={v.grossSales}
                        prefix={cur}
                        ariaLabel={`Gross sales for ${v.vendorName}`}
                        onCommit={(val) => onQuickUpdate(v.id, { grossSales: val })}
                        className="font-semibold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Comm %
                      </label>
                      <NumericCellInput
                        value={v.commissionRate}
                        suffix="%"
                        ariaLabel={`Commission rate for ${v.vendorName}`}
                        onCommit={(val) =>
                          onQuickUpdate(v.id, { commissionRate: Math.min(100, val) })
                        }
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Trade-In
                      </label>
                      <NumericCellInput
                        value={v.tradeTakenIn}
                        prefix={cur}
                        ariaLabel={`Trade-ins for ${v.vendorName}`}
                        onCommit={(val) => onQuickUpdate(v.id, { tradeTakenIn: val })}
                        className="text-purple-700"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Cash Out
                      </label>
                      <NumericCellInput
                        value={v.cashWithdrawal}
                        prefix={cur}
                        ariaLabel={`Cash withdrawal for ${v.vendorName}`}
                        onCommit={(val) => onQuickUpdate(v.id, { cashWithdrawal: val })}
                        className="text-rose-700"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Payment status for ${v.vendorName}`}
                        value={v.paymentStatus}
                        onChange={(e) =>
                          onQuickUpdate(v.id, {
                            paymentStatus: e.target.value as PaymentStatus,
                          })
                        }
                        className={`py-1.5 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-md ${statusTextClass(
                          v.paymentStatus
                        )}`}
                      >
                        <option value="pending">Pending</option>
                        <option value="partial">Partial</option>
                        <option value="paid">Paid</option>
                      </select>
                      <span className="text-xs text-blue-700 font-mono tabular-nums">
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
                            className="px-2.5 py-1.5 text-xs font-semibold text-white bg-rose-600 rounded-md"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1.5 text-xs text-slate-600 bg-slate-100 rounded-md"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onPreviewStatement(v)}
                            className="p-2 text-slate-600 hover:bg-slate-100 rounded-md"
                            aria-label="Preview statement"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDownloadVendorPdf(v)}
                            className="p-2 text-amber-700 hover:bg-amber-50 rounded-md"
                            aria-label="Download PDF"
                          >
                            <FileDown className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditVendor(v)}
                            className="p-2 text-slate-600 hover:bg-slate-100 rounded-md"
                            aria-label="Edit vendor"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(v.id)}
                            className="p-2 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-md"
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
