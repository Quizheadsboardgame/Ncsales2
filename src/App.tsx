import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { LogOut, Plus, X } from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import {
  addRosterVendor,
  addVendorToWeek,
  ensureWorkspaceInitialized,
  populateWeekFromRoster,
  removeRosterVendor,
  removeVendorFromWeek,
  rolloverVendorsFromWeek,
  saveAllPins,
  saveQuickVatSettings,
  saveWorkspaceSettings,
  subscribeRoster,
  subscribeSavedWeeks,
  subscribeWeekMeta,
  subscribeWeekVendors,
  subscribeWorkspace,
  toggleWeekVatSaved,
  updateVendorInWeek,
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
  StallSettings,
  VatTreatment,
  VendorLedgerEntry,
  VendorRosterItem,
  WeekLedgerMeta,
} from './types/ledger';
import { AuthGate } from './components/AuthGate';
import { WeekSelectorBar } from './components/WeekSelectorBar';
import { SummaryMetrics } from './components/SummaryMetrics';
import { VendorLedgerTable } from './components/VendorLedgerTable';
import { VendorFormModal } from './components/VendorFormModal';
import { VendorStatementModal } from './components/VendorStatementModal';
import { ConsolidatedReportModal } from './components/ConsolidatedReportModal';
import { SettingsAndRosterModal } from './components/SettingsAndRosterModal';
import { VendorKioskView } from './components/VendorKioskView';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [workspaceReady, setWorkspaceReady] = useState(false);

  const initialWeek = useMemo(() => getIsoWeek(), []);
  const [selectedYear, setSelectedYear] = useState(initialWeek.year);
  const [selectedWeek, setSelectedWeek] = useState(initialWeek.week);

  const [settings, setSettings] = useState<StallSettings>({
    ...DEFAULT_SETTINGS_TEMPLATE,
    ownerId: '',
  });
  const [roster, setRoster] = useState<VendorRosterItem[]>([]);
  const [savedWeeks, setSavedWeeks] = useState<WeekLedgerMeta[]>([]);
  const [weekMeta, setWeekMeta] = useState<WeekLedgerMeta>({
    id: makeWeekId(initialWeek.year, initialWeek.week),
    ownerId: '',
    year: initialWeek.year,
    weekNumber: initialWeek.week,
    notes: '',
    vatSavedConfirmed: false,
  });
  const [vendors, setVendors] = useState<VendorLedgerEntry[]>([]);
  const [isLoadingWeek, setIsLoadingWeek] = useState(true);
  const [isActionBusy, setIsActionBusy] = useState(false);

  // Modals & Portal state
  const [portalSession, setPortalSession] = useState<PortalSession>({ mode: 'owner' });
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

  // 1. Auth readiness gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setWorkspaceReady(false);
        setVendors([]);
        setRoster([]);
        setSavedWeeks([]);
        setPortalSession({ mode: 'owner' });
      }
    });
    return unsub;
  }, []);

  // 2. Initialize workspace once on sign-in
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    setWorkspaceReady(false);

    ensureWorkspaceInitialized(user)
      .then((hydrated) => {
        if (!cancelled) {
          setSettings(hydrated);
          setWorkspaceReady(true);
        }
      })
      .catch((err) => {
        console.error('Failed to initialize workspace:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // 3. Subscribe to workspace settings, persistent vendor roster, and saved weeks list
  useEffect(() => {
    if (!authReady || !uid || !workspaceReady) return;
    const unsubSettings = subscribeWorkspace(uid, setSettings);
    const unsubRoster = subscribeRoster(uid, setRoster);
    const unsubWeeks = subscribeSavedWeeks(uid, setSavedWeeks);
    return () => {
      unsubSettings();
      unsubRoster();
      unsubWeeks();
    };
  }, [authReady, uid, workspaceReady]);

  // 4. Subscribe to currently selected week metadata & vendor entries
  useEffect(() => {
    if (!authReady || !uid || !workspaceReady) return;
    setIsLoadingWeek(true);
    const unsubMeta = subscribeWeekMeta(uid, selectedYear, selectedWeek, setWeekMeta);
    const unsubVendors = subscribeWeekVendors(uid, selectedYear, selectedWeek, (entries) => {
      setVendors(entries);
      setIsLoadingWeek(false);
    });
    return () => {
      unsubMeta();
      unsubVendors();
    };
  }, [authReady, uid, workspaceReady, selectedYear, selectedWeek]);

  const summary = useMemo(
    () => calculateWeeklySummary(vendors, settings),
    [vendors, settings]
  );

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Could not complete Google sign-in. Please allow popups and try again.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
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
    if (!uid) return;
    await updateVendorInWeek(uid, currentWeekId, vendorId, patch);
  };

  const handleSaveVendorModal = async (
    payload: VendorFormPayload,
    alsoAddToRoster: boolean
  ) => {
    if (!uid) return;
    if (vendorToEdit) {
      await updateVendorInWeek(uid, currentWeekId, vendorToEdit.id, payload);
      showToast(`Updated "${payload.vendorName}"`);
    } else {
      await addVendorToWeek(
        uid,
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
    if (!uid) return;
    await removeVendorFromWeek(uid, currentWeekId, vendor.id);
    showToast(`Removed "${vendor.vendorName}" from Week ${selectedWeek}`);
  };

  const handleRolloverPrevious = async () => {
    if (!uid) return;
    setIsActionBusy(true);
    try {
      const prev = getAdjacentWeek(selectedYear, selectedWeek, -1);
      const count = await rolloverVendorsFromWeek(
        uid,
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
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleLoadRoster = async () => {
    if (!uid) return;
    setIsActionBusy(true);
    try {
      const count = await populateWeekFromRoster(
        uid,
        selectedYear,
        selectedWeek,
        roster,
        settings.defaultCommissionRate,
        vendors.map((v) => v.id)
      );
      showToast(`Loaded ${count} vendors from your Stall Roster`);
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleToggleVatSaved = async () => {
    if (!uid) return;
    const next = !weekMeta.vatSavedConfirmed;
    await toggleWeekVatSaved(uid, selectedYear, selectedWeek, next);
    showToast(
      next
        ? `Week ${selectedWeek} VAT marked as transferred to reserve pot`
        : `Week ${selectedWeek} VAT marked as pending transfer`
    );
  };

  const handleUpdateVatSettings = async (vatRate: number, vatTreatment: VatTreatment) => {
    if (!uid) return;
    await saveQuickVatSettings(uid, vatRate, vatTreatment);
    showToast(`VAT rate updated to ${vatRate}% (${vatTreatment})`);
  };

  // Loading auth state
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500">Loading ledger...</div>
      </div>
    );
  }

  // Unauthenticated sign-in view
  if (!user) {
    return <AuthGate onSignIn={handleSignIn} isSigningIn={isSigningIn} error={authError} />;
  }

  // Optional Stall-Side Vendor Kiosk Mode
  if (portalSession.mode !== 'owner') {
    return (
      <VendorKioskView
        session={portalSession}
        settings={settings}
        roster={roster}
        vendors={vendors}
        year={selectedYear}
        weekNumber={selectedWeek}
        onSelectWeek={handleSelectWeek}
        onChangeSession={setPortalSession}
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
              onClick={() => setPortalSession({ mode: 'locked' })}
              className="hover:text-slate-900 transition-colors py-5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Vendor Kiosk
            </button>
          </nav>

          {/* Zone 3: Primary Action + Sign Out */}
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
              onClick={handleSignOut}
              title={`Signed in as ${user.email || 'Account'} — Sign out`}
              aria-label="Sign out"
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Strip (visible below md breakpoint) */}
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
          onClick={() => setPortalSession({ mode: 'locked' })}
          className="hover:text-slate-900 whitespace-nowrap shrink-0 py-1"
        >
          Vendor Kiosk
        </button>
      </div>

      {/* Main Content Viewport */}
      <main id="ledger" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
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
          <span>
            {settings.stallName} · Signed in as {user.email}
          </span>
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
          if (!uid) return;
          await saveWorkspaceSettings(uid, updates);
        }}
        onAddRosterVendor={async (input) => {
          if (!uid) return;
          await addRosterVendor(uid, input, roster.length);
        }}
        onRemoveRosterVendor={async (rosterId) => {
          if (!uid) return;
          await removeRosterVendor(uid, rosterId);
        }}
        onResetWeekToRoster={handleLoadRoster}
        onSaveAllPins={async (ownerPin, vendorPins) => {
          if (!uid) return;
          await saveAllPins(uid, ownerPin, vendorPins, roster, currentWeekId, vendors);
        }}
      />
    </div>
  );
}
