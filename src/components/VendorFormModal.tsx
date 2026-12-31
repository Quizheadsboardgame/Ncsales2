import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  PaymentStatus,
  SCHEMA_LIMITS,
  StallSettings,
  VendorLedgerEntry,
} from '../types/ledger';
import { VendorFormPayload } from '../lib/firestoreLedger';
import { calculateVendorFinancials, formatCurrency } from '../lib/calculations';
import { verifyOwnerPin } from '../lib/pinAuth';

interface VendorFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  vendorToEdit: VendorLedgerEntry | null;
  settings: StallSettings;
  weekNumber: number;
  onSave: (payload: VendorFormPayload, alsoAddToRoster: boolean) => Promise<void>;
}

export const VendorFormModal: React.FC<VendorFormModalProps> = ({
  isOpen,
  onClose,
  vendorToEdit,
  settings,
  weekNumber,
  onSave,
}) => {
  const [vendorName, setVendorName] = useState('');
  const [boothOrSpace, setBoothOrSpace] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [grossSales, setGrossSales] = useState('0');
  const [commissionRate, setCommissionRate] = useState(String(settings.defaultCommissionRate));
  const [tradeTakenIn, setTradeTakenIn] = useState('0');
  const [tradeNotes, setTradeNotes] = useState('');
  const [cashWithdrawal, setCashWithdrawal] = useState('0');
  const [cashWithdrawalNotes, setCashWithdrawalNotes] = useState('');
  const [otherDeductions, setOtherDeductions] = useState('0');
  const [deductionNotes, setDeductionNotes] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('pending');
  const [paymentDate, setPaymentDate] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [notes, setNotes] = useState('');
  const [pin, setPin] = useState('');
  const [alsoAddToRoster, setAlsoAddToRoster] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (vendorToEdit) {
      setVendorName(vendorToEdit.vendorName);
      setBoothOrSpace(vendorToEdit.boothOrSpace || '');
      setContactInfo(vendorToEdit.contactInfo || '');
      setGrossSales(String(vendorToEdit.grossSales || 0));
      setCommissionRate(String(vendorToEdit.commissionRate ?? settings.defaultCommissionRate));
      setTradeTakenIn(String(vendorToEdit.tradeTakenIn || 0));
      setTradeNotes(vendorToEdit.tradeNotes || '');
      setCashWithdrawal(String(vendorToEdit.cashWithdrawal || 0));
      setCashWithdrawalNotes(vendorToEdit.cashWithdrawalNotes || '');
      setOtherDeductions(String(vendorToEdit.otherDeductions || 0));
      setDeductionNotes(vendorToEdit.deductionNotes || '');
      setPaymentStatus(vendorToEdit.paymentStatus || 'pending');
      setPaymentDate(vendorToEdit.paymentDate || '');
      setPaymentReference(vendorToEdit.paymentReference || '');
      setNotes(vendorToEdit.notes || '');
      setPin(vendorToEdit.pin || '');
      setAlsoAddToRoster(false);
    } else {
      setVendorName('');
      setBoothOrSpace('');
      setContactInfo('');
      setGrossSales('0');
      setCommissionRate(String(settings.defaultCommissionRate));
      setTradeTakenIn('0');
      setTradeNotes('');
      setCashWithdrawal('0');
      setCashWithdrawalNotes('');
      setOtherDeductions('0');
      setDeductionNotes('');
      setPaymentStatus('pending');
      setPaymentDate('');
      setPaymentReference('');
      setNotes('');
      setPin('');
      setAlsoAddToRoster(true);
    }
  }, [isOpen, vendorToEdit, settings.defaultCommissionRate]);

  if (!isOpen) return null;

  const preview = calculateVendorFinancials(
    {
      grossSales: Number(grossSales) || 0,
      commissionRate: Number(commissionRate) || 0,
      tradeTakenIn: Number(tradeTakenIn) || 0,
      cashWithdrawal: Number(cashWithdrawal) || 0,
      otherDeductions: Number(otherDeductions) || 0,
    },
    settings
  );

  const cur = settings.currency;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = vendorName.trim();
    if (!trimmedName) {
      setError('Vendor name is required.');
      return;
    }
    const cleanPin = pin.replace(/\D/g, '');
    if (cleanPin.length > 0 && cleanPin.length < 4) {
      setError('Vendor PIN must be 4 to 8 digits, or left blank.');
      return;
    }
    if (cleanPin && verifyOwnerPin(cleanPin)) {
      setError('That PIN is reserved for owner access. Please choose another.');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      await onSave(
        {
          vendorName: trimmedName,
          boothOrSpace,
          contactInfo,
          grossSales: Number(grossSales) || 0,
          commissionRate: Number(commissionRate) || 0,
          tradeTakenIn: Number(tradeTakenIn) || 0,
          tradeNotes,
          cashWithdrawal: Number(cashWithdrawal) || 0,
          cashWithdrawalNotes,
          otherDeductions: Number(otherDeductions) || 0,
          deductionNotes,
          paymentStatus,
          paymentDate,
          paymentReference,
          notes,
          pin: cleanPin,
        },
        !vendorToEdit && alsoAddToRoster
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save vendor record.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full my-8 overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base font-bold">
              {vendorToEdit ? `Edit ${vendorToEdit.vendorName}` : `Add Vendor to Week ${weekNumber}`}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Changes sync immediately across all signed-in devices.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-6 flex-1">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          {/* Profile Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Vendor Name *
              </label>
              <input
                type="text"
                required
                maxLength={SCHEMA_LIMITS.VENDOR_NAME_MAX}
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
                placeholder="e.g. Pete, Kieron, or New Seller"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Showcase / Booth Space
              </label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.BOOTH_MAX}
                value={boothOrSpace}
                onChange={(e) => setBoothOrSpace(e.target.value)}
                placeholder="e.g. Showcase A, Binder Wall"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Contact Info (Optional)
              </label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.CONTACT_MAX}
                value={contactInfo}
                onChange={(e) => setContactInfo(e.target.value)}
                placeholder="Phone, email, or handle"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Vendor Statement PIN (4–8 digits, optional)
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={SCHEMA_LIMITS.PIN_MAX}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="Optional"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
              />
            </div>
          </div>

          {/* Financials */}
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <h3 className="text-xs font-bold text-slate-900">Weekly Sales & Deductions</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Gross Sales ({cur})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={grossSales}
                  onChange={(e) => setGrossSales(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Commission Rate (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  value={commissionRate}
                  onChange={(e) => setCommissionRate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Payment Status
                </label>
                <select
                  value={paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                >
                  <option value="pending">Pending</option>
                  <option value="partial">Partial</option>
                  <option value="paid">Paid</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-purple-800 mb-1.5">
                  Trade-Ins Taken In ({cur}) — Stock Income
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={tradeTakenIn}
                  onChange={(e) => setTradeTakenIn(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Trade-In Notes
                </label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.TRADE_NOTES_MAX}
                  value={tradeNotes}
                  onChange={(e) => setTradeNotes(e.target.value)}
                  placeholder="e.g. PSA 9 Charizard, binder trade"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-rose-700 mb-1.5">
                  Cash Withdrawal from Till ({cur})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={cashWithdrawal}
                  onChange={(e) => setCashWithdrawal(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Cash Withdrawal Notes
                </label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.CASH_NOTES_MAX}
                  value={cashWithdrawalNotes}
                  onChange={(e) => setCashWithdrawalNotes(e.target.value)}
                  placeholder="e.g. Cash taken Saturday close"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Other Deductions ({cur})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={otherDeductions}
                  onChange={(e) => setOtherDeductions(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Deduction Notes
                </label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.DEDUCTION_NOTES_MAX}
                  value={deductionNotes}
                  onChange={(e) => setDeductionNotes(e.target.value)}
                  placeholder="e.g. Toploaders, grading fees"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                />
              </div>
            </div>
          </div>

          {/* Settlement Reference & Notes */}
          <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Payment Date
              </label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Payment Reference
              </label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.PAYMENT_REF_MAX}
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder="e.g. Bank Transfer #4821"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Statement Notes
              </label>
              <textarea
                rows={2}
                maxLength={SCHEMA_LIMITS.NOTES_MAX}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note shown on the vendor's PDF payout statement..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
              />
            </div>
          </div>

          {!vendorToEdit && (
            <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={alsoAddToRoster}
                onChange={(e) => setAlsoAddToRoster(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 accent-slate-900"
              />
              <span>Also save this vendor to my persistent Stall Roster for future weeks</span>
            </label>
          )}

          {/* Live Calculated Preview */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <div className="text-slate-500">Commission</div>
              <div className="font-mono tabular-nums font-bold text-amber-700 mt-0.5">
                {formatCurrency(preview.commissionAmount, cur)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">After Comm</div>
              <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                {formatCurrency(preview.netSalesAfterCommission, cur)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">VAT on Comm</div>
              <div className="font-mono tabular-nums font-semibold text-blue-700 mt-0.5">
                {formatCurrency(preview.vatAmount, cur)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Net Payout</div>
              <div
                className={`font-mono tabular-nums font-bold mt-0.5 ${
                  preview.finalBalance < 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {formatCurrency(preview.finalBalance, cur)}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              {isSaving ? 'Saving...' : vendorToEdit ? 'Save Changes' : 'Add Vendor'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
