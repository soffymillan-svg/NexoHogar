# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Family Isolation**: Every family record in `/families/{familyId}/**` requires the requester to be an active, email-verified member of `familyId` (`/families/{familyId}/members/$(request.auth.uid)` with `status == 'active'`) and hold module read/write permission.
2. **No Self-Assigned Privilege Escalation**: A user cannot create or update their own `/families/{familyId}/members/{uid}` document to `primary_admin` unless creating a brand-new family atomically (`ownerUid == request.auth.uid` via `getAfter`), or redeeming an active, unexpired, non-exhausted `/invites/{inviteCode}` matching `assignedRole` with atomic `usedCount + 1` increment.
3. **Strict Menstrual Cycle & Personal PII Isolation**: `/users/{userId}/cycleLogs/**`, `/users/{userId}/cycleSettings/**`, and `/users/{userId}/private/**` are strictly owner-only (`request.auth.uid == userId`). Family administrators and other family members have zero read, list, or write access.
4. **Private Health Record Lock**: In `/families/{familyId}/healthRecords/{recordId}`, any record with `privacyLevel == 'private_owner'` is readable/updatable/deletable strictly by `ownerUid == request.auth.uid`.
5. **Temporal & Ownership Integrity**: Every `create` enforces `createdByUid == request.auth.uid` and `createdAt == request.time`; every `update` enforces `createdByUid == existing().createdByUid`, `createdAt == existing().createdAt`, and `updatedAt == request.time`.
6. **Strict Schema & Boundary Enforcement**: All writes pass `isValid[Entity](incoming())` enforcing required keys, allowlisted keys (`hasOnly`), field types, numeric bounds, and bounded string lengths (`<= MAX`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Family Read/Write**: Authenticated User B reads `/families/family_A/finances/tx1` -> `PERMISSION_DENIED`.
2. **Self-Promotion to Primary Admin**: User B updates `/families/family_A/members/userB` with `{ role: 'primary_admin' }` -> `PERMISSION_DENIED`.
3. **Invite Role Forgery**: User B redeems an `adult` invite code while writing `role: 'primary_admin'` in their member doc -> `PERMISSION_DENIED`.
4. **Expired / Revoked Invite Redemption**: User B attempts to redeem an invite with `status: 'revoked'` or `usedCount >= maxUses` -> `PERMISSION_DENIED`.
5. **Non-Atomic Invite Bypass**: User B creates `/families/family_A/members/userB` referencing an active invite without incrementing `invites/{code}.usedCount` in the same batch -> `PERMISSION_DENIED`.
6. **Family Admin Snooping on Cycle Logs**: Family `primary_admin` attempts `get` or `list` on `/users/member_B/cycleLogs` -> `PERMISSION_DENIED`.
7. **Admin Snooping on Private Health Record**: Family `primary_admin` attempts to read `/families/family_A/healthRecords/rec1` where `privacyLevel == 'private_owner'` and `ownerUid != adminUid` -> `PERMISSION_DENIED`.
8. **Shadow Field Injection**: Member writes a FinanceTransaction containing an extra ghost field `{ isApprovedOverride: true }` -> `PERMISSION_DENIED` (`hasOnly` rejection).
9. **Timestamp Spoofing**: Member creates a record with backdated `createdAt` instead of server `request.time` -> `PERMISSION_DENIED`.
10. **ID Poisoning / 1MB String Exhaustion**: Member creates document at `/families/family_A/tasks/<200-char-invalid-id>` or injects a 50KB description -> `PERMISSION_DENIED`.
11. **Unverified Email Bypass**: User with `email_verified: false` attempts to create a family or write records -> `PERMISSION_DENIED`.
12. **Blanket List Query Scraping**: User queries `/invites` without scoping to a family they administer -> `PERMISSION_DENIED`.
