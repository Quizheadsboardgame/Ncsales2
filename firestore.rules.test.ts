/**
 * Dirty Dozen Security Rule Verification Suite
 * Defines the 12 adversarial payloads and expected PERMISSION_DENIED outcomes
 * against firestore.rules for the Newtons Collectables Sales Ledger.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated workspace read',
    operation: 'get',
    path: '/users/userA',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-tenant vendor entry read',
    operation: 'get',
    path: '/users/userA/weeks/2026-W52/vendors/ven-pete',
    auth: { uid: 'userB', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified email token workspace write',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email_verified: false },
    payload: { ownerId: 'userA', stallName: 'Test Stall' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity spoofing ownerId mismatch',
    operation: 'create',
    path: '/users/userA/weeks/2026-W52/vendors/ven-spoof',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerId: 'userB', weekId: '2026-W52', vendorName: 'Spoof' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow field injection on workspace create',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerId: 'userA', stallName: 'Stall', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Ghost field injection on vendor update',
    operation: 'update',
    path: '/users/userA/weeks/2026-W52/vendors/ven-pete',
    auth: { uid: 'userA', email_verified: true },
    payload: { grossSales: 200, ghostFlag: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Path ID poisoning with disallowed chars / >128 length',
    operation: 'create',
    path: `/users/userA/weeks/2026-W52/vendors/${'a$'.repeat(80)}`,
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerId: 'userA', weekId: '2026-W52', vendorName: 'Bad ID' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Client-forged timestamp bypassing serverTimestamp',
    operation: 'create',
    path: '/users/userA/weeks/2026-W52',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerId: 'userA', year: 2026, weekNumber: 52, createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Mutating immutable ownerId on update',
    operation: 'update',
    path: '/users/userA/weeks/2026-W52/vendors/ven-pete',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerId: 'userB' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Negative financial value or >100% commission poisoning',
    operation: 'update',
    path: '/users/userA/weeks/2026-W52/vendors/ven-pete',
    auth: { uid: 'userA', email_verified: true },
    payload: { grossSales: -500, commissionRate: 150 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'String length exhaustion (>1000 chars in notes)',
    operation: 'update',
    path: '/users/userA/weeks/2026-W52/vendors/ven-pete',
    auth: { uid: 'userA', email_verified: true },
    payload: { notes: 'X'.repeat(1200) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Orphaned vendor write without existing parent week document',
    operation: 'create',
    path: '/users/userA/weeks/2026-W99/vendors/ven-orphan',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerId: 'userA', weekId: '2026-W99', vendorName: 'Orphan' },
    expected: 'PERMISSION_DENIED',
  },
];
