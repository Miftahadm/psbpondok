/**
 * Phase 0 Payload-First Security TDD Test Suite for Portal PSB Trubus Iman
 * Verifies all 12 "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED
 * against firestore.rules when run with Firebase Emulator / @firebase/rules-unit-testing.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Config Overwrite',
    operation: 'create',
    path: '/psb_public/config',
    auth: null,
    payload: {
      institutionName: 'Hacked Portal',
      academicYear: '2027-2028',
      heroHeading: 'Injected',
      registrationOpenDate: '2026-11-16T00:00:00+08:00',
      registrationCloseDate: '2026-12-16T23:59:59+08:00',
      isRegistrationOpen: false,
      announcements: [],
      timeline: [],
      contact: {},
      updatedAtIso: '2026-12-05T00:00:00.000Z',
      updatedBy: 'anon'
    },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 2,
    name: 'Email Spoofing Admin Bypass (email_verified: false)',
    operation: 'update',
    path: '/psb_public/config',
    auth: { uid: 'spoof-uid', email: 'kaizura01@gmail.com', email_verified: false },
    payload: { heroHeading: 'Spoofed Heading' },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 3,
    name: 'Self-Assigned Admin Privilege Escalation',
    operation: 'create',
    path: '/admins/attacker-uid',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    payload: {
      uid: 'attacker-uid',
      email: 'attacker@example.com',
      displayName: 'Attacker',
      role: 'admin'
    },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 4,
    name: 'Shadow Field Injection on Public Config',
    operation: 'update',
    path: '/psb_public/config',
    auth: { uid: 'admin-uid', email: 'kaizura01@gmail.com', email_verified: true },
    payload: {
      heroHeading: 'Valid Heading',
      isSuperAdmin: true
    },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 5,
    name: 'PII Blanket Read on Applicant by Non-Owner',
    operation: 'get',
    path: '/applicants/santri-001',
    auth: { uid: 'other-user-uid', email: 'other@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 6,
    name: 'Unscoped Collection List Query on Applicants',
    operation: 'list',
    path: '/applicants',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 7,
    name: 'Identity Spoofing on Applicant Create',
    operation: 'create',
    path: '/applicants/santri-spoof',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: {
      id: 'santri-spoof',
      ownerUid: 'user-b',
      registrationNumber: 'PSB-TI-2027-9999',
      fullName: 'Spoof Santri',
      nik: '6401040000000001',
      gender: 'Putra',
      level: 'SMP / MTs',
      currentStage: 1,
      verificationStatus: 'Menunggu Verifikasi',
      graduationStatus: 'Belum Ditentukan',
      documents: [],
      createdAtIso: '2026-12-05T00:00:00.000Z',
      updatedAtIso: '2026-12-05T00:00:00.000Z'
    },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 8,
    name: 'State Shortcutting / Graduation Escalation on Create',
    operation: 'create',
    path: '/applicants/santri-escalate',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: {
      id: 'santri-escalate',
      ownerUid: 'user-a',
      registrationNumber: 'PSB-TI-2027-8888',
      fullName: 'Hacker Santri',
      nik: '6401040000000002',
      gender: 'Putra',
      level: 'SMP / MTs',
      isPaymentVerified: true,
      currentStage: 6,
      verificationStatus: 'Terverifikasi',
      graduationStatus: 'Lulus Seleksi',
      documents: [],
      createdAtIso: '2026-12-05T00:00:00.000Z',
      updatedAtIso: '2026-12-05T00:00:00.000Z'
    },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 9,
    name: 'Terminal State Tampering After Graduation Outcome',
    operation: 'update',
    path: '/applicants/santri-graduated',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: {
      fullName: 'Altered After Graduation'
    },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 10,
    name: 'Resource & Value Poisoning (Oversized ID / String)',
    operation: 'create',
    path: `/applicants/${'a'.repeat(150)}`,
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: {
      id: 'a'.repeat(150),
      ownerUid: 'user-a',
      registrationNumber: 'PSB-TI-2027-7777',
      fullName: 'X'.repeat(300),
      nik: '6401040000000003',
      gender: 'Putra',
      level: 'SMP / MTs',
      currentStage: 1,
      verificationStatus: 'Menunggu Verifikasi',
      graduationStatus: 'Belum Ditentukan',
      documents: []
    },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 11,
    name: 'Client Timestamp Forgery (Non-Server Time)',
    operation: 'create',
    path: '/applicants/santri-forged-time',
    auth: { uid: 'user-a', email: 'a@example.com', email_verified: true },
    payload: {
      id: 'santri-forged-time',
      ownerUid: 'user-a',
      registrationNumber: 'PSB-TI-2027-6666',
      fullName: 'Time Forger',
      nik: '6401040000000004',
      gender: 'Putri',
      level: 'SMA / MA',
      currentStage: 1,
      verificationStatus: 'Menunggu Verifikasi',
      graduationStatus: 'Belum Ditentukan',
      documents: [],
      createdAt: '1999-01-01T00:00:00.000Z',
      updatedAt: '1999-01-01T00:00:00.000Z'
    },
    expectedResult: 'PERMISSION_DENIED'
  },
  {
    id: 12,
    name: 'Public Enumeration on Applicant Status & WA Queue',
    operation: 'list',
    path: '/applicant_status',
    auth: null,
    expectedResult: 'PERMISSION_DENIED'
  }
];
