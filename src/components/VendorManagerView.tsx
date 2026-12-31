import React, { useMemo, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  SCHEMA_LIMITS,
  StallSettings,
  VendorLedgerEntry,
  VendorRosterItem,
} from '../types/ledger';
import { RosterVendorUpdateInput } from '../lib/firestoreLedger';
import { verifyOwnerPin } from '../lib/pinAuth';

interface VendorManagerViewProps {
  roster: VendorRosterItem[];
  currentWeekVendors: VendorLedgerEntry[];
  settings: StallSettings;
  weekNumber: number;
  year: number;
  isBusy: boolean;
  onAddRosterVendor: (
    input: RosterVendorUpdateInput,
    alsoAddToCurrentWeek: boolean
  ) => Promise<void>;
  onUpdateRosterVendor: (
    rosterItem: VendorRosterItem,
    updates: RosterVendorUpdateInput,
    syncToCurrentWeek: boolean
  ) => Promise<void>;
  onRemoveRosterVendor: (
    rosterId: string,
    vendorName: string,
    existingPin?: string
  ) => Promise<void>;
  onLoadRosterToWeek: () => Promise<void>;
}

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 bg-[#090B10] border border-white/[0.10] focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/20 rounded-xl transition-colors';

const COMMISSION_PRESETS = [0, 5, 10, 12.5, 15, 20];

export const VendorManagerView: React.FC<VendorManagerViewProps> = ({
  roster,
  currentWeekVendors,
  settings,
  weekNumber,
  year,
  isBusy,
  onAddRosterVendor,
  onUpdateRosterVendor,
  onRemoveRosterVendor,
  onLoadRosterToWeek,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  // Add new vendor form state
  const [newName, setNewName] = useState('');
  const [newBooth, setNewBooth] = useState('');
  const [newContact, setNewContact] = useState('');
  const [newComm, setNewComm] = useState(String(settings.defaultCommissionRate));
  const [newPin, setNewPin] = useState('');
  const [showNewPin, setShowNewPin] = useState(false);
  const [alsoAddToWeek, setAlsoAddToWeek] = useState(true);

  // Edit existing vendor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editBooth, setEditBooth] = useState('');
  const [editContact, setEditContact] = useState('');
  const [editComm, setEditComm] = useState('');
  const [editPin, setEditPin] = useState('');
  const [showEditPin, setShowEditPin] = useState(false);
  const [syncEditToWeek, setSyncEditToWeek] = useState(true);

  // Confirm states
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmResetWeek, setConfirmResetWeek] = useState(false);

  // Feedback / Busy
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const filteredRoster = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return roster;
    return roster.filter(
      (item) =>
        item.vendorName.toLowerCase().includes(q) ||
        item.boothOrSpace.toLowerCase().includes(q) ||
        item.contactInfo.toLowerCase().includes(q)
    );
  }, [roster, searchQuery]);

  const currentWeekByName = useMemo(() => {
    const map = new Map<string, VendorLedgerEntry>();
    currentWeekVendors.forEach((v) => {
      map.set(v.vendorName.trim().toLowerCase(), v);
    });
    return map;
  }, [currentWeekVendors]);

  const averageCommission = useMemo(() => {
    if (roster.length === 0) return settings.defaultCommissionRate;
    const sum = roster.reduce((acc, r) => acc + (Number(r.defaultCommissionRate) || 0), 0);
    return Math.round((sum / roster.length) * 10) / 10;
  }, [roster, settings.defaultCommissionRate]);

  const validatePin = (rawPin: string, excludeRosterId?: string): string | null => {
    const clean = rawPin.replace(/\D/g, '');
    if (!clean) return null;
    if (clean.length < 4) {
      return 'Vendor PIN must be 4–8 digits (or leave blank).';
    }
    if (verifyOwnerPin(clean)) {
      return 'That PIN is reserved for owner access. Please choose a different PIN.';
    }
    const conflict = roster.find(
      (r) => r.id !== excludeRosterId && r.pin && r.pin.trim() === clean
    );
    if (conflict) {
      return `That PIN is already assigned to ${conflict.vendorName}. Each vendor needs a unique PIN.`;
    }
    return null;
  };

  const startEditing = (item: VendorRosterItem) => {
    setEditingId(item.id);
    setEditName(item.vendorName);
    setEditBooth(item.boothOrSpace || '');
    setEditContact(item.contactInfo || '');
    setEditComm(String(item.defaultCommissionRate));
    setEditPin(item.pin || '');
    setShowEditPin(false);
    setSyncEditToWeek(currentWeekByName.has(item.vendorName.trim().toLowerCase()));
    setConfirmDeleteId(null);
    setFeedback(null);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setShowEditPin(false);
  };

  const handleSaveEdit = async (e: React.FormEvent, item: VendorRosterItem) => {
    e.preventDefault();
    const cleanName = editName.trim();
    if (!cleanName) {
      setFeedback({ type: 'err', text: 'Vendor name cannot be blank.' });
      return;
    }

    const parsedComm = Number(editComm);
    if (Number.isNaN(parsedComm) || parsedComm < 0 || parsedComm > 100) {
      setFeedback({ type: 'err', text: 'Commission rate must be between 0% and 100%.' });
      return;
    }

    const pinError = validatePin(editPin, item.id);
    if (pinError) {
      setFeedback({ type: 'err', text: pinError });
      return;
    }

    setSavingId(item.id);
    setFeedback(null);
    try {
      await onUpdateRosterVendor(
        item,
        {
          vendorName: cleanName,
          boothOrSpace: editBooth.trim(),
          contactInfo: editContact.trim(),
          defaultCommissionRate: parsedComm,
          pin: editPin.replace(/\D/g, ''),
        },
        syncEditToWeek
      );
      setEditingId(null);
      setFeedback({
        type: 'ok',
        text: syncEditToWeek
          ? `Saved "${cleanName}" (${parsedComm}% comm) and updated Week ${weekNumber}.`
          : `Saved permanent settings for "${cleanName}" (${parsedComm}% comm).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update vendor right now.',
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    if (!cleanName) {
      setFeedback({ type: 'err', text: 'Please enter a vendor name.' });
      return;
    }

    const parsedComm = Number(newComm);
    if (Number.isNaN(parsedComm) || parsedComm < 0 || parsedComm > 100) {
      setFeedback({ type: 'err', text: 'Commission rate must be between 0% and 100%.' });
      return;
    }

    const pinError = validatePin(newPin);
    if (pinError) {
      setFeedback({ type: 'err', text: pinError });
      return;
    }

    setSavingId('new');
    setFeedback(null);
    try {
      await onAddRosterVendor(
        {
          vendorName: cleanName,
          boothOrSpace: newBooth.trim(),
          contactInfo: newContact.trim(),
          defaultCommissionRate: parsedComm,
          pin: newPin.replace(/\D/g, ''),
        },
        alsoAddToWeek
      );
      setNewName('');
      setNewBooth('');
      setNewContact('');
      setNewComm(String(settings.defaultCommissionRate));
      setNewPin('');
      setShowAddForm(false);
      setFeedback({
        type: 'ok',
        text: alsoAddToWeek
          ? `Added "${cleanName}" to permanent roster and Week ${weekNumber}.`
          : `Added "${cleanName}" to permanent roster.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not add vendor right now.',
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (item: VendorRosterItem) => {
    setSavingId(item.id);
    setFeedback(null);
    try {
      await onRemoveRosterVendor(item.id, item.vendorName, item.pin);
      setConfirmDeleteId(null);
      if (editingId === item.id) setEditingId(null);
      setFeedback({
        type: 'ok',
        text: `Removed "${item.vendorName}" from your permanent vendor list.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not remove vendor right now.',
      });
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Summary Strip */}
      <section className="bg-[#11151E] border border-white/[0.08] rounded-2xl p-5 sm:p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <Users className="w-5 h-5 text-amber-400 shrink-0" />
              <h1 className="font-display text-2xl font-extrabold text-white tracking-tight">
                Edit Vendors
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Edit vendor names, default commission rates, showcase spaces, contact details, and
              statement PINs. Changes sync across all devices.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setShowAddForm((prev) => !prev);
                setFeedback(null);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-zinc-950 bg-amber-400 hover:bg-amber-300 active:scale-[0.98] rounded-xl shadow-[0_6px_20px_rgba(251,191,36,0.22)] transition-all whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>{showAddForm ? 'Close Add Form' : 'New Permanent Vendor'}</span>
            </button>

            {confirmResetWeek ? (
              <div className="inline-flex items-center gap-2 bg-[#090B10] border border-white/[0.10] rounded-xl p-1">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={async () => {
                    await onLoadRosterToWeek();
                    setConfirmResetWeek(false);
                    setFeedback({
                      type: 'ok',
                      text: `Loaded all ${roster.length} permanent vendors into Week ${weekNumber}, ${year}.`,
                    });
                  }}
                  className="px-3 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-lg cursor-pointer"
                >
                  Confirm Reset Week {weekNumber}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetWeek(false)}
                  className="px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setConfirmResetWeek(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-slate-200 bg-[#19202F] hover:bg-[#232D42] border border-white/[0.09] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Sync All to Week {weekNumber}</span>
              </button>
            )}
          </div>
        </div>

        {/* Compact Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-5 pt-5 border-t border-white/[0.07]">
          <div className="bg-[#0B0E15] border border-white/[0.07] rounded-xl px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Permanent Vendors
            </p>
            <p className="font-mono text-2xl font-bold text-white tabular-nums mt-1">
              {roster.length}
            </p>
          </div>
          <div className="bg-[#0B0E15] border border-white/[0.07] rounded-xl px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Average Commission
            </p>
            <p className="font-mono text-2xl font-bold text-amber-400 tabular-nums mt-1">
              {averageCommission}%
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1 bg-[#0B0E15] border border-white/[0.07] rounded-xl px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Active in Week {weekNumber}
            </p>
            <p className="font-mono text-2xl font-bold text-emerald-400 tabular-nums mt-1">
              {currentWeekVendors.length}
            </p>
          </div>
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className={`p-3.5 rounded-xl text-xs font-semibold border flex items-center justify-between gap-3 ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Collapsible Add New Permanent Vendor Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          className="bg-[#11151E] border border-amber-400/30 rounded-2xl p-5 sm:p-6 space-y-4 shadow-[0_18px_50px_rgba(0,0,0,0.45)]"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-white tracking-tight">
              Add New Permanent Vendor
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              aria-label="Close new vendor form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Vendor Name *
              </label>
              <input
                type="text"
                required
                maxLength={SCHEMA_LIMITS.VENDOR_NAME_MAX}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Alex"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Default Commission (%) *
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="100"
                required
                value={newComm}
                onChange={(e) => setNewComm(e.target.value)}
                className={`${INPUT_CLASS} font-mono text-amber-300 font-bold`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Showcase / Booth
              </label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.BOOTH_MAX}
                value={newBooth}
                onChange={(e) => setNewBooth(e.target.value)}
                placeholder="e.g. Cabinet B"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Contact Info (Phone / Email / Handle)
              </label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.CONTACT_MAX}
                value={newContact}
                onChange={(e) => setNewContact(e.target.value)}
                placeholder="Optional contact details"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Vendor Statement PIN (Optional, 4–8 digits)
              </label>
              <div className="relative">
                <input
                  type={showNewPin ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={SCHEMA_LIMITS.PIN_MAX}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  placeholder="Leave blank if not needed"
                  className={`${INPUT_CLASS} font-mono tracking-widest pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPin((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  aria-label={showNewPin ? 'Hide PIN' : 'Show PIN'}
                >
                  {showNewPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/[0.07]">
            <label className="inline-flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={alsoAddToWeek}
                onChange={(e) => setAlsoAddToWeek(e.target.checked)}
                className="w-4 h-4 rounded border-white/20 bg-[#090B10] text-amber-400 focus:ring-amber-400"
              />
              <span>Also add straight into Week {weekNumber} ledger</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-300 bg-[#19202F] hover:bg-[#232D42] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingId === 'new'}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-zinc-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-45 rounded-xl transition-colors cursor-pointer"
              >
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>{savingId === 'new' ? 'Saving...' : 'Save Vendor'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Vendor Directory */}
      <section className="bg-[#11151E] border border-white/[0.08] rounded-2xl overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
        <div className="px-5 py-4 bg-[#151A26] border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-sm font-bold text-white tracking-tight">
            Permanent Stall Roster ({filteredRoster.length})
          </h2>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter vendors..."
              aria-label="Filter permanent vendors"
              className="w-full pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 bg-[#090B10] border border-white/[0.10] focus:border-amber-400 focus:outline-none rounded-lg"
            />
          </div>
        </div>

        {filteredRoster.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-300">
              {roster.length === 0
                ? 'No permanent vendors added yet.'
                : `No vendors match "${searchQuery}".`}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Click &ldquo;New Permanent Vendor&rdquo; above to add a vendor to your stall.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.07]">
            {filteredRoster.map((item) => {
              const isEditing = editingId === item.id;
              const isConfirmingDelete = confirmDeleteId === item.id;
              const isRowBusy = savingId === item.id;
              const activeWeekMatch = currentWeekByName.get(item.vendorName.trim().toLowerCase());

              return (
                <div
                  key={item.id}
                  className={`p-4 sm:px-5 transition-colors ${
                    isEditing ? 'bg-[#151B28]' : 'hover:bg-white/[0.02]'
                  }`}
                >
                  {!isEditing ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-3 flex-wrap">
                          <h3 className="font-display text-base font-bold text-white tracking-tight truncate">
                            {item.vendorName}
                          </h3>
                          <span className="font-mono text-xs font-bold text-amber-400 tabular-nums">
                            {item.defaultCommissionRate}% comm
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5 flex-wrap text-xs text-slate-400 mt-1">
                          <span>{item.boothOrSpace || 'Standard pitch'}</span>
                          {item.contactInfo && (
                            <>
                              <span aria-hidden="true" className="text-slate-600">
                                ·
                              </span>
                              <span className="text-slate-300">{item.contactInfo}</span>
                            </>
                          )}
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className={item.pin ? 'text-emerald-400' : 'text-slate-500'}>
                            {item.pin ? 'Statement PIN active' : 'No PIN set'}
                          </span>
                          {activeWeekMatch && (
                            <>
                              <span aria-hidden="true" className="text-slate-600">
                                ·
                              </span>
                              <span className="text-slate-300 tabular-nums">
                                Week {weekNumber}: {activeWeekMatch.commissionRate}%
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditing(item)}
                          disabled={isRowBusy}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#1B2232] hover:bg-amber-400 hover:text-zinc-950 border border-white/[0.10] hover:border-amber-400 rounded-xl transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>

                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isRowBusy}
                              onClick={() => handleDelete(item)}
                              className="px-3 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl cursor-pointer"
                            >
                              {isRowBusy ? 'Removing...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-2 text-xs font-semibold text-slate-300 bg-[#19202F] rounded-xl cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            disabled={isRowBusy}
                            aria-label={`Remove ${item.vendorName}`}
                            className="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <form
                      onSubmit={(e) => handleSaveEdit(e, item)}
                      className="space-y-4"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-display text-sm font-bold text-amber-400">
                          Editing {item.vendorName}
                        </h3>
                        <button
                          type="button"
                          onClick={cancelEditing}
                          className="text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                            Vendor Name *
                          </label>
                          <input
                            type="text"
                            required
                            maxLength={SCHEMA_LIMITS.VENDOR_NAME_MAX}
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className={INPUT_CLASS}
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                            Commission Rate (%) *
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            max="100"
                            required
                            value={editComm}
                            onChange={(e) => setEditComm(e.target.value)}
                            className={`${INPUT_CLASS} font-mono text-amber-300 font-bold`}
                          />
                          <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                            {COMMISSION_PRESETS.map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setEditComm(String(preset))}
                                className={`px-2 py-0.5 text-[11px] font-mono font-semibold rounded-md border transition-colors cursor-pointer ${
                                  Number(editComm) === preset
                                    ? 'bg-amber-400 text-zinc-950 border-amber-400'
                                    : 'bg-[#090B10] text-slate-400 border-white/[0.08] hover:text-white'
                                }`}
                              >
                                {preset}%
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                            Showcase / Booth
                          </label>
                          <input
                            type="text"
                            maxLength={SCHEMA_LIMITS.BOOTH_MAX}
                            value={editBooth}
                            onChange={(e) => setEditBooth(e.target.value)}
                            placeholder="Standard pitch"
                            className={INPUT_CLASS}
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                            Contact Info
                          </label>
                          <input
                            type="text"
                            maxLength={SCHEMA_LIMITS.CONTACT_MAX}
                            value={editContact}
                            onChange={(e) => setEditContact(e.target.value)}
                            placeholder="Phone, email, or Instagram handle"
                            className={INPUT_CLASS}
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                            Vendor Statement PIN (4–8 digits, optional)
                          </label>
                          <div className="relative">
                            <input
                              type={showEditPin ? 'text' : 'password'}
                              inputMode="numeric"
                              maxLength={SCHEMA_LIMITS.PIN_MAX}
                              value={editPin}
                              onChange={(e) =>
                                setEditPin(e.target.value.replace(/\D/g, '').slice(0, 8))
                              }
                              placeholder="No PIN set"
                              className={`${INPUT_CLASS} font-mono tracking-widest pr-10`}
                            />
                            <button
                              type="button"
                              onClick={() => setShowEditPin((v) => !v)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                              aria-label={showEditPin ? 'Hide PIN' : 'Show PIN'}
                            >
                              {showEditPin ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-white/[0.08]">
                        {activeWeekMatch ? (
                          <label className="inline-flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={syncEditToWeek}
                              onChange={(e) => setSyncEditToWeek(e.target.checked)}
                              className="w-4 h-4 rounded border-white/20 bg-[#090B10] text-amber-400 focus:ring-amber-400"
                            />
                            <span>
                              Also update name, commission ({editComm || '0'}%), booth &amp; PIN in
                              Week {weekNumber}
                            </span>
                          </label>
                        ) : (
                          <span className="text-xs text-slate-500">
                            Will apply automatically on future weeks loaded from roster.
                          </span>
                        )}

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={cancelEditing}
                            className="px-4 py-2 text-xs font-semibold text-slate-300 bg-[#19202F] hover:bg-[#232D42] rounded-xl cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={isRowBusy}
                            className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-zinc-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-45 rounded-xl transition-colors cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                            <span>{isRowBusy ? 'Saving...' : 'Save Changes'}</span>
                          </button>
                        </div>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
