import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Plus, X } from 'lucide-react';
import {
  clearSession,
  loadSavedSession,
  saveSession,
  verifyOwnerPin,
} from './lib/pinAuth';
import {
  addRosterVendor,
  addVendorToWeek,
  ensureStallInitialized,
  lookupVendorByPin,
  populateWeekFromRoster,
  removeRosterVendor,
  removeVendorFromWeek,
  rolloverVendorsFromWeek,
  saveQuickVatSettings,
  saveVendorPins,
  saveWorkspaceSettings,
  subscribeRoster,
  subscribeSavedWeeks,
  subscribeWeekMeta,
  subscribeWeekVendors,
  subscribeWorkspace,
  toggleWeekVatSaved,
  updateVendorInWeek,
  updateWeekNotes,
  VendorFormPayload,
} from './lib/firestoreLedger';
import {
  calculateWeeklySummary,
  getAdjacentWeek,
  getIsoWeek,
  makeWeekId,
} from './lib/calculations';
import {
  exportConsolidatedCsv,
  exportConsolidatedPdf,
  exportVendorStatementPdf,
} from './lib/pdfExport';
import {
  DEFAULT_SETTINGS_TEMPLATE,
  PortalSession,
  SCHEMA_LIMITS,
  StallSettings,
  VatTreatment,
  VendorLedgerEntry,
  VendorRosterItem,
  WeekLedgerMeta,
} from './types/ledger';
import { PinLoginGate } from './components/PinLoginGate';
import { WeekSelectorBar } from './components/WeekSelectorBar';
import { SummaryMetrics } from './components/SummaryMetrics';
import { VendorLedgerTable } from './components/VendorLedgerTable';
import { VendorFormModal } from './components/VendorFormModal';
import { VendorStatementModal } from './components/VendorStatementModal';
import { ConsolidatedReportModal } from './components/ConsolidatedReportModal';
import { SettingsAndRosterModal } from './components/SettingsAndRosterModal';
import { VendorKioskView } from './components/VendorKioskView';

export default function App() {
  const [session, setSession] = useState<PortalSession>(
    () => loadSavedSession() ?? { mode: 'locked' }
  );
  const [isVerifyingPin, setIsVerifyingPin] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [workspaceReady, setWorkspaceReady] = useState(false);

  const initialWeek = useMemo(() => getIsoWeek(), []);
  const [selectedYear, setSelectedYear] = useState(initialWeek.year);
  const [selectedWeek, setSelectedWeek] = useState(initialWeek.week);

  const [settings, setSettings] = useState<StallSettings>({
    ...DEFAULT_SETTINGS_TEMPLATE,
    stallId: '',
    accessKey: '',
  });
  const [roster, setRoster] = useState<VendorRosterItem[]>([]);
  const [savedWeeks, setSavedWeeks] = useState<WeekLedgerMeta[]>([]);
  const [weekMeta, setWeekMeta] = useState<WeekLedgerMeta>({
    id: makeWeekId(initialWeek.year, initialWeek.week),
    stallId: '',
    accessKey: '',
    year: initialWeek.year,
    weekNumber: initialWeek.week,
    notes: '',
    vatSavedConfirmed: false,
  });
  const [vendors, setVendors] = useState<VendorLedgerEntry[]>([]);
  const [isLoadingWeek, setIsLoadingWeek] = useState(true);
  const [isActionBusy, setIsActionBusy] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [initAttempt, setInitAttempt] = useState(0);
  const [weekNotesDraft, setWeekNotesDraft] = useState('');
  const weekNotesDraftRef = useRef('');
  const weekMetaNotesRef = useRef('');
  const notesFocusedRef = useRef(false);
  const notesDebounceRef = useRef<number | null>(null);

  // Modals
  const [isVendorModalOpen, setIsVendorModalOpen] = useState(false);
  const [vendorToEdit, setVendorToEdit] = useState<VendorLedgerEntry | null>(null);
  const [statementVendor, setStatementVendor] = useState<VendorLedgerEntry | null>(null);
  const [isVatReportOpen, setIsVatReportOpen] = useState(false);
  const [settingsModalState, setSettingsModalState] = useState<{
    open: boolean;
    tab: 'settings' | 'roster' | 'pins';
  }>({ open: false, tab: 'roster' });

  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  };

  const activeStallId = session.mode === 'locked' ? null : session.stallId;
  const activeAccessKey = session.mode === 'owner' ? session.accessKey : null;

  // 1. Initialize stall workspace on owner unlock (or mark ready for vendor view)
  useEffect(() => {
    if (session.mode === 'locked') {
      setWorkspaceReady(false);
      setVendors([]);
      setRoster([]);
      setSavedWeeks([]);
      return;
    }

    if (session.mode === 'vendor') {
      setWorkspaceReady(true);
      return;
    }

    let cancelled = false;
    setWorkspaceReady(false);
    setSyncError(null);

    ensureStallInitialized(session.stallId, session.accessKey)
      .then((hydrated) => {
        if (!cancelled) {
          setSettings(hydrated);
          setWorkspaceReady(true);
          setSyncError(null);
        }
      })
      .catch((err) => {
        console.error('Failed to initialize stall workspace:', err);
        if (!cancelled) {
          setSyncError(
            'Could not connect to cloud sync. Check your internet connection and retry.'
          );
          setIsLoadingWeek(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [session.mode, activeStallId, activeAccessKey, initAttempt]);

  // 2. Real-time Firestore subscriptions across all devices
  useEffect(() => {
    if (!activeStallId || !workspaceReady) return;
    const handleSubError = () => {
      setSyncError('Cloud sync interrupted. Check your internet connection and retry.');
    };
    const unsubSettings = subscribeWorkspace(activeStallId, setSettings, handleSubError);
    const unsubRoster =
      session.mode === 'owner'
        ? subscribeRoster(activeStallId, setRoster, handleSubError)
        : () => {};
    const unsubWeeks =
      session.mode === 'owner'
        ? subscribeSavedWeeks(activeStallId, setSavedWeeks, handleSubError)
        : () => {};
    return () => {
      unsubSettings();
      unsubRoster();
      unsubWeeks();
    };
  }, [activeStallId, workspaceReady, session.mode]);

  // 3. Subscribe to active Sunday–Saturday week metadata & vendors
  useEffect(() => {
    if (!activeStallId || !workspaceReady) return;
    setIsLoadingWeek(true);
    const handleSubError = () => {
      setSyncError('Cloud sync interrupted while loading this week. Check your connection.');
      setIsLoadingWeek(false);
    };
    const unsubMeta = subscribeWeekMeta(
      activeStallId,
      selectedYear,
      selectedWeek,
      (meta) => {
        setWeekMeta(meta);
        weekMetaNotesRef.current = meta.notes || '';
        if (!notesFocusedRef.current) {
          weekNotesDraftRef.current = meta.notes || '';
          setWeekNotesDraft(meta.notes || '');
        }
      },
      handleSubError
    );
    const unsubVendors = subscribeWeekVendors(
      activeStallId,
      selectedYear,
      selectedWeek,
      (entries) => {
        setVendors(entries);
        setIsLoadingWeek(false);
      },
      handleSubError
    );
    return () => {
      if (notesDebounceRef.current) {
        window.clearTimeout(notesDebounceRef.current);
        notesDebounceRef.current = null;
        if (
          session.mode === 'owner' &&
          weekNotesDraftRef.current !== weekMetaNotesRef.current
        ) {
          updateWeekNotes(
            session.stallId,
            session.accessKey,
            selectedYear,
            selectedWeek,
            weekNotesDraftRef.current
          ).catch((err) => console.error('Failed to flush week notes:', err));
        }
      }
      unsubMeta();
      unsubVendors();
    };
  }, [activeStallId, workspaceReady, selectedYear, selectedWeek, session]);

  const summary = useMemo(
    () => calculateWeeklySummary(vendors, settings),
    [vendors, settings]
  );

  const handleUnlockWithPin = async (enteredPin: string): Promise<boolean> => {
    setIsVerifyingPin(true);
    setPinError(null);
    try {
      const ownerMatch = verifyOwnerPin(enteredPin);
      if (ownerMatch) {
        const nextSession: PortalSession = {
          mode: 'owner',
          stallId: ownerMatch.stallId,
          accessKey: ownerMatch.accessKey,
        };
        saveSession(nextSession);
        setSession(nextSession);
        return true;
      }

      const vendorMatch = await lookupVendorByPin(enteredPin);
      if (vendorMatch) {
        const nextSession: PortalSession = {
          mode: 'vendor',
          stallId: vendorMatch.stallId,
          vendorName: vendorMatch.vendorName,
        };
        saveSession(nextSession);
        setSession(nextSession);
        return true;
      }

      setPinError('Incorrect PIN. Please try again.');
      return false;
    } catch {
      setPinError('Could not verify PIN right now. Check your connection and try again.');
      return false;
    } finally {
      setIsVerifyingPin(false);
    }
  };

  const handleLock = () => {
    clearSession();
    setSession({ mode: 'locked' });
    setPinError(null);
  };

  const handleSelectWeek = (year: number, weekNumber: number) => {
    setSelectedYear(year);
    setSelectedWeek(weekNumber);
  };

  const currentWeekId = makeWeekId(selectedYear, selectedWeek);

  const handleQuickUpdate = async (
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
  ) => {
    if (session.mode !== 'owner') return;
    try {
      await updateVendorInWeek(session.stallId, session.accessKey, currentWeekId, vendorId, patch);
      setSyncError(null);
    } catch (err) {
      console.error('Failed to save vendor change:', err);
      setSyncError('Could not save your latest edit to the cloud. Check your connection and retry.');
    }
  };

  const handleSaveVendorModal = async (
    payload: VendorFormPayload,
    alsoAddToRoster: boolean
  ) => {
    if (session.mode !== 'owner') return;
    if (vendorToEdit) {
      await updateVendorInWeek(
        session.stallId,
        session.accessKey,
        currentWeekId,
        vendorToEdit.id,
        payload,
        vendorToEdit.pin,
        vendorToEdit.vendorName
      );
      showToast(`Updated "${payload.vendorName}"`);
    } else {
      await addVendorToWeek(
        session.stallId,
        session.accessKey,
        selectedYear,
        selectedWeek,
        payload,
        vendors.length,
        alsoAddToRoster
      );
      showToast(
        alsoAddToRoster
          ? `Added "${payload.vendorName}" to Week ${selectedWeek} & Stall Roster`
          : `Added "${payload.vendorName}" to Week ${selectedWeek}`
      );
    }
  };

  const handleDeleteVendor = async (vendor: VendorLedgerEntry) => {
    if (session.mode !== 'owner') return;
    try {
      await removeVendorFromWeek(session.stallId, currentWeekId, vendor.id);
      showToast(`Removed "${vendor.vendorName}" from Week ${selectedWeek}`);
    } catch (err) {
      console.error('Failed to delete vendor:', err);
      setSyncError('Could not remove vendor right now. Please check your connection.');
    }
  };

  const handleRolloverPrevious = async () => {
    if (session.mode !== 'owner') return;
    setIsActionBusy(true);
    try {
      const prev = getAdjacentWeek(selectedYear, selectedWeek, -1);
      const count = await rolloverVendorsFromWeek(
        session.stallId,
        session.accessKey,
        selectedYear,
        selectedWeek,
        prev.year,
        prev.week
      );
      if (count > 0) {
        showToast(`Rolled over ${count} vendors from Week ${prev.week}`);
      } else {
        showToast(`Week ${prev.week} has no vendors to roll over.`);
      }
    } catch (err) {
      console.error('Failed to roll over vendors:', err);
      setSyncError('Could not copy vendors from the previous week. Please try again.');
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleLoadRoster = async () => {
    if (session.mode !== 'owner') return;
    setIsActionBusy(true);
    try {
      const count = await populateWeekFromRoster(
        session.stallId,
        session.accessKey,
        selectedYear,
        selectedWeek,
        roster,
        settings.defaultCommissionRate,
        vendors.map((v) => v.id)
      );
      showToast(`Loaded ${count} vendors from your Stall Roster`);
    } catch (err) {
      console.error('Failed to load stall roster:', err);
      setSyncError('Could not load the stall roster right now. Please try again.');
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleToggleVatSaved = async () => {
    if (session.mode !== 'owner') return;
    const next = !weekMeta.vatSavedConfirmed;
    try {
      await toggleWeekVatSaved(
        session.stallId,
        session.accessKey,
        selectedYear,
        selectedWeek,
        next
      );
      showToast(
        next
          ? `Week ${selectedWeek} VAT marked as transferred to reserve pot`
          : `Week ${selectedWeek} VAT marked as pending transfer`
      );
    } catch (err) {
      console.error('Failed to update VAT status:', err);
      setSyncError('Could not update VAT reserve status. Check your connection.');
    }
  };

  const handleUpdateVatSettings = async (vatRate: number, vatTreatment: VatTreatment) => {
    if (session.mode !== 'owner') return;
    try {
      await saveQuickVatSettings(session.stallId, vatRate, vatTreatment);
      showToast(`VAT rate updated to ${vatRate}% (${vatTreatment})`);
    } catch (err) {
      console.error('Failed to update VAT settings:', err);
      setSyncError('Could not save VAT rate changes. Check your connection.');
    }
  };

  // Locked PIN Login Gate
  if (session.mode === 'locked') {
    return (
      <PinLoginGate
        onUnlockWithPin={handleUnlockWithPin}
        isChecking={isVerifyingPin}
        error={pinError}
        onClearError={() => setPinError(null)}
      />
    );
  }

  // Private Vendor Statement Portal
  if (session.mode === 'vendor') {
    return (
      <VendorKioskView
        vendorName={session.vendorName}
        settings={settings}
        vendors={vendors}
        year={selectedYear}
        weekNumber={selectedWeek}
        onSelectWeek={handleSelectWeek}
        onLock={handleLock}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#ledger"
            onClick={(e) => {
              e.preventDefault();
              setIsVatReportOpen(false);
              setSettingsModalState((prev) => ({ ...prev, open: false }));
            }}
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 truncate max-w-[200px] sm:max-w-[280px]"
          >
            {settings.stallName}
          </a>

          {/* Zone 2: Clean Single-Line Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <button
              type="button"
              onClick={() => {
                setIsVatReportOpen(false);
                setSettingsModalState((prev) => ({ ...prev, open: false }));
              }}
              className="text-slate-900 font-semibold border-b-2 border-slate-900 py-5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Weekly Ledger
            </button>
            <button
              type="button"
              onClick={() => setIsVatReportOpen(true)}
              className="hover:text-slate-900 transition-colors py-5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              VAT Report
            </button>
            <button
              type="button"
              onClick={() => setSettingsModalState({ open: true, tab: 'roster' })}
              className="hover:text-slate-900 transition-colors py-5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Vendor Roster
            </button>
            <button
              type="button"
              onClick={() => setSettingsModalState({ open: true, tab: 'settings' })}
              className="hover:text-slate-900 transition-colors py-5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Settings
            </button>
            <button
              type="button"
              onClick={() => setSettingsModalState({ open: true, tab: 'pins' })}
              className="hover:text-slate-900 transition-colors py-5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Vendor PINs
            </button>
          </nav>

          {/* Zone 3: Primary Action + Lock */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setVendorToEdit(null);
                setIsVendorModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Vendor</span>
            </button>
            <button
              type="button"
              onClick={handleLock}
              title="Lock ledger"
              aria-label="Lock ledger"
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <Lock className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Strip */}
      <div className="md:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium text-slate-600">
        <button
          type="button"
          onClick={() => setIsVatReportOpen(true)}
          className="hover:text-slate-900 whitespace-nowrap shrink-0 py-1"
        >
          VAT Report
        </button>
        <button
          type="button"
          onClick={() => setSettingsModalState({ open: true, tab: 'roster' })}
          className="hover:text-slate-900 whitespace-nowrap shrink-0 py-1"
        >
          Vendor Roster
        </button>
        <button
          type="button"
          onClick={() => setSettingsModalState({ open: true, tab: 'settings' })}
          className="hover:text-slate-900 whitespace-nowrap shrink-0 py-1"
        >
          Settings
        </button>
        <button
          type="button"
          onClick={() => setSettingsModalState({ open: true, tab: 'pins' })}
          className="hover:text-slate-900 whitespace-nowrap shrink-0 py-1"
        >
          Vendor PINs
        </button>
      </div>

      {/* Main Content Viewport */}
      <main id="ledger" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {syncError && (
          <div
            role="alert"
            className="mb-5 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium px-4 py-3 rounded-lg flex items-center justify-between gap-4"
          >
            <span>{syncError}</span>
            <button
              type="button"
              onClick={() => setInitAttempt((n) => n + 1)}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-md whitespace-nowrap cursor-pointer"
            >
              Retry Sync
            </button>
          </div>
        )}

        {toast && (
          <div
            role="status"
            className="mb-5 bg-slate-900 text-white text-xs font-medium px-4 py-3 rounded-lg flex items-center justify-between gap-4"
          >
            <span>{toast}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <WeekSelectorBar
          year={selectedYear}
          weekNumber={selectedWeek}
          vendorCount={vendors.length}
          savedWeeks={savedWeeks}
          onSelectWeek={handleSelectWeek}
          onRolloverPrevious={handleRolloverPrevious}
          onLoadRoster={handleLoadRoster}
          isBusy={isActionBusy}
        />

        <SummaryMetrics
          summary={summary}
          settings={settings}
          vatSavedConfirmed={weekMeta.vatSavedConfirmed}
          onToggleVatSaved={handleToggleVatSaved}
          onOpenVatReport={() => setIsVatReportOpen(true)}
        />

        <VendorLedgerTable
          year={selectedYear}
          weekNumber={selectedWeek}
          vendors={vendors}
          summary={summary}
          settings={settings}
          isLoading={isLoadingWeek || !workspaceReady}
          onQuickUpdate={handleQuickUpdate}
          onEditVendor={(v) => {
            setVendorToEdit(v);
            setIsVendorModalOpen(true);
          }}
          onDeleteVendor={handleDeleteVendor}
          onPreviewStatement={(v) => setStatementVendor(v)}
          onDownloadVendorPdf={(v) =>
            exportVendorStatementPdf(v, selectedYear, selectedWeek, settings)
          }
          onExportConsolidatedPdf={() =>
            exportConsolidatedPdf(
              selectedYear,
              selectedWeek,
              vendors,
              settings,
              weekMeta.vatSavedConfirmed
            )
          }
          onExportCsv={() =>
            exportConsolidatedCsv(selectedYear, selectedWeek, vendors, settings)
          }
          onAddVendor={() => {
            setVendorToEdit(null);
            setIsVendorModalOpen(true);
          }}
          onLoadRoster={handleLoadRoster}
        />

        {/* Synced Weekly Stall Notes */}
        <section className="mt-6 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <label htmlFor="weekly-stall-notes" className="text-xs font-bold text-slate-900">
              Week {selectedWeek} Stall Notes (Synced Across Devices)
            </label>
            <span className="text-[11px] text-slate-400">Auto-saves</span>
          </div>
          <textarea
            id="weekly-stall-notes"
            rows={2}
            maxLength={SCHEMA_LIMITS.NOTES_MAX}
            value={weekNotesDraft}
            placeholder="Record till float, event venue notes, or settlement reminders for this week..."
            onFocus={() => {
              notesFocusedRef.current = true;
            }}
            onChange={(e) => {
              const nextText = e.target.value;
              weekNotesDraftRef.current = nextText;
              setWeekNotesDraft(nextText);
              if (notesDebounceRef.current) window.clearTimeout(notesDebounceRef.current);
              notesDebounceRef.current = window.setTimeout(() => {
                notesDebounceRef.current = null;
                if (session.mode === 'owner') {
                  updateWeekNotes(
                    session.stallId,
                    session.accessKey,
                    selectedYear,
                    selectedWeek,
                    nextText
                  ).catch((err) => {
                    console.error('Failed to sync week notes:', err);
                    setSyncError('Could not save weekly notes to the cloud.');
                  });
                }
              }, 800);
            }}
            onBlur={() => {
              notesFocusedRef.current = false;
              if (notesDebounceRef.current) {
                window.clearTimeout(notesDebounceRef.current);
                notesDebounceRef.current = null;
              }
              if (session.mode === 'owner' && weekNotesDraftRef.current !== weekMetaNotesRef.current) {
                updateWeekNotes(
                  session.stallId,
                  session.accessKey,
                  selectedYear,
                  selectedWeek,
                  weekNotesDraftRef.current
                ).catch((err) => {
                  console.error('Failed to sync week notes:', err);
                  setSyncError('Could not save weekly notes to the cloud.');
                });
              }
            }}
            className="w-full px-3 py-2 text-xs text-slate-800 bg-slate-50 focus:bg-white border border-slate-200 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/25 rounded-lg transition-colors"
          />
        </section>

        {/* Accounting Reference Notes */}
        <section className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-bold text-slate-900">
              1. Commission & Stall Cash Revenue
            </h3>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              Your commission rate is automatically deducted from each vendor&apos;s gross sales to
              represent your stall service revenue for showcases, till handling, and event footfall.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-bold text-slate-900">
              2. Trade-Ins & Cash Deductions
            </h3>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              Trade-ins are recorded as stock income and deducted from the vendor&apos;s final
              payout alongside cash withdrawals:{' '}
              <span className="font-mono text-slate-800">
                Payout = (Sales − Comm) − Trade − Cash Out
              </span>
              .
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-bold text-slate-900">
              3. VAT Reserve (Commission Only)
            </h3>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              VAT ({settings.vatRate}% {settings.vatTreatment}) is calculated strictly on your
              commission service fee—never on full vendor sales proceeds—so you know the exact tax
              pot transfer each week.
            </p>
          </div>
        </section>
      </main>

      <footer className="bg-white border-t border-slate-200 py-4 mt-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>{settings.stallName} · Sunday–Saturday Weekly Ledger</span>
          <span>Real-time cloud sync enabled across mobile, tablet, and desktop</span>
        </div>
      </footer>

      {/* Modals */}
      <VendorFormModal
        isOpen={isVendorModalOpen}
        onClose={() => {
          setIsVendorModalOpen(false);
          setVendorToEdit(null);
        }}
        vendorToEdit={vendorToEdit}
        settings={settings}
        weekNumber={selectedWeek}
        onSave={handleSaveVendorModal}
      />

      <VendorStatementModal
        isOpen={!!statementVendor}
        onClose={() => setStatementVendor(null)}
        vendor={statementVendor}
        year={selectedYear}
        weekNumber={selectedWeek}
        settings={settings}
      />

      <ConsolidatedReportModal
        isOpen={isVatReportOpen}
        onClose={() => setIsVatReportOpen(false)}
        year={selectedYear}
        weekNumber={selectedWeek}
        vendors={vendors}
        settings={settings}
        vatSavedConfirmed={weekMeta.vatSavedConfirmed}
        onToggleVatSaved={handleToggleVatSaved}
        onUpdateVatSettings={handleUpdateVatSettings}
      />

      <SettingsAndRosterModal
        isOpen={settingsModalState.open}
        initialTab={settingsModalState.tab}
        onClose={() => setSettingsModalState((prev) => ({ ...prev, open: false }))}
        settings={settings}
        roster={roster}
        currentWeekVendors={vendors}
        weekNumber={selectedWeek}
        onSaveSettings={async (updates) => {
          await saveWorkspaceSettings(session.stallId, updates);
        }}
        onAddRosterVendor={async (input) => {
          await addRosterVendor(session.stallId, session.accessKey, input, roster.length);
        }}
        onRemoveRosterVendor={async (rosterId, _name, existingPin) => {
          await removeRosterVendor(session.stallId, rosterId, existingPin);
        }}
        onResetWeekToRoster={handleLoadRoster}
        onSaveVendorPins={async (vendorPins) => {
          await saveVendorPins(
            session.stallId,
            session.accessKey,
            vendorPins,
            roster,
            currentWeekId,
            vendors
          );
        }}
      />
    </div>
  );
}
