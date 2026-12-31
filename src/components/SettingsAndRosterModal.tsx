import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  RotateCcw,
  Settings,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  CurrencySymbol,
  SCHEMA_LIMITS,
  StallSettings,
  VatTreatment,
  VendorLedgerEntry,
  VendorRosterItem,
} from '../types/ledger';
import { verifyOwnerPin } from '../lib/pinAuth';

interface SettingsAndRosterModalProps {
  isOpen: boolean;
  initialTab?: 'settings' | 'roster' | 'pins';
  onClose: () => void;
  settings: StallSettings;
  roster: VendorRosterItem[];
  currentWeekVendors: VendorLedgerEntry[];
  weekNumber: number;
  onSaveSettings: (
    updates: Pick<
      StallSettings,
      | 'stallName'
      | 'ownerName'
      | 'contactEmail'
      | 'phone'
      | 'payoutDetails'
      | 'currency'
      | 'defaultCommissionRate'
      | 'vatRate'
      | 'vatTreatment'
    >
  ) => Promise<void>;
  onAddRosterVendor: (input: {
    vendorName: string;
    boothOrSpace: string;
    contactInfo: string;
    defaultCommissionRate: number;
    pin: string;
  }) => Promise<void>;
  onRemoveRosterVendor: (rosterId: string, vendorName: string, existingPin?: string) => Promise<void>;
  onResetWeekToRoster: () => Promise<void>;
  onSaveVendorPins: (vendorPinsByName: Record<string, string>) => Promise<void>;
}

export const SettingsAndRosterModal: React.FC<SettingsAndRosterModalProps> = ({
  isOpen,
  initialTab = 'settings',
  onClose,
  settings,
  roster,
  currentWeekVendors,
  weekNumber,
  onSaveSettings,
  onAddRosterVendor,
  onRemoveRosterVendor,
  onResetWeekToRoster,
  onSaveVendorPins,
}) => {
  const [activeTab, setActiveTab] = useState<'settings' | 'roster' | 'pins'>(initialTab);

  // Settings tab state
  const [stallName, setStallName] = useState(settings.stallName);
  const [ownerName, setOwnerName] = useState(settings.ownerName);
  const [contactEmail, setContactEmail] = useState(settings.contactEmail);
  const [phone, setPhone] = useState(settings.phone);
  const [payoutDetails, setPayoutDetails] = useState(settings.payoutDetails);
  const [currency, setCurrency] = useState<CurrencySymbol>(settings.currency);
  const [defaultCommissionRate, setDefaultCommissionRate] = useState(
    String(settings.defaultCommissionRate)
  );
  const [vatRate, setVatRate] = useState(String(settings.vatRate));
  const [vatTreatment, setVatTreatment] = useState<VatTreatment>(settings.vatTreatment);
  const [confirmResetWeek, setConfirmResetWeek] = useState(false);

  // Roster tab state
  const [newVendorName, setNewVendorName] = useState('');
  const [newBooth, setNewBooth] = useState('');
  const [newComm, setNewComm] = useState(String(settings.defaultCommissionRate));
  const [newPin, setNewPin] = useState('');

  // Vendor PINs tab state (masked by default)
  const [pinMap, setPinMap] = useState<Record<string, string>>({});
  const [revealedPins, setRevealedPins] = useState<Record<string, boolean>>({});
  const [copiedVendor, setCopiedVendor] = useState<string | null>(null);

  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setStallName(settings.stallName);
    setOwnerName(settings.ownerName);
    setContactEmail(settings.contactEmail);
    setPhone(settings.phone);
    setPayoutDetails(settings.payoutDetails);
    setCurrency(settings.currency);
    setDefaultCommissionRate(String(settings.defaultCommissionRate));
    setVatRate(String(settings.vatRate));
    setVatTreatment(settings.vatTreatment);
    setNewComm(String(settings.defaultCommissionRate));
    setConfirmResetWeek(false);
    setRevealedPins({});
    setFeedback(null);

    const nextPins: Record<string, string> = {};
    roster.forEach((r) => {
      nextPins[r.vendorName] = r.pin || '';
    });
    currentWeekVendors.forEach((v) => {
      if (!nextPins[v.vendorName] && v.pin) {
        nextPins[v.vendorName] = v.pin;
      } else if (!(v.vendorName in nextPins)) {
        nextPins[v.vendorName] = '';
      }
    });
    setPinMap(nextPins);
  }, [isOpen, initialTab, settings, roster, currentWeekVendors]);

  if (!isOpen) return null;

  const handleSaveSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    setFeedback(null);
    try {
      await onSaveSettings({
        stallName: stallName.trim() || 'Newtons Collectables Pokémon Stall',
        ownerName,
        contactEmail,
        phone,
        payoutDetails,
        currency,
        defaultCommissionRate: Number(defaultCommissionRate) || 0,
        vatRate: Number(vatRate) || 0,
        vatTreatment,
      });
      setFeedback({ type: 'ok', text: 'Stall settings synced across all devices.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save settings.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleAddRosterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newVendorName.trim();
    if (!cleanName) return;
    const cleanPin = newPin.replace(/\D/g, '');
    if (cleanPin.length > 0 && cleanPin.length < 4) {
      setFeedback({ type: 'err', text: 'PIN must be 4–8 digits or left blank.' });
      return;
    }
    if (cleanPin && verifyOwnerPin(cleanPin)) {
      setFeedback({ type: 'err', text: 'That PIN is reserved for owner access. Choose another.' });
      return;
    }

    setIsBusy(true);
    setFeedback(null);
    try {
      await onAddRosterVendor({
        vendorName: cleanName,
        boothOrSpace: newBooth,
        contactInfo: '',
        defaultCommissionRate: Number(newComm) || settings.defaultCommissionRate,
        pin: cleanPin,
      });
      setNewVendorName('');
      setNewBooth('');
      setNewPin('');
      setFeedback({ type: 'ok', text: `Added "${cleanName}" to permanent Stall Roster.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not add vendor to roster.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleSavePinsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const used = new Map<string, string>();

    for (const [name, p] of Object.entries(pinMap)) {
      const clean = p.replace(/\D/g, '');
      if (clean) {
        if (clean.length < 4) {
          setFeedback({ type: 'err', text: `PIN for "${name}" must be at least 4 digits.` });
          return;
        }
        if (verifyOwnerPin(clean)) {
          setFeedback({
            type: 'err',
            text: `PIN for "${name}" conflicts with the reserved owner access PIN.`,
          });
          return;
        }
        if (used.has(clean)) {
          setFeedback({
            type: 'err',
            text: `Duplicate PIN used by both ${used.get(clean)} and ${name}. Each vendor needs a unique PIN.`,
          });
          return;
        }
        used.set(clean, name);
      }
    }

    setIsBusy(true);
    setFeedback(null);
    try {
      await onSaveVendorPins(pinMap);
      setFeedback({ type: 'ok', text: 'Vendor PINs saved and synced to all devices.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update vendor PINs.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const allVendorNames = Array.from(
    new Set([...roster.map((r) => r.vendorName), ...currentWeekVendors.map((v) => v.vendorName)])
  ).sort((a, b) => a.localeCompare(b));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full my-8 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base font-bold">Stall Roster, Settings & Vendor PINs</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Manage permanent vendors, commission/VAT defaults, and vendor statement PINs.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="px-6 pt-3 border-b border-slate-200 bg-slate-50 flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('roster');
              setFeedback(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'roster'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Vendor Roster ({roster.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('settings');
              setFeedback(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'settings'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Stall & VAT Settings</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('pins');
              setFeedback(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'pins'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Vendor PINs</span>
          </button>
        </div>

        <div className="overflow-y-auto p-6 flex-1 space-y-5">
          {feedback && (
            <div
              className={`p-3 rounded-lg text-xs font-semibold border ${
                feedback.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* TAB 1: PERMANENT VENDOR ROSTER */}
          {activeTab === 'roster' && (
            <div className="space-y-5">
              <p className="text-xs text-slate-600 leading-relaxed">
                Your permanent Stall Roster is synced across all devices and used whenever you load
                or reset a new week. Add or remove vendors here at any time.
              </p>

              <form
                onSubmit={handleAddRosterSubmit}
                className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
              >
                <h3 className="text-xs font-bold text-slate-900">Add Permanent Vendor</h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.VENDOR_NAME_MAX}
                    value={newVendorName}
                    onChange={(e) => setNewVendorName(e.target.value)}
                    placeholder="Vendor name"
                    className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                  <input
                    type="text"
                    maxLength={SCHEMA_LIMITS.BOOTH_MAX}
                    value={newBooth}
                    onChange={(e) => setNewBooth(e.target.value)}
                    placeholder="Showcase / Booth"
                    className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="100"
                    value={newComm}
                    onChange={(e) => setNewComm(e.target.value)}
                    placeholder="Comm %"
                    className="px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={SCHEMA_LIMITS.PIN_MAX}
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    placeholder="Optional vendor PIN"
                    className="w-44 px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add to Roster</span>
                  </button>
                </div>
              </form>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {roster.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No vendors in your permanent roster yet.
                  </p>
                ) : (
                  roster.map((item) => (
                    <div
                      key={item.id}
                      className="px-4 py-3 bg-white flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {item.vendorName}
                        </p>
                        <p className="text-xs text-slate-500">
                          {item.boothOrSpace || 'Standard pitch'} · Default{' '}
                          <span className="font-mono">{item.defaultCommissionRate}%</span> comm
                          {item.pin ? ' · PIN active' : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setIsBusy(true);
                          try {
                            await onRemoveRosterVendor(item.id, item.vendorName, item.pin);
                            setFeedback({
                              type: 'ok',
                              text: `Removed "${item.vendorName}" from permanent roster.`,
                            });
                          } finally {
                            setIsBusy(false);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-slate-800">
                    Reset Week {weekNumber} to Stall Roster
                  </p>
                  <p className="text-xs text-slate-500">
                    Replaces Week {weekNumber} rows with a fresh copy of your permanent roster.
                  </p>
                </div>
                {confirmResetWeek ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        setIsBusy(true);
                        try {
                          await onResetWeekToRoster();
                          setConfirmResetWeek(false);
                          setFeedback({
                            type: 'ok',
                            text: `Week ${weekNumber} reset to your stall roster.`,
                          });
                        } finally {
                          setIsBusy(false);
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
                    >
                      Confirm Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetWeek(false)}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResetWeek(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Week {weekNumber}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: STALL & VAT SETTINGS */}
          {activeTab === 'settings' && (
            <form onSubmit={handleSaveSettingsSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Stall / Business Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.STALL_NAME_MAX}
                    value={stallName}
                    onChange={(e) => setStallName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Stall Manager Name
                  </label>
                  <input
                    type="text"
                    maxLength={SCHEMA_LIMITS.OWNER_NAME_MAX}
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Contact Email (on PDFs)
                  </label>
                  <input
                    type="email"
                    maxLength={SCHEMA_LIMITS.EMAIL_MAX}
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    maxLength={SCHEMA_LIMITS.PHONE_MAX}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Payout Method Footer
                  </label>
                  <input
                    type="text"
                    maxLength={SCHEMA_LIMITS.PAYOUT_DETAILS_MAX}
                    value={payoutDetails}
                    onChange={(e) => setPayoutDetails(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencySymbol)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="£">GBP (£)</option>
                    <option value="$">USD ($)</option>
                    <option value="€">EUR (€)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Default Comm %
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="100"
                    value={defaultCommissionRate}
                    onChange={(e) => setDefaultCommissionRate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    VAT Rate %
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="100"
                    value={vatRate}
                    onChange={(e) => setVatRate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    VAT Treatment
                  </label>
                  <select
                    value={vatTreatment}
                    onChange={(e) => setVatTreatment(e.target.value as VatTreatment)}
                    className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="exclusive">Exclusive</option>
                    <option value="inclusive">Inclusive</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isBusy}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  {isBusy ? 'Saving...' : 'Save Stall Settings'}
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: VENDOR STATEMENT PINS (Owner PIN is never displayed) */}
          {activeTab === 'pins' && (
            <form onSubmit={handleSavePinsSubmit} className="space-y-5">
              <p className="text-xs text-slate-600 leading-relaxed">
                Assign optional 4–8 digit PINs so individual vendors can enter their PIN on the lock
                screen to view and download only their own weekly statement. Owner login PIN is kept
                private and never shown on screen.
              </p>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {allVendorNames.map((name) => {
                  const val = pinMap[name] || '';
                  const isShown = !!revealedPins[name];
                  return (
                    <div
                      key={name}
                      className="px-4 py-3 bg-white flex items-center justify-between gap-3"
                    >
                      <span className="text-sm font-semibold text-slate-900 truncate">{name}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="relative">
                          <input
                            type={isShown ? 'text' : 'password'}
                            inputMode="numeric"
                            maxLength={SCHEMA_LIMITS.PIN_MAX}
                            value={val}
                            placeholder="••••"
                            onChange={(e) =>
                              setPinMap((prev) => ({
                                ...prev,
                                [name]: e.target.value.replace(/\D/g, '').slice(0, 8),
                              }))
                            }
                            className="w-28 pl-2.5 pr-8 py-1.5 text-xs font-mono font-semibold text-center tracking-widest border border-slate-200 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedPins((prev) => ({ ...prev, [name]: !prev[name] }))
                            }
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                            aria-label={isShown ? 'Hide PIN' : 'Show PIN'}
                          >
                            {isShown ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={!val}
                          onClick={() => {
                            navigator.clipboard?.writeText(
                              `Hi ${name}, your stall statement PIN is ${val}`
                            );
                            setCopiedVendor(name);
                            setTimeout(() => setCopiedVendor(null), 2000);
                          }}
                          className="p-1.5 text-slate-500 hover:text-slate-900 disabled:opacity-30 rounded-md cursor-pointer"
                          title="Copy PIN message"
                        >
                          {copiedVendor === name ? (
                            <Check className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isBusy}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  {isBusy ? 'Saving PINs...' : 'Save & Sync Vendor PINs'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
