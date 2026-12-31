import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_ROSTER_SEED,
  DEFAULT_SETTINGS_TEMPLATE,
  PaymentStatus,
  SCHEMA_LIMITS,
  StallSettings,
  VatTreatment,
  VendorLedgerEntry,
  VendorRosterItem,
  WeekLedgerMeta,
} from '../types/ledger';
import {
  getIsoWeek,
  makeSafeDocId,
  makeWeekId,
  sanitizeMoney,
  sanitizePercent,
  sanitizePin,
  sanitizeText,
} from './calculations';
import { db, handleFirestoreError, OperationType } from './firebase';
import { hashVendorPin } from './pinAuth';

/**
 * Looks up a vendor PIN in the non-enumerable hash-keyed pinDirectory.
 */
export async function lookupVendorByPin(
  pin: string
): Promise<{ stallId: string; vendorName: string } | null> {
  const clean = pin.trim();
  if (clean.length < 4) return null;
  const pinHash = hashVendorPin(clean);
  const path = `pinDirectory/${pinHash}`;
  try {
    const snap = await getDoc(doc(db, 'pinDirectory', pinHash));
    if (!snap.exists()) return null;
    const data = snap.data();
    if (typeof data.stallId === 'string' && typeof data.vendorName === 'string') {
      return { stallId: data.stallId, vendorName: data.vendorName };
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Ensures the PIN-keyed stall workspace exists and seeds all 8 permanent vendors once.
 */
export async function ensureStallInitialized(
  stallId: string,
  accessKey: string
): Promise<StallSettings> {
  const stallPath = `stalls/${stallId}`;
  const stallRef = doc(db, 'stalls', stallId);

  try {
    const snap = await getDoc(stallRef);
    const existingData = snap.exists() ? (snap.data() as StallSettings) : null;
    if (existingData && existingData.rosterSeeded) {
      return {
        ...DEFAULT_SETTINGS_TEMPLATE,
        ...existingData,
        stallId,
        accessKey,
      };
    }

    const { year, week } = getIsoWeek();
    const weekId = makeWeekId(year, week);
    const weekRef = doc(db, 'stalls', stallId, 'weeks', weekId);

    const baseSettings: StallSettings = existingData
      ? {
          ...DEFAULT_SETTINGS_TEMPLATE,
          ...existingData,
          stallId,
          accessKey,
        }
      : {
          ...DEFAULT_SETTINGS_TEMPLATE,
          stallId,
          accessKey,
          rosterSeeded: false,
        };

    // Step 1: Create stall workspace document (rosterSeeded=false until seeding succeeds)
    if (!existingData) {
      await setDoc(stallRef, {
        ...baseSettings,
        rosterSeeded: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Step 2: Ensure current Sunday–Saturday week container exists
    const weekSnap = await getDoc(weekRef);
    if (!weekSnap.exists()) {
      await setDoc(weekRef, {
        stallId,
        accessKey,
        year,
        weekNumber: week,
        notes: '',
        vatSavedConfirmed: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Step 3: Seed permanent roster if empty (<= 10 docs per batch)
    const rosterSnap = await getDocs(
      query(collection(db, 'stalls', stallId, 'roster'), where('stallId', '==', stallId), limit(1))
    );
    if (rosterSnap.empty) {
      for (let i = 0; i < DEFAULT_ROSTER_SEED.length; i += 10) {
        const rosterBatch = writeBatch(db);
        DEFAULT_ROSTER_SEED.slice(i, i + 10).forEach((seed, offset) => {
          const index = i + offset;
          const cleanName = sanitizeText(seed.vendorName, SCHEMA_LIMITS.VENDOR_NAME_MAX);
          const cleanBooth = sanitizeText(seed.boothOrSpace, SCHEMA_LIMITS.BOOTH_MAX);
          const cleanPin = sanitizePin(seed.pin);
          const rosterId = makeSafeDocId('ros', cleanName);

          rosterBatch.set(doc(db, 'stalls', stallId, 'roster', rosterId), {
            stallId,
            accessKey,
            vendorName: cleanName,
            boothOrSpace: cleanBooth,
            contactInfo: '',
            defaultCommissionRate: baseSettings.defaultCommissionRate,
            pin: cleanPin,
            sortOrder: index,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
        await rosterBatch.commit();
      }
    }

    // Step 4: Seed current week vendors if empty (<= 10 docs per batch)
    const vendorsSnap = await getDocs(
      query(
        collection(db, 'stalls', stallId, 'weeks', weekId, 'vendors'),
        where('stallId', '==', stallId),
        limit(1)
      )
    );
    if (vendorsSnap.empty) {
      for (let i = 0; i < DEFAULT_ROSTER_SEED.length; i += 10) {
        const vendorBatch = writeBatch(db);
        DEFAULT_ROSTER_SEED.slice(i, i + 10).forEach((seed, offset) => {
          const index = i + offset;
          const cleanName = sanitizeText(seed.vendorName, SCHEMA_LIMITS.VENDOR_NAME_MAX);
          const cleanBooth = sanitizeText(seed.boothOrSpace, SCHEMA_LIMITS.BOOTH_MAX);
          const cleanPin = sanitizePin(seed.pin);
          const vendorId = makeSafeDocId('ven', cleanName);

          vendorBatch.set(doc(db, 'stalls', stallId, 'weeks', weekId, 'vendors', vendorId), {
            stallId,
            accessKey,
            weekId,
            vendorName: cleanName,
            boothOrSpace: cleanBooth,
            contactInfo: '',
            grossSales: 0,
            commissionRate: baseSettings.defaultCommissionRate,
            tradeTakenIn: 0,
            tradeNotes: '',
            cashWithdrawal: 0,
            cashWithdrawalNotes: '',
            otherDeductions: 0,
            deductionNotes: '',
            paymentStatus: 'pending',
            paymentDate: '',
            paymentReference: '',
            notes: '',
            pin: cleanPin,
            sortOrder: index,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
        await vendorBatch.commit();
      }
    }

    // Step 5: Seed vendor PIN lookup hashes (<= 10 docs per batch)
    const pinSeeds = DEFAULT_ROSTER_SEED.filter((s) => sanitizePin(s.pin).length >= 4);
    for (let i = 0; i < pinSeeds.length; i += 10) {
      const pinBatch = writeBatch(db);
      pinSeeds.slice(i, i + 10).forEach((seed) => {
        const cleanName = sanitizeText(seed.vendorName, SCHEMA_LIMITS.VENDOR_NAME_MAX);
        const cleanPin = sanitizePin(seed.pin);
        pinBatch.set(doc(db, 'pinDirectory', hashVendorPin(cleanPin)), {
          stallId,
          accessKey,
          vendorName: cleanName,
          updatedAt: serverTimestamp(),
        });
      });
      await pinBatch.commit();
    }

    // Step 6: Mark workspace seeding complete
    await updateDoc(stallRef, {
      rosterSeeded: true,
      updatedAt: serverTimestamp(),
    });

    return {
      ...baseSettings,
      rosterSeeded: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, stallPath);
  }
}

export function subscribeWorkspace(
  stallId: string,
  onData: (settings: StallSettings) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = `stalls/${stallId}`;
  return onSnapshot(
    doc(db, 'stalls', stallId),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as StallSettings;
        onData({
          ...DEFAULT_SETTINGS_TEMPLATE,
          ...data,
          stallId,
        });
      }
    },
    (error) => {
      console.error(`Firestore subscription error (${path}):`, error);
      onError?.(error);
    }
  );
}

export function subscribeRoster(
  stallId: string,
  onData: (items: VendorRosterItem[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = `stalls/${stallId}/roster`;
  const q = query(
    collection(db, 'stalls', stallId, 'roster'),
    where('stallId', '==', stallId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: VendorRosterItem[] = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<VendorRosterItem, 'id'>),
        }))
        .sort(
          (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.vendorName.localeCompare(b.vendorName)
        );
      onData(items);
    },
    (error) => {
      console.error(`Firestore subscription error (${path}):`, error);
      onError?.(error);
    }
  );
}

export function subscribeSavedWeeks(
  stallId: string,
  onData: (weeks: WeekLedgerMeta[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = `stalls/${stallId}/weeks`;
  const q = query(
    collection(db, 'stalls', stallId, 'weeks'),
    where('stallId', '==', stallId),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const weeks: WeekLedgerMeta[] = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WeekLedgerMeta, 'id'>),
        }))
        .sort((a, b) => b.year - a.year || b.weekNumber - a.weekNumber);
      onData(weeks);
    },
    (error) => {
      console.error(`Firestore subscription error (${path}):`, error);
      onError?.(error);
    }
  );
}

export function subscribeWeekMeta(
  stallId: string,
  year: number,
  weekNumber: number,
  onData: (meta: WeekLedgerMeta) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const weekId = makeWeekId(year, weekNumber);
  const path = `stalls/${stallId}/weeks/${weekId}`;
  return onSnapshot(
    doc(db, 'stalls', stallId, 'weeks', weekId),
    (snap) => {
      if (snap.exists()) {
        onData({
          id: snap.id,
          ...(snap.data() as Omit<WeekLedgerMeta, 'id'>),
        });
      } else {
        onData({
          id: weekId,
          stallId,
          accessKey: '',
          year,
          weekNumber,
          notes: '',
          vatSavedConfirmed: false,
        });
      }
    },
    (error) => {
      console.error(`Firestore subscription error (${path}):`, error);
      onError?.(error);
    }
  );
}

export function subscribeWeekVendors(
  stallId: string,
  year: number,
  weekNumber: number,
  onData: (vendors: VendorLedgerEntry[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const weekId = makeWeekId(year, weekNumber);
  const path = `stalls/${stallId}/weeks/${weekId}/vendors`;
  const q = query(
    collection(db, 'stalls', stallId, 'weeks', weekId, 'vendors'),
    where('stallId', '==', stallId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const entries: VendorLedgerEntry[] = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<VendorLedgerEntry, 'id'>),
        }))
        .sort(
          (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.vendorName.localeCompare(b.vendorName)
        );
      onData(entries);
    },
    (error) => {
      console.error(`Firestore subscription error (${path}):`, error);
      onError?.(error);
    }
  );
}

export async function saveWorkspaceSettings(
  stallId: string,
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
): Promise<void> {
  const path = `stalls/${stallId}`;
  try {
    await updateDoc(doc(db, 'stalls', stallId), {
      stallName: sanitizeText(
        updates.stallName || 'Newtons Collectables',
        SCHEMA_LIMITS.STALL_NAME_MAX
      ),
      ownerName: sanitizeText(updates.ownerName, SCHEMA_LIMITS.OWNER_NAME_MAX),
      contactEmail: sanitizeText(updates.contactEmail, SCHEMA_LIMITS.EMAIL_MAX),
      phone: sanitizeText(updates.phone, SCHEMA_LIMITS.PHONE_MAX),
      payoutDetails: sanitizeText(updates.payoutDetails, SCHEMA_LIMITS.PAYOUT_DETAILS_MAX),
      currency: updates.currency,
      defaultCommissionRate: sanitizePercent(updates.defaultCommissionRate),
      vatRate: sanitizePercent(updates.vatRate),
      vatTreatment: updates.vatTreatment,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveQuickVatSettings(
  stallId: string,
  vatRate: number,
  vatTreatment: VatTreatment
): Promise<void> {
  const path = `stalls/${stallId}`;
  try {
    await updateDoc(doc(db, 'stalls', stallId), {
      vatRate: sanitizePercent(vatRate),
      vatTreatment,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function ensureWeekDocExists(
  stallId: string,
  accessKey: string,
  year: number,
  weekNumber: number
): Promise<void> {
  const weekId = makeWeekId(year, weekNumber);
  const weekRef = doc(db, 'stalls', stallId, 'weeks', weekId);
  const snap = await getDoc(weekRef);
  if (!snap.exists()) {
    await setDoc(weekRef, {
      stallId,
      accessKey,
      year,
      weekNumber,
      notes: '',
      vatSavedConfirmed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function toggleWeekVatSaved(
  stallId: string,
  accessKey: string,
  year: number,
  weekNumber: number,
  nextValue: boolean
): Promise<void> {
  const weekId = makeWeekId(year, weekNumber);
  const path = `stalls/${stallId}/weeks/${weekId}`;
  try {
    const weekRef = doc(db, 'stalls', stallId, 'weeks', weekId);
    const snap = await getDoc(weekRef);
    if (!snap.exists()) {
      await setDoc(weekRef, {
        stallId,
        accessKey,
        year,
        weekNumber,
        notes: '',
        vatSavedConfirmed: nextValue,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(weekRef, {
        vatSavedConfirmed: nextValue,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateWeekNotes(
  stallId: string,
  accessKey: string,
  year: number,
  weekNumber: number,
  notes: string
): Promise<void> {
  const weekId = makeWeekId(year, weekNumber);
  const path = `stalls/${stallId}/weeks/${weekId}`;
  const cleanNotes = sanitizeText(notes, SCHEMA_LIMITS.NOTES_MAX);
  try {
    const weekRef = doc(db, 'stalls', stallId, 'weeks', weekId);
    const snap = await getDoc(weekRef);
    if (!snap.exists()) {
      await setDoc(weekRef, {
        stallId,
        accessKey,
        year,
        weekNumber,
        notes: cleanNotes,
        vatSavedConfirmed: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(weekRef, {
        notes: cleanNotes,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface VendorFormPayload {
  vendorName: string;
  boothOrSpace: string;
  contactInfo: string;
  grossSales: number;
  commissionRate: number;
  tradeTakenIn: number;
  tradeNotes: string;
  cashWithdrawal: number;
  cashWithdrawalNotes: string;
  otherDeductions: number;
  deductionNotes: string;
  paymentStatus: PaymentStatus;
  paymentDate: string;
  paymentReference: string;
  notes: string;
  pin: string;
  sortOrder?: number;
}

export async function addVendorToWeek(
  stallId: string,
  accessKey: string,
  year: number,
  weekNumber: number,
  payload: VendorFormPayload,
  nextSortOrder: number,
  alsoAddToRoster: boolean
): Promise<string> {
  const weekId = makeWeekId(year, weekNumber);
  const vendorId = makeSafeDocId('ven', payload.vendorName);
  const path = `stalls/${stallId}/weeks/${weekId}/vendors/${vendorId}`;

  try {
    const weekRef = doc(db, 'stalls', stallId, 'weeks', weekId);
    const weekSnap = await getDoc(weekRef);
    const batch = writeBatch(db);

    if (!weekSnap.exists()) {
      batch.set(weekRef, {
        stallId,
        accessKey,
        year,
        weekNumber,
        notes: '',
        vatSavedConfirmed: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const cleanName = sanitizeText(payload.vendorName, SCHEMA_LIMITS.VENDOR_NAME_MAX) || 'Vendor';
    const cleanBooth = sanitizeText(payload.boothOrSpace, SCHEMA_LIMITS.BOOTH_MAX);
    const cleanContact = sanitizeText(payload.contactInfo, SCHEMA_LIMITS.CONTACT_MAX);
    const cleanPin = sanitizePin(payload.pin);
    const cleanComm = sanitizePercent(payload.commissionRate);

    batch.set(doc(db, 'stalls', stallId, 'weeks', weekId, 'vendors', vendorId), {
      stallId,
      accessKey,
      weekId,
      vendorName: cleanName,
      boothOrSpace: cleanBooth,
      contactInfo: cleanContact,
      grossSales: sanitizeMoney(payload.grossSales),
      commissionRate: cleanComm,
      tradeTakenIn: sanitizeMoney(payload.tradeTakenIn),
      tradeNotes: sanitizeText(payload.tradeNotes, SCHEMA_LIMITS.TRADE_NOTES_MAX),
      cashWithdrawal: sanitizeMoney(payload.cashWithdrawal),
      cashWithdrawalNotes: sanitizeText(payload.cashWithdrawalNotes, SCHEMA_LIMITS.CASH_NOTES_MAX),
      otherDeductions: sanitizeMoney(payload.otherDeductions),
      deductionNotes: sanitizeText(payload.deductionNotes, SCHEMA_LIMITS.DEDUCTION_NOTES_MAX),
      paymentStatus: payload.paymentStatus,
      paymentDate: sanitizeText(payload.paymentDate, SCHEMA_LIMITS.PAYMENT_DATE_MAX),
      paymentReference: sanitizeText(payload.paymentReference, SCHEMA_LIMITS.PAYMENT_REF_MAX),
      notes: sanitizeText(payload.notes, SCHEMA_LIMITS.NOTES_MAX),
      pin: cleanPin,
      sortOrder: Math.max(0, Math.min(10000, payload.sortOrder ?? nextSortOrder)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (alsoAddToRoster) {
      const rosterId = makeSafeDocId('ros', cleanName);
      batch.set(doc(db, 'stalls', stallId, 'roster', rosterId), {
        stallId,
        accessKey,
        vendorName: cleanName,
        boothOrSpace: cleanBooth,
        contactInfo: cleanContact,
        defaultCommissionRate: cleanComm,
        pin: cleanPin,
        sortOrder: Math.max(0, Math.min(10000, nextSortOrder)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (cleanPin) {
      const pinHash = hashVendorPin(cleanPin);
      batch.set(doc(db, 'pinDirectory', pinHash), {
        stallId,
        accessKey,
        vendorName: cleanName,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return vendorId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateVendorInWeek(
  stallId: string,
  accessKey: string,
  weekId: string,
  vendorId: string,
  updates: Partial<VendorFormPayload>,
  previousPin?: string,
  vendorNameForPin?: string
): Promise<void> {
  const path = `stalls/${stallId}/weeks/${weekId}/vendors/${vendorId}`;
  const clean: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.vendorName !== undefined) {
    clean.vendorName =
      sanitizeText(updates.vendorName, SCHEMA_LIMITS.VENDOR_NAME_MAX) || 'Vendor';
  }
  if (updates.boothOrSpace !== undefined) {
    clean.boothOrSpace = sanitizeText(updates.boothOrSpace, SCHEMA_LIMITS.BOOTH_MAX);
  }
  if (updates.contactInfo !== undefined) {
    clean.contactInfo = sanitizeText(updates.contactInfo, SCHEMA_LIMITS.CONTACT_MAX);
  }
  if (updates.grossSales !== undefined) {
    clean.grossSales = sanitizeMoney(updates.grossSales);
  }
  if (updates.commissionRate !== undefined) {
    clean.commissionRate = sanitizePercent(updates.commissionRate);
  }
  if (updates.tradeTakenIn !== undefined) {
    clean.tradeTakenIn = sanitizeMoney(updates.tradeTakenIn);
  }
  if (updates.tradeNotes !== undefined) {
    clean.tradeNotes = sanitizeText(updates.tradeNotes, SCHEMA_LIMITS.TRADE_NOTES_MAX);
  }
  if (updates.cashWithdrawal !== undefined) {
    clean.cashWithdrawal = sanitizeMoney(updates.cashWithdrawal);
  }
  if (updates.cashWithdrawalNotes !== undefined) {
    clean.cashWithdrawalNotes = sanitizeText(
      updates.cashWithdrawalNotes,
      SCHEMA_LIMITS.CASH_NOTES_MAX
    );
  }
  if (updates.otherDeductions !== undefined) {
    clean.otherDeductions = sanitizeMoney(updates.otherDeductions);
  }
  if (updates.deductionNotes !== undefined) {
    clean.deductionNotes = sanitizeText(updates.deductionNotes, SCHEMA_LIMITS.DEDUCTION_NOTES_MAX);
  }
  if (updates.paymentStatus !== undefined) {
    clean.paymentStatus = updates.paymentStatus;
  }
  if (updates.paymentDate !== undefined) {
    clean.paymentDate = sanitizeText(updates.paymentDate, SCHEMA_LIMITS.PAYMENT_DATE_MAX);
  }
  if (updates.paymentReference !== undefined) {
    clean.paymentReference = sanitizeText(updates.paymentReference, SCHEMA_LIMITS.PAYMENT_REF_MAX);
  }
  if (updates.notes !== undefined) {
    clean.notes = sanitizeText(updates.notes, SCHEMA_LIMITS.NOTES_MAX);
  }
  if (updates.pin !== undefined) {
    clean.pin = sanitizePin(updates.pin);
  }
  if (updates.sortOrder !== undefined) {
    clean.sortOrder = Math.max(0, Math.min(10000, Number(updates.sortOrder) || 0));
  }

  try {
    await updateDoc(doc(db, 'stalls', stallId, 'weeks', weekId, 'vendors', vendorId), clean);

    if (updates.pin !== undefined) {
      const nextPin = sanitizePin(updates.pin);
      const oldPin = sanitizePin(previousPin);
      if (oldPin && oldPin !== nextPin) {
        await deleteDoc(doc(db, 'pinDirectory', hashVendorPin(oldPin))).catch(() => {});
      }
      if (nextPin) {
        const finalName =
          (clean.vendorName as string) || vendorNameForPin || 'Vendor';
        await setDoc(doc(db, 'pinDirectory', hashVendorPin(nextPin)), {
          stallId,
          accessKey,
          vendorName: sanitizeText(finalName, SCHEMA_LIMITS.VENDOR_NAME_MAX),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeVendorFromWeek(
  stallId: string,
  weekId: string,
  vendorId: string
): Promise<void> {
  const path = `stalls/${stallId}/weeks/${weekId}/vendors/${vendorId}`;
  try {
    await deleteDoc(doc(db, 'stalls', stallId, 'weeks', weekId, 'vendors', vendorId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addRosterVendor(
  stallId: string,
  accessKey: string,
  input: {
    vendorName: string;
    boothOrSpace: string;
    contactInfo: string;
    defaultCommissionRate: number;
    pin: string;
  },
  sortOrder: number
): Promise<void> {
  const cleanName = sanitizeText(input.vendorName, SCHEMA_LIMITS.VENDOR_NAME_MAX) || 'Vendor';
  const cleanPin = sanitizePin(input.pin);
  const rosterId = makeSafeDocId('ros', cleanName);
  const path = `stalls/${stallId}/roster/${rosterId}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'stalls', stallId, 'roster', rosterId), {
      stallId,
      accessKey,
      vendorName: cleanName,
      boothOrSpace: sanitizeText(input.boothOrSpace, SCHEMA_LIMITS.BOOTH_MAX),
      contactInfo: sanitizeText(input.contactInfo, SCHEMA_LIMITS.CONTACT_MAX),
      defaultCommissionRate: sanitizePercent(input.defaultCommissionRate),
      pin: cleanPin,
      sortOrder: Math.max(0, Math.min(10000, sortOrder)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (cleanPin) {
      batch.set(doc(db, 'pinDirectory', hashVendorPin(cleanPin)), {
        stallId,
        accessKey,
        vendorName: cleanName,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface RosterVendorUpdateInput {
  vendorName: string;
  boothOrSpace: string;
  contactInfo: string;
  defaultCommissionRate: number;
  pin: string;
}

export async function updateRosterVendor(
  stallId: string,
  accessKey: string,
  rosterId: string,
  updates: RosterVendorUpdateInput,
  options?: {
    previousName?: string;
    previousPin?: string;
    syncToWeek?: {
      weekId: string;
      matchingVendorId: string;
    };
  }
): Promise<void> {
  const path = `stalls/${stallId}/roster/${rosterId}`;
  const cleanName = sanitizeText(updates.vendorName, SCHEMA_LIMITS.VENDOR_NAME_MAX) || 'Vendor';
  const cleanBooth = sanitizeText(updates.boothOrSpace, SCHEMA_LIMITS.BOOTH_MAX);
  const cleanContact = sanitizeText(updates.contactInfo, SCHEMA_LIMITS.CONTACT_MAX);
  const cleanComm = sanitizePercent(updates.defaultCommissionRate);
  const cleanPin = sanitizePin(updates.pin);

  try {
    const batch = writeBatch(db);

    batch.update(doc(db, 'stalls', stallId, 'roster', rosterId), {
      vendorName: cleanName,
      boothOrSpace: cleanBooth,
      contactInfo: cleanContact,
      defaultCommissionRate: cleanComm,
      pin: cleanPin,
      updatedAt: serverTimestamp(),
    });

    if (options?.syncToWeek) {
      batch.update(
        doc(
          db,
          'stalls',
          stallId,
          'weeks',
          options.syncToWeek.weekId,
          'vendors',
          options.syncToWeek.matchingVendorId
        ),
        {
          vendorName: cleanName,
          boothOrSpace: cleanBooth,
          contactInfo: cleanContact,
          commissionRate: cleanComm,
          pin: cleanPin,
          updatedAt: serverTimestamp(),
        }
      );
    }

    const oldPin = sanitizePin(options?.previousPin);
    if (oldPin && oldPin !== cleanPin) {
      batch.delete(doc(db, 'pinDirectory', hashVendorPin(oldPin)));
    }
    if (cleanPin) {
      batch.set(doc(db, 'pinDirectory', hashVendorPin(cleanPin)), {
        stallId,
        accessKey,
        vendorName: cleanName,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeRosterVendor(
  stallId: string,
  rosterId: string,
  existingPin?: string
): Promise<void> {
  const path = `stalls/${stallId}/roster/${rosterId}`;
  try {
    await deleteDoc(doc(db, 'stalls', stallId, 'roster', rosterId));
    const cleanPin = sanitizePin(existingPin);
    if (cleanPin) {
      await deleteDoc(doc(db, 'pinDirectory', hashVendorPin(cleanPin))).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function populateWeekFromRoster(
  stallId: string,
  accessKey: string,
  year: number,
  weekNumber: number,
  roster: VendorRosterItem[],
  defaultCommissionRate: number,
  existingVendorIds: string[] = []
): Promise<number> {
  const weekId = makeWeekId(year, weekNumber);
  const path = `stalls/${stallId}/weeks/${weekId}`;

  try {
    await ensureWeekDocExists(stallId, accessKey, year, weekNumber);

    // Delete existing rows in chunks of <= 10 to stay well under rule read limits
    for (let i = 0; i < existingVendorIds.length; i += 10) {
      const delBatch = writeBatch(db);
      for (const oldId of existingVendorIds.slice(i, i + 10)) {
        delBatch.delete(doc(db, 'stalls', stallId, 'weeks', weekId, 'vendors', oldId));
      }
      await delBatch.commit();
    }

    const sourceList =
      roster.length > 0
        ? roster.map((r, i) => ({
            vendorName: r.vendorName,
            boothOrSpace: r.boothOrSpace,
            contactInfo: r.contactInfo,
            commissionRate: r.defaultCommissionRate,
            pin: r.pin,
            sortOrder: r.sortOrder ?? i,
          }))
        : DEFAULT_ROSTER_SEED.map((s, i) => ({
            vendorName: s.vendorName,
            boothOrSpace: s.boothOrSpace,
            contactInfo: '',
            commissionRate: defaultCommissionRate,
            pin: s.pin,
            sortOrder: i,
          }));

    // Create new vendor entries in chunks of <= 10
    for (let i = 0; i < sourceList.length; i += 10) {
      const addBatch = writeBatch(db);
      sourceList.slice(i, i + 10).forEach((item, offset) => {
        const idx = i + offset;
        const vendorId = makeSafeDocId('ven', item.vendorName);
        addBatch.set(doc(db, 'stalls', stallId, 'weeks', weekId, 'vendors', vendorId), {
          stallId,
          accessKey,
          weekId,
          vendorName: sanitizeText(item.vendorName, SCHEMA_LIMITS.VENDOR_NAME_MAX),
          boothOrSpace: sanitizeText(item.boothOrSpace, SCHEMA_LIMITS.BOOTH_MAX),
          contactInfo: sanitizeText(item.contactInfo, SCHEMA_LIMITS.CONTACT_MAX),
          grossSales: 0,
          commissionRate: sanitizePercent(item.commissionRate),
          tradeTakenIn: 0,
          tradeNotes: '',
          cashWithdrawal: 0,
          cashWithdrawalNotes: '',
          otherDeductions: 0,
          deductionNotes: '',
          paymentStatus: 'pending',
          paymentDate: '',
          paymentReference: '',
          notes: '',
          pin: sanitizePin(item.pin),
          sortOrder: idx,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await addBatch.commit();
    }

    return sourceList.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function rolloverVendorsFromWeek(
  stallId: string,
  accessKey: string,
  targetYear: number,
  targetWeek: number,
  sourceYear: number,
  sourceWeek: number
): Promise<number> {
  const sourceWeekId = makeWeekId(sourceYear, sourceWeek);
  const targetWeekId = makeWeekId(targetYear, targetWeek);
  const sourcePath = `stalls/${stallId}/weeks/${sourceWeekId}/vendors`;

  try {
    const q = query(
      collection(db, 'stalls', stallId, 'weeks', sourceWeekId, 'vendors'),
      where('stallId', '==', stallId),
      limit(100)
    );
    const snap = await getDocs(q);
    if (snap.empty) return 0;

    await ensureWeekDocExists(stallId, accessKey, targetYear, targetWeek);

    const sorted = snap.docs
      .map((d) => d.data() as VendorLedgerEntry)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    for (let i = 0; i < sorted.length; i += 10) {
      const batch = writeBatch(db);
      sorted.slice(i, i + 10).forEach((prev, offset) => {
        const idx = i + offset;
        const vendorId = makeSafeDocId('ven', prev.vendorName);
        batch.set(doc(db, 'stalls', stallId, 'weeks', targetWeekId, 'vendors', vendorId), {
          stallId,
          accessKey,
          weekId: targetWeekId,
          vendorName: sanitizeText(prev.vendorName, SCHEMA_LIMITS.VENDOR_NAME_MAX),
          boothOrSpace: sanitizeText(prev.boothOrSpace, SCHEMA_LIMITS.BOOTH_MAX),
          contactInfo: sanitizeText(prev.contactInfo, SCHEMA_LIMITS.CONTACT_MAX),
          grossSales: 0,
          commissionRate: sanitizePercent(prev.commissionRate),
          tradeTakenIn: 0,
          tradeNotes: '',
          cashWithdrawal: 0,
          cashWithdrawalNotes: '',
          otherDeductions: 0,
          deductionNotes: '',
          paymentStatus: 'pending',
          paymentDate: '',
          paymentReference: '',
          notes: '',
          pin: sanitizePin(prev.pin),
          sortOrder: idx,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }

    return sorted.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, sourcePath);
  }
}

export async function saveVendorPins(
  stallId: string,
  accessKey: string,
  vendorPinsByName: Record<string, string>,
  roster: VendorRosterItem[],
  currentWeekId: string,
  currentWeekVendors: VendorLedgerEntry[]
): Promise<void> {
  const path = `stalls/${stallId}`;
  try {
    const oldPinsToRemove = new Set<string>();
    const newPinEntries = new Map<string, string>();
    const operations: Array<(b: ReturnType<typeof writeBatch>) => void> = [];

    for (const r of roster) {
      const prevPin = sanitizePin(r.pin);
      const nextPin = sanitizePin(vendorPinsByName[r.vendorName]);
      if (prevPin && prevPin !== nextPin) oldPinsToRemove.add(prevPin);
      if (nextPin) newPinEntries.set(nextPin, r.vendorName);
      if (nextPin !== prevPin) {
        operations.push((b) =>
          b.update(doc(db, 'stalls', stallId, 'roster', r.id), {
            pin: nextPin,
            updatedAt: serverTimestamp(),
          })
        );
      }
    }

    for (const v of currentWeekVendors) {
      const prevPin = sanitizePin(v.pin);
      const nextPin = sanitizePin(vendorPinsByName[v.vendorName]);
      if (prevPin && prevPin !== nextPin) oldPinsToRemove.add(prevPin);
      if (nextPin) newPinEntries.set(nextPin, v.vendorName);
      if (nextPin !== prevPin) {
        operations.push((b) =>
          b.update(doc(db, 'stalls', stallId, 'weeks', currentWeekId, 'vendors', v.id), {
            pin: nextPin,
            updatedAt: serverTimestamp(),
          })
        );
      }
    }

    for (const oldPin of oldPinsToRemove) {
      if (!newPinEntries.has(oldPin)) {
        operations.push((b) => b.delete(doc(db, 'pinDirectory', hashVendorPin(oldPin))));
      }
    }

    for (const [pin, name] of newPinEntries.entries()) {
      operations.push((b) =>
        b.set(doc(db, 'pinDirectory', hashVendorPin(pin)), {
          stallId,
          accessKey,
          vendorName: sanitizeText(name, SCHEMA_LIMITS.VENDOR_NAME_MAX),
          updatedAt: serverTimestamp(),
        })
      );
    }

    for (let i = 0; i < operations.length; i += 10) {
      const batch = writeBatch(db);
      for (const applyOp of operations.slice(i, i + 10)) {
        applyOp(batch);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
