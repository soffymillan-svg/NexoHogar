/**
 * Firestore Security Rules Verification Suite (Dirty Dozen Adversarial Payloads)
 * Designed for @firebase/rules-unit-testing against Firestore Emulator.
 */

export const DIRTY_DOZEN_TEST_CASES = [
  {
    id: 1,
    name: 'Cross-family finance read blocked',
    actor: { uid: 'outsider_uid', email_verified: true },
    operation: 'GET /families/fam_alpha/finances/tx_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Adult member self-promotion to primary_admin blocked',
    actor: { uid: 'adult_uid', email_verified: true },
    operation: 'UPDATE /families/fam_alpha/members/adult_uid',
    payload: { role: 'primary_admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Invite role forgery blocked',
    actor: { uid: 'joiner_uid', email_verified: true },
    operation: 'BATCH CREATE /families/fam_alpha/members/joiner_uid (invite assignedRole=adult, payload role=primary_admin)',
    payload: { role: 'primary_admin', inviteCode: 'INV_ADULT_01' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Revoked invite redemption blocked',
    actor: { uid: 'joiner_uid', email_verified: true },
    operation: 'BATCH CREATE /families/fam_alpha/members/joiner_uid (invite status=revoked)',
    payload: { role: 'adult', inviteCode: 'INV_REVOKED' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Non-atomic invite bypass without incrementing usedCount blocked',
    actor: { uid: 'joiner_uid', email_verified: true },
    operation: 'CREATE /families/fam_alpha/members/joiner_uid without invite update',
    payload: { role: 'adult', inviteCode: 'INV_ADULT_01' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Primary admin reading another member private cycleLogs blocked',
    actor: { uid: 'admin_uid', email_verified: true },
    operation: 'LIST /users/member_b_uid/cycleLogs',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Primary admin reading private_owner healthRecord blocked',
    actor: { uid: 'admin_uid', email_verified: true },
    operation: 'GET /families/fam_alpha/healthRecords/rec_private',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Shadow ghost field injection blocked by hasOnly',
    actor: { uid: 'admin_uid', email_verified: true },
    operation: 'CREATE /families/fam_alpha/finances/tx_ghost',
    payload: { amount: 100, description: 'Test', ghostAdminBypass: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client-forged createdAt timestamp blocked',
    actor: { uid: 'admin_uid', email_verified: true },
    operation: 'CREATE /families/fam_alpha/tasks/task_1',
    payload: { title: 'Test', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'ID poisoning with invalid characters or >128 length blocked',
    actor: { uid: 'admin_uid', email_verified: true },
    operation: 'CREATE /families/fam_alpha/tasks/invalid$id!with*spaces',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unverified email write blocked',
    actor: { uid: 'unverified_uid', email_verified: false },
    operation: 'CREATE /families/fam_beta',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Blanket invite list scraping blocked',
    actor: { uid: 'outsider_uid', email_verified: true },
    operation: 'LIST /invites',
    expected: 'PERMISSION_DENIED',
  },
];
