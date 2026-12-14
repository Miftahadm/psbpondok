/**
 * Phase 0 Dirty Dozen Security Test Matrix for Firestore Rules.
 * Documents adversarial payloads verified against firestore.rules.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED' | 'ALLOW';
  payloadSummary: Record<string, unknown>;
}

export const DIRTY_DOZEN_SECURITY_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated portal_config mutation',
    collectionPath: 'portal_config/main',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { auth: null, institutionName: 'Hijacked' }
  },
  {
    id: 2,
    name: 'Unverified email spoofing primary admin',
    collectionPath: 'portal_config/main',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { email: 'kaizura01@gmail.com', email_verified: false }
  },
  {
    id: 3,
    name: 'Self-assigned admin escalation',
    collectionPath: 'admins/attacker_uid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { uid: 'attacker_uid', role: 'admin_utama' }
  },
  {
    id: 4,
    name: 'Cross-user applicant PII read',
    collectionPath: 'applicants/app_victim',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { callerUid: 'user_b', ownerUid: 'user_a' }
  },
  {
    id: 5,
    name: 'Unscoped collection list on applicants',
    collectionPath: 'applicants',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { query: 'collection(db, "applicants") without ownerUid filter' }
  },
  {
    id: 6,
    name: 'Shadow ghost field on portal_config',
    collectionPath: 'portal_config/main',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { ghostField: true }
  },
  {
    id: 7,
    name: 'Non-admin self-graduation shortcut',
    collectionPath: 'applicants/app_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { graduationStatus: 'Lulus Seleksi' }
  },
  {
    id: 8,
    name: 'Client-spoofed createdAt timestamp',
    collectionPath: 'applicants/app_2',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { createdAt: '1999-01-01T00:00:00Z' }
  },
  {
    id: 9,
    name: 'Mutation of immutable ownerUid on update',
    collectionPath: 'applicants/app_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { ownerUid: 'another_uid' }
  },
  {
    id: 10,
    name: 'ID poisoning exceeding 128 chars or invalid chars',
    collectionPath: 'applicants/invalid$$id',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { id: 'invalid$$id' }
  },
  {
    id: 11,
    name: 'Oversized announcements array (> 30)',
    collectionPath: 'portal_config/main',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { announcementsLength: 31 }
  },
  {
    id: 12,
    name: 'Update locked after terminal graduation status',
    collectionPath: 'applicants/app_graduated',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: { existingGraduationStatus: 'Lulus Seleksi', fullName: 'Edited' }
  }
];
