import { User } from 'firebase/auth';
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
  sanitizeOwnerPin,
  sanitizePercent,
  sanitizePin,
  sanitizeText,
} from './calculations';
import { db, handleFirestoreError, OperationType } from './firebase';

/**
 * Ensures the authenticated user has a workspace document and initial default vendor roster
 * (seeded once via `rosterSeeded` sentinel). Returns the hydrated StallSettings.
 */
export async function ensureWorkspaceInitialized(user: User): Promise<StallSettings> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data() as StallSettings;
      const hydrated: StallSettings = {
        ...DEFAULT_SETTINGS_TEMPLATE,
        ...data,
        ownerId: uid,
      };

      const migrationKey = `nc_perm_ollie_issac_v1_${uid}`;
      let alreadyMigrated = false;
      try {
        alreadyMigrated = localStorage.getItem(migrationKey) === '1';
      } catch {
        alreadyMigrated = false;
      }

      if (!alreadyMigrated) {
        const addedPermanent = DEFAULT_ROSTER_SEED.filter(
          (s) => s.vendorName === 'Ollie' || s.vendorName === 'Issac'
        );
        const rosterSnap = await getDocs(
          query(collection(db, 'users', uid, 'roster'), where('ownerId', '==', uid), limit(100))
        );
        const existingRosterNames = new Set(
          rosterSnap.docs.map((d) => String(d.data().vendorName || '').trim().toLowerCase())
        );

        const { year, week } = getIsoWeek();
        const weekId = makeWeekId(year, week);
        const weekRef = doc(db, 'users', uid, 'weeks', weekId);
        const weekSnap = await getDoc(weekRef);
        const weekVendorsSnap = weekSnap.exists()
          ? await getDocs(
              query(
                collection(db, 'users', uid, 'weeks', weekId, 'vendors'),
                where('ownerId', '==', uid),
                limit(100)
              )
            )
          : null;
        const existingWeekNames = new Set(
          (weekVendorsSnap?.docs || []).map((d) =>
            String(d.data().vendorName || '').trim().toLowerCase()
          )
        );

        const batch = writeBatch(db);
        let hasWrites = false;
        let nextRosterOrder = rosterSnap.size;
        let nextWeekOrder = weekVendorsSnap ? weekVendorsSnap.size : 0;

        for (const seed of addedPermanent) {
          const lower = seed.vendorName.toLowerCase();
          if (!existingRosterNames.has(lower)) {
            const rosterId = makeSafeDocId('ros', seed.vendorName);
            batch.set(doc(db, 'users', uid, 'roster', rosterId), {
              ownerId: uid,
              vendorName: sanitizeText(seed.vendorName, SCHEMA_LIMITS.VENDOR_NAME_MAX),
              boothOrSpace: sanitizeText(seed.boothOrSpace, SCHEMA_LIMITS.BOOTH_MAX),
              contactInfo: '',
              defaultCommissionRate: hydrated.defaultCommissionRate,
              pin: sanitizePin(seed.pin),
              sortOrder: nextRosterOrder++,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            hasWrites = true;
          }

          if (weekSnap.exists() && !existingWeekNames.has(lower)) {
            const vendorId = makeSafeDocId('ven', seed.vendorName);
            batch.set(doc(db, 'users', uid, 'weeks', weekId, 'vendors', vendorId), {
              ownerId: uid,
              weekId,
              vendorName: sanitizeText(seed.vendorName, SCHEMA_LIMITS.VENDOR_NAME_MAX),
              boothOrSpace: sanitizeText(seed.boothOrSpace, SCHEMA_LIMITS.BOOTH_MAX),
              contactInfo: '',
              grossSales: 0,
              commissionRate: hydrated.defaultCommissionRate,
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
              pin: sanitizePin(seed.pin),
              sortOrder: nextWeekOrder++,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            hasWrites = true;
          }
        }

        if (hasWrites) {
          await batch.commit();
        }
        try {
          localStorage.setItem(migrationKey, '1');
        } catch {
          // ignore storage quota restrictions
        }
      }

      return hydrated;
    }

    const { year, week } = getIsoWeek();
    const weekId = makeWeekId(year, week);
    const weekRef = doc(db, 'users', uid, 'weeks', weekId);

    const initialSettings: StallSettings = {
      ...DEFAULT_SETTINGS_TEMPLATE,
      ownerId: uid,
      ownerName: sanitizeText(user.displayName || 'Stall Manager', SCHEMA_LIMITS.OWNER_NAME_MAX),
      contactEmail: sanitizeText(
        user.email || DEFAULT_SETTINGS_TEMPLATE.contactEmail,
        SCHEMA_LIMITS.EMAIL_MAX
      ),
      rosterSeeded: true,
    };

    const batch = writeBatch(db);
    batch.set(userRef, {
      ...initialSettings,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(weekRef, {
      ownerId: uid,
      year,
      weekNumber: week,
      notes: '',
      vatSavedConfirmed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    DEFAULT_ROSTER_SEED.forEach((seed, index) => {
      const rosterId = makeSafeDocId('ros', seed.vendorName);
      const rosterRef = doc(db, 'users', uid, 'roster', rosterId);
      batch.set(rosterRef, {
        ownerId: uid,
        vendorName: sanitizeText(seed.vendorName, SCHEMA_LIMITS.VENDOR_NAME_MAX),
        boothOrSpace: sanitizeText(seed.boothOrSpace, SCHEMA_LIMITS.BOOTH_MAX),
        contactInfo: '',
        defaultCommissionRate: initialSettings.defaultCommissionRate,
        pin: sanitizePin(seed.pin),
        sortOrder: index,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const vendorId = makeSafeDocId('ven', seed.vendorName);
      const vendorRef = doc(db, 'users', uid, 'weeks', weekId, 'vendors', vendorId);
      batch.set(vendorRef, {
        ownerId: uid,
        weekId,
        vendorName: sanitizeText(seed.vendorName, SCHEMA_LIMITS.VENDOR_NAME_MAX),
        boothOrSpace: sanitizeText(seed.boothOrSpace, SCHEMA_LIMITS.BOOTH_MAX),
        contactInfo: '',
        grossSales: 0,
        commissionRate: initialSettings.defaultCommissionRate,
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
        pin: sanitizePin(seed.pin),
        sortOrder: index,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
    return initialSettings;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export function subscribeWorkspace(
  uid: string,
  onData: (settings: StallSettings) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (snap.exists()) {
        onData({
          ...DEFAULT_SETTINGS_TEMPLATE,
          ...(snap.data() as StallSettings),
          ownerId: uid,
        });
      }
    },
    (error) => handleFirestoreError(error, OperationType.GET, path)
  );
}

export function subscribeRoster(
  uid: string,
  onData: (items: VendorRosterItem[]) => void
): Unsubscribe {
  const path = `users/${uid}/roster`;
  const q = query(
    collection(db, 'users', uid, 'roster'),
    where('ownerId', '==', uid),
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
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.vendorName.localeCompare(b.vendorName));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeSavedWeeks(
  uid: string,
  onData: (weeks: WeekLedgerMeta[]) => void
): Unsubscribe {
  const path = `users/${uid}/weeks`;
  const q = query(
    collection(db, 'users', uid, 'weeks'),
    where('ownerId', '==', uid),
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
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeWeekMeta(
  uid: string,
  year: number,
  weekNumber: number,
  onData: (meta: WeekLedgerMeta) => void
): Unsubscribe {
  const weekId = makeWeekId(year, weekNumber);
  const path = `users/${uid}/weeks/${weekId}`;
  return onSnapshot(
    doc(db, 'users', uid, 'weeks', weekId),
    (snap) => {
      if (snap.exists()) {
        onData({
          id: snap.id,
          ...(snap.data() as Omit<WeekLedgerMeta, 'id'>),
        });
      } else {
        onData({
          id: weekId,
          ownerId: uid,
          year,
          weekNumber,
          notes: '',
          vatSavedConfirmed: false,
        });
      }
    },
    (error) => handleFirestoreError(error, OperationType.GET, path)
  );
}

export function subscribeWeekVendors(
  uid: string,
  year: number,
  weekNumber: number,
  onData: (vendors: VendorLedgerEntry[]) => void
): Unsubscribe {
  const weekId = makeWeekId(year, weekNumber);
  const path = `users/${uid}/weeks/${weekId}/vendors`;
  const q = query(
    collection(db, 'users', uid, 'weeks', weekId, 'vendors'),
    where('ownerId', '==', uid),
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
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.vendorName.localeCompare(b.vendorName));
      onData(entries);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function saveWorkspaceSettings(
  uid: string,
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
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      stallName: sanitizeText(updates.stallName || 'Newtons Collectables', SCHEMA_LIMITS.STALL_NAME_MAX),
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
  uid: string,
  vatRate: number,
  vatTreatment: VatTreatment
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      vatRate: sanitizePercent(vatRate),
      vatTreatment,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveOwnerPin(uid: string, ownerPin: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ownerPin: sanitizeOwnerPin(ownerPin),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function ensureWeekDocExists(
  uid: string,
  year: number,
  weekNumber: number
): Promise<void> {
  const weekId = makeWeekId(year, weekNumber);
  const weekRef = doc(db, 'users', uid, 'weeks', weekId);
  const snap = await getDoc(weekRef);
  if (!snap.exists()) {
    await setDoc(weekRef, {
      ownerId: uid,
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
  uid: string,
  year: number,
  weekNumber: number,
  nextValue: boolean
): Promise<void> {
  const weekId = makeWeekId(year, weekNumber);
  const path = `users/${uid}/weeks/${weekId}`;
  try {
    const weekRef = doc(db, 'users', uid, 'weeks', weekId);
    const snap = await getDoc(weekRef);
    if (!snap.exists()) {
      await setDoc(weekRef, {
        ownerId: uid,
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
  uid: string,
  year: number,
  weekNumber: number,
  payload: VendorFormPayload,
  nextSortOrder: number,
  alsoAddToRoster: boolean
): Promise<string> {
  const weekId = makeWeekId(year, weekNumber);
  const vendorId = makeSafeDocId('ven', payload.vendorName);
  const path = `users/${uid}/weeks/${weekId}/vendors/${vendorId}`;

  try {
    const weekRef = doc(db, 'users', uid, 'weeks', weekId);
    const weekSnap = await getDoc(weekRef);
    const batch = writeBatch(db);

    if (!weekSnap.exists()) {
      batch.set(weekRef, {
        ownerId: uid,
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

    const vendorRef = doc(db, 'users', uid, 'weeks', weekId, 'vendors', vendorId);
    batch.set(vendorRef, {
      ownerId: uid,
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
      const rosterRef = doc(db, 'users', uid, 'roster', rosterId);
      batch.set(rosterRef, {
        ownerId: uid,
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

    await batch.commit();
    return vendorId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateVendorInWeek(
  uid: string,
  weekId: string,
  vendorId: string,
  updates: Partial<VendorFormPayload>
): Promise<void> {
  const path = `users/${uid}/weeks/${weekId}/vendors/${vendorId}`;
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
    await updateDoc(doc(db, 'users', uid, 'weeks', weekId, 'vendors', vendorId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeVendorFromWeek(
  uid: string,
  weekId: string,
  vendorId: string
): Promise<void> {
  const path = `users/${uid}/weeks/${weekId}/vendors/${vendorId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'weeks', weekId, 'vendors', vendorId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addRosterVendor(
  uid: string,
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
  const rosterId = makeSafeDocId('ros', cleanName);
  const path = `users/${uid}/roster/${rosterId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'roster', rosterId), {
      ownerId: uid,
      vendorName: cleanName,
      boothOrSpace: sanitizeText(input.boothOrSpace, SCHEMA_LIMITS.BOOTH_MAX),
      contactInfo: sanitizeText(input.contactInfo, SCHEMA_LIMITS.CONTACT_MAX),
      defaultCommissionRate: sanitizePercent(input.defaultCommissionRate),
      pin: sanitizePin(input.pin),
      sortOrder: Math.max(0, Math.min(10000, sortOrder)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRosterVendorPin(
  uid: string,
  rosterId: string,
  pin: string
): Promise<void> {
  const path = `users/${uid}/roster/${rosterId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'roster', rosterId), {
      pin: sanitizePin(pin),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeRosterVendor(uid: string, rosterId: string): Promise<void> {
  const path = `users/${uid}/roster/${rosterId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'roster', rosterId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Populates a target week with all vendors from the persistent stall roster (or default 6 if roster is empty).
 */
export async function populateWeekFromRoster(
  uid: string,
  year: number,
  weekNumber: number,
  roster: VendorRosterItem[],
  defaultCommissionRate: number,
  existingVendorIds: string[] = []
): Promise<number> {
  const weekId = makeWeekId(year, weekNumber);
  const path = `users/${uid}/weeks/${weekId}`;

  try {
    await ensureWeekDocExists(uid, year, weekNumber);
    const batch = writeBatch(db);

    for (const oldId of existingVendorIds) {
      batch.delete(doc(db, 'users', uid, 'weeks', weekId, 'vendors', oldId));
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

    sourceList.forEach((item, idx) => {
      const vendorId = makeSafeDocId('ven', item.vendorName);
      batch.set(doc(db, 'users', uid, 'weeks', weekId, 'vendors', vendorId), {
        ownerId: uid,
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

    await batch.commit();
    return sourceList.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Copies the vendor list and commission rates from the previous week into the target week with zeroed weekly sales.
 */
export async function rolloverVendorsFromWeek(
  uid: string,
  targetYear: number,
  targetWeek: number,
  sourceYear: number,
  sourceWeek: number
): Promise<number> {
  const sourceWeekId = makeWeekId(sourceYear, sourceWeek);
  const targetWeekId = makeWeekId(targetYear, targetWeek);
  const sourcePath = `users/${uid}/weeks/${sourceWeekId}/vendors`;

  try {
    const q = query(
      collection(db, 'users', uid, 'weeks', sourceWeekId, 'vendors'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    if (snap.empty) return 0;

    await ensureWeekDocExists(uid, targetYear, targetWeek);
    const batch = writeBatch(db);

    const sorted = snap.docs
      .map((d) => d.data() as VendorLedgerEntry)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    sorted.forEach((prev, idx) => {
      const vendorId = makeSafeDocId('ven', prev.vendorName);
      batch.set(doc(db, 'users', uid, 'weeks', targetWeekId, 'vendors', vendorId), {
        ownerId: uid,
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
    return sorted.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, sourcePath);
  }
}

export async function saveAllPins(
  uid: string,
  ownerPin: string,
  vendorPinsByName: Record<string, string>,
  roster: VendorRosterItem[],
  currentWeekId: string,
  currentWeekVendors: VendorLedgerEntry[]
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      ownerPin: sanitizeOwnerPin(ownerPin),
      updatedAt: serverTimestamp(),
    });

    for (const r of roster) {
      const nextPin = sanitizePin(vendorPinsByName[r.vendorName]);
      if (nextPin !== (r.pin || '')) {
        batch.update(doc(db, 'users', uid, 'roster', r.id), {
          pin: nextPin,
          updatedAt: serverTimestamp(),
        });
      }
    }

    for (const v of currentWeekVendors) {
      const nextPin = sanitizePin(vendorPinsByName[v.vendorName]);
      if (nextPin !== (v.pin || '')) {
        batch.update(doc(db, 'users', uid, 'weeks', currentWeekId, 'vendors', v.id), {
          pin: nextPin,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
