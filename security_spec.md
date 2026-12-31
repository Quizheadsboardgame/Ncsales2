# Security Specification & Payload-First TDD

## 1. Data Invariants

1. **Strict Ownership Isolation**: All workspace settings (`/users/{userId}`), vendor roster templates (`/users/{userId}/roster/{rosterId}`), weekly ledgers (`/users/{userId}/weeks/{weekId}`), and vendor ledger entries (`/users/{userId}/weeks/{weekId}/vendors/{vendorId}`) are readable and writable strictly by the verified authenticated user whose `request.auth.uid == userId` and `resource.data.ownerId == request.auth.uid`.
2. **Email Verification Mandate**: Every authenticated write and read requires `request.auth.token.email_verified == true`.
3. **Master Gate Relational Integrity**: Subcollections (`roster`, `weeks`, `vendors`) verify parent document existence and ownership via `get()` / `getAfter()` so orphaned writes or cross-tenant writes are impossible.
4. **Immutable Ownership & Timestamps**: `ownerId`, `weekId`, `year`, `weekNumber`, and `createdAt` can never be mutated after creation. `createdAt` and `updatedAt` must equal `request.time`.
5. **Bounded Numeric & String Values**: Every string enforces explicit `.size()` bounds matching `firebase-blueprint.json`; every numeric financial value enforces safe non-negative bounds (`0 <= val <= 10000000`, `0 <= rate <= 100`); all document IDs match `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
6. **Zero Shadow Fields**: Create operations require exact key allowlists (`hasAll` + `hasOnly`), and update operations are partitioned into explicit action branches with `affectedKeys().hasOnly(...)` wrapped by `isValid[Entity](incoming())`.
7. **Default Deny**: Any unmatched path is denied (`match /{document=**} { allow read, write: if false; }`).

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Expected Result |
|---|---------------|-------------|-----------------|
| 1 | Unauthenticated read of workspace settings | `/users/userA` | `PERMISSION_DENIED` |
| 2 | Cross-tenant read (User B reading User A's vendor entry) | `/users/userA/weeks/2026-W52/vendors/ven-1` | `PERMISSION_DENIED` |
| 3 | Unverified email token attempting write | `/users/userA` (`email_verified: false`) | `PERMISSION_DENIED` |
| 4 | Identity spoofing (`ownerId` set to another UID) | `/users/userA/weeks/2026-W52/vendors/ven-1` | `PERMISSION_DENIED` |
| 5 | Shadow field injection (`isAdmin: true` on workspace create) | `/users/userA` | `PERMISSION_DENIED` |
| 6 | Ghost field on update (`hiddenBonus: 999` on vendor update) | `/users/userA/weeks/2026-W52/vendors/ven-1` | `PERMISSION_DENIED` |
| 7 | Path ID poisoning (150-char invalid ID with special chars) | `/users/userA/weeks/2026-W52/vendors/bad$id...` | `PERMISSION_DENIED` |
| 8 | Client-forged timestamp (`createdAt` != `request.time`) | `/users/userA/weeks/2026-W52` | `PERMISSION_DENIED` |
| 9 | Mutating immutable `createdAt` or `ownerId` during update | `/users/userA/weeks/2026-W52/vendors/ven-1` | `PERMISSION_DENIED` |
| 10 | Negative financial poisoning (`grossSales: -500` or `commissionRate: 150`) | `/users/userA/weeks/2026-W52/vendors/ven-1` | `PERMISSION_DENIED` |
| 11 | String exhaustion (`notes` exceeding 1000 characters) | `/users/userA/weeks/2026-W52/vendors/ven-1` | `PERMISSION_DENIED` |
| 12 | Orphaned vendor write (missing parent `/weeks/{weekId}` doc) | `/users/userA/weeks/2026-W99/vendors/ven-orphan` | `PERMISSION_DENIED` |
