import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  FIREBASE_DATABASE_ID,
  FIREBASE_PROJECT_ID,
  getPreferredAdminGoogleEmail,
  handleFirestoreError,
  isBootstrappedAdminUser,
  isFirebaseConfigured,
  isValidGoogleEmail,
  normalizeGoogleEmail,
  OperationType
} from '../firebase';
import {
  PSBConfig,
  SantriApplicant,
  UploadedDocumentMeta,
  WebVersionEntry,
  WhatsAppQueueItem
} from '../types';

const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;

function clampStr(value: unknown, maxLen: number, fallback = ''): string {
  const s = typeof value === 'string' ? value : fallback;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function sanitizeDocId(raw: string, fallbackPrefix: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '-')
    .slice(0, 120);
  if (cleaned && ID_PATTERN.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Date.now()}`;
}

function stripUndefinedDeep<T>(input: T): T {
  if (Array.isArray(input)) {
    return input
      .filter((v) => v !== undefined)
      .map((v) => stripUndefinedDeep(v)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return input;
}

function buildInitials(fullName: string): string {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4);
  if (parts.length === 0) return 'S.';
  return clampStr(
    parts.map((p) => `${p[0].toUpperCase()}.`).join(' '),
    20,
    'S.'
  );
}

const adminStatusCache = new Map<string, boolean>();

export interface AuthorizedAdminEmail {
  email: string;
  label: string;
  isPrimary: boolean;
  isOwner: boolean;
  addedBy?: string;
}

export async function checkIsFirebaseAdmin(user?: User | null): Promise<boolean> {
  const current = user !== undefined ? user : auth.currentUser;
  if (!current || !current.emailVerified) return false;
  if (isBootstrappedAdminUser(current)) return true;
  const emailLower = normalizeGoogleEmail(current.email || '');
  const cacheKey = `${current.uid}:${emailLower}`;
  if (adminStatusCache.has(cacheKey)) {
    return adminStatusCache.get(cacheKey) === true;
  }

  // 1. Check /admin_emails/{emailLower} designated via Panel Admin
  if (isValidGoogleEmail(emailLower)) {
    try {
      const emailSnap = await getDoc(doc(db, 'admin_emails', emailLower));
      if (emailSnap.exists() && emailSnap.data()?.role === 'admin') {
        adminStatusCache.set(cacheKey, true);
        return true;
      }
    } catch {
      // Fall through to UID admin check
    }
  }

  // 2. Fallback check /admins/{uid}
  try {
    const snap = await getDoc(doc(db, 'admins', current.uid));
    const ok = snap.exists() && snap.data()?.role === 'admin';
    adminStatusCache.set(cacheKey, ok);
    return ok;
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      adminStatusCache.set(cacheKey, false);
      return false;
    }
    return false;
  }
}

export function clearAdminStatusCache() {
  adminStatusCache.clear();
}

export async function fetchAuthorizedAdminEmails(): Promise<AuthorizedAdminEmail[]> {
  const ownerEntry: AuthorizedAdminEmail = {
    email: BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase(),
    label: 'Akun Google Utama (Pemilik Sistem)',
    isPrimary: getPreferredAdminGoogleEmail() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase(),
    isOwner: true
  };
  if (!isFirebaseConfigured()) return [ownerEntry];
  const user = auth.currentUser;
  if (!user || !(await checkIsFirebaseAdmin(user))) {
    return [ownerEntry];
  }

  const path = 'admin_emails';
  try {
    const q = query(collection(db, 'admin_emails'), limit(50));
    const snap = await getDocs(q);
    const items: AuthorizedAdminEmail[] = [];
    const seen = new Set<string>();
    const preferred = getPreferredAdminGoogleEmail();

    items.push({
      ...ownerEntry,
      isPrimary: preferred === ownerEntry.email
    });
    seen.add(ownerEntry.email);

    snap.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      const email = normalizeGoogleEmail(String(data.email || d.id || ''));
      if (!email || seen.has(email)) return;
      seen.add(email);
      items.push({
        email,
        label: clampStr(data.label, 120, 'Admin Panitia PSB'),
        isPrimary: Boolean(data.isPrimary) || preferred === email,
        isOwner: false,
        addedBy: typeof data.addedBy === 'string' ? data.addedBy : undefined
      });
    });

    return items;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch {
      return [ownerEntry];
    }
  }
}

export async function addAuthorizedAdminEmail(
  rawEmail: string,
  label = 'Admin Panitia PSB',
  isPrimary = false
): Promise<{ ok: boolean; email?: string; error?: string }> {
  if (!isFirebaseConfigured()) {
    return { ok: false, error: 'Konfigurasi Firebase belum aktif.' };
  }
  const user = auth.currentUser;
  if (!user || !(await checkIsFirebaseAdmin(user))) {
    return {
      ok: false,
      error: 'Silakan masuk menggunakan Akun Google Admin yang terotorisasi terlebih dahulu.'
    };
  }
  const cleanEmail = normalizeGoogleEmail(rawEmail);
  if (!isValidGoogleEmail(cleanEmail)) {
    return {
      ok: false,
      error: 'Format alamat email Google tidak valid. Contoh: panitia.psb@gmail.com'
    };
  }

  const path = `admin_emails/${cleanEmail}`;
  const ref = doc(db, 'admin_emails', cleanEmail);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        label: clampStr(label || 'Admin Panitia PSB', 120),
        isPrimary: Boolean(isPrimary),
        updatedAt: serverTimestamp()
      });
    } else {
      await setDoc(ref, {
        email: cleanEmail,
        label: clampStr(label || 'Admin Panitia PSB', 120),
        role: 'admin',
        isPrimary: Boolean(isPrimary),
        addedBy: sanitizeDocId(user.uid, 'admin'),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
    clearAdminStatusCache();
    return { ok: true, email: cleanEmail };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch (wrapped: any) {
      return {
        ok: false,
        error: wrapped?.message || 'Gagal menambahkan akun Google Admin ke Firebase.'
      };
    }
  }
}

export async function removeAuthorizedAdminEmail(
  rawEmail: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isFirebaseConfigured()) {
    return { ok: false, error: 'Konfigurasi Firebase belum aktif.' };
  }
  const user = auth.currentUser;
  if (!user || !(await checkIsFirebaseAdmin(user))) {
    return {
      ok: false,
      error: 'Hanya Admin Google terverifikasi yang dapat menghapus akun Google Admin.'
    };
  }
  const cleanEmail = normalizeGoogleEmail(rawEmail);
  if (cleanEmail === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return {
      ok: false,
      error: `Akun utama (${BOOTSTRAPPED_ADMIN_EMAIL}) dilindungi agar akses pemilik sistem tidak terkunci.`
    };
  }
  if (!isValidGoogleEmail(cleanEmail)) {
    return { ok: false, error: 'Alamat email tidak valid.' };
  }

  const path = `admin_emails/${cleanEmail}`;
  try {
    await deleteDoc(doc(db, 'admin_emails', cleanEmail));
    clearAdminStatusCache();
    return { ok: true };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.DELETE, path);
    } catch (wrapped: any) {
      return {
        ok: false,
        error: wrapped?.message || 'Gagal menghapus akun Google Admin.'
      };
    }
  }
}

function sanitizeConfigForFirestore(
  config: PSBConfig,
  uid: string,
  currentWebVersion?: string
): Record<string, unknown> {
  const nowIso = config.updatedAt || new Date().toISOString();
  const safeGallery = (Array.isArray(config.gallery) ? config.gallery : [])
    .slice(0, 24)
    .map((item, idx) => {
      const imgUrl = clampStr(item?.imageUrl, 200000);
      return {
        id: clampStr(item?.id || `galeri-${idx + 1}`, 80),
        imageUrl: imgUrl,
        description: clampStr(item?.description, 500)
      };
    });

  // Ensure total document payload stays well below Firestore's 1 MiB document limit
  let trimmedGallery = safeGallery;
  try {
    const estimated = JSON.stringify(trimmedGallery).length;
    if (estimated > 650000) {
      trimmedGallery = trimmedGallery.map((g) => ({
        ...g,
        imageUrl:
          g.imageUrl.startsWith('data:') && g.imageUrl.length > 90000
            ? ''
            : g.imageUrl
      }));
    }
  } catch {
    // ignore
  }

  const safeAnnouncements = (Array.isArray(config.announcements) ? config.announcements : [])
    .slice(0, 20)
    .map((a, idx) => ({
      id: clampStr(a?.id || `ann-${idx + 1}`, 80),
      badgeText: clampStr(a?.badgeText, 120),
      dateText: clampStr(a?.dateText, 100),
      title: clampStr(a?.title, 250),
      arabicGreeting: clampStr(a?.arabicGreeting, 200),
      content: clampStr(a?.content, 3000),
      checklist: (Array.isArray(a?.checklist) ? a.checklist : [])
        .slice(0, 30)
        .map((line) => clampStr(line, 300)),
      variant: a?.variant === 'closing' ? 'closing' : 'opening'
    }));

  const safeTimeline = (Array.isArray(config.timeline) ? config.timeline : [])
    .slice(0, 15)
    .map((t, idx) => ({
      id: typeof t?.id === 'number' ? t.id : idx + 1,
      numberLabel: clampStr(t?.numberLabel, 120),
      title: clampStr(t?.title, 150),
      dateRange: clampStr(t?.dateRange, 200),
      description: clampStr(t?.description, 400),
      iconName: t?.iconName || 'inbox',
      isActive: Boolean(t?.isActive)
    }));

  const safeInfoLinks = (Array.isArray(config.infoLinks) ? config.infoLinks : [])
    .slice(0, 20)
    .map((l, idx) => ({
      id: clampStr(l?.id || `link-${idx + 1}`, 80),
      title: clampStr(l?.title, 200),
      url: clampStr(l?.url, 1000),
      description: clampStr(l?.description, 600),
      thumbnailUrl: clampStr(l?.thumbnailUrl, 120000)
    }));

  const basePayload: Record<string, unknown> = {
    institutionName: clampStr(config.institutionName, 200, 'Pondok Pesantren Trubus Iman'),
    institutionSubtitle: clampStr(config.institutionSubtitle, 300),
    academicYear: clampStr(config.academicYear, 40, '2027–2028'),
    logoUrl: clampStr(config.logoUrl, 180000),
    heroHeading: clampStr(config.heroHeading, 300, 'Pendaftaran Santri Baru'),
    heroSubheading: clampStr(config.heroSubheading, 600),
    registrationOpenDate: clampStr(
      config.registrationOpenDate,
      60,
      '2026-11-16T00:00:00+08:00'
    ),
    registrationCloseDate: clampStr(
      config.registrationCloseDate,
      60,
      '2026-12-16T23:59:59+08:00'
    ),
    isRegistrationOpen: Boolean(config.isRegistrationOpen),
    gallery: trimmedGallery,
    announcements: safeAnnouncements,
    timeline: safeTimeline,
    infoLinks: safeInfoLinks,
    contact: stripUndefinedDeep(config.contact || {}),
    socialLinks: stripUndefinedDeep(config.socialLinks || {}),
    formConfig: stripUndefinedDeep(config.formConfig || {}),
    driveConfig: stripUndefinedDeep(config.driveConfig || {}),
    updatedAtIso: clampStr(nowIso, 60, new Date().toISOString()),
    updatedBy: sanitizeDocId(uid, 'admin')
  };

  if (currentWebVersion) {
    basePayload.currentWebVersion = clampStr(currentWebVersion, 40);
  }

  return stripUndefinedDeep(basePayload);
}

function docToPSBConfig(data: Record<string, unknown>): PSBConfig {
  const {
    createdAt: _c,
    updatedAt: _u,
    updatedBy: _ub,
    updatedAtIso,
    currentWebVersion: _cv,
    ...rest
  } = data;
  return {
    ...(rest as unknown as PSBConfig),
    updatedAt: typeof updatedAtIso === 'string' ? updatedAtIso : undefined
  };
}

export async function fetchFirestorePSBConfig(): Promise<{
  config: PSBConfig;
  currentWebVersion?: string;
} | null> {
  if (!isFirebaseConfigured()) return null;
  const path = 'psb_public/config';
  try {
    const snap = await getDoc(doc(db, 'psb_public', 'config'));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      config: docToPSBConfig(data),
      currentWebVersion:
        typeof data.currentWebVersion === 'string' ? data.currentWebVersion : undefined
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeFirestorePSBConfig(
  onConfig: (config: PSBConfig, currentWebVersion?: string) => void
): () => void {
  if (!isFirebaseConfigured()) return () => {};
  const path = 'psb_public/config';
  const ref = doc(db, 'psb_public', 'config');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, unknown>;
      onConfig(
        docToPSBConfig(data),
        typeof data.currentWebVersion === 'string' ? data.currentWebVersion : undefined
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // Logged via handleFirestoreError; keep UI resilient if temporarily offline
      }
    }
  );
}

export interface FirebaseSaveResult {
  ok: boolean;
  requiresAdminSignIn?: boolean;
  error?: string;
}

export async function saveFirestorePSBConfig(
  config: PSBConfig,
  currentWebVersion?: string
): Promise<FirebaseSaveResult> {
  if (!isFirebaseConfigured()) {
    return { ok: false, error: 'Konfigurasi Firebase belum aktif.' };
  }
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    const preferredEmail = getPreferredAdminGoogleEmail();
    return {
      ok: false,
      requiresAdminSignIn: true,
      error: `Silakan klik "Masuk Google Admin" (${preferredEmail}) di Panel Admin terlebih dahulu agar perubahan & data pendaftaran tersimpan online ke Cloud di semua perangkat.`
    };
  }
  const isAdmin = await checkIsFirebaseAdmin(user);
  if (!isAdmin) {
    const preferredEmail = getPreferredAdminGoogleEmail();
    return {
      ok: false,
      requiresAdminSignIn: true,
      error: `Akun Google ${user.email || ''} belum terdaftar sebagai Admin. Masuk dengan akun yang ditentukan (${preferredEmail}) atau tambahkan email tersebut di daftar Akun Google Admin.`
    };
  }

  const path = 'psb_public/config';
  const ref = doc(db, 'psb_public', 'config');
  const payload = sanitizeConfigForFirestore(config, user.uid, currentWebVersion);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp()
      });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
    return { ok: true };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch (wrapped: any) {
      return {
        ok: false,
        error: wrapped?.message || 'Gagal menyimpan konfigurasi ke Firebase Firestore.'
      };
    }
  }
}

function sanitizeDocumentsForFirestore(docs?: UploadedDocumentMeta[]): UploadedDocumentMeta[] {
  if (!Array.isArray(docs)) return [];
  return docs.slice(0, 15).map((d) => {
    const clean: UploadedDocumentMeta = {
      docType: clampStr(d?.docType, 60, 'berkas'),
      label: clampStr(d?.label, 200, 'Berkas'),
      fileName: clampStr(d?.fileName, 200, 'file'),
      fileSize: typeof d?.fileSize === 'number' ? d.fileSize : 0,
      mimeType: clampStr(d?.mimeType, 100, 'application/octet-stream'),
      uploadedAt: clampStr(d?.uploadedAt, 60, new Date().toISOString())
    };
    if (d?.driveFileId) clean.driveFileId = clampStr(d.driveFileId, 200);
    if (d?.driveWebViewLink) clean.driveWebViewLink = clampStr(d.driveWebViewLink, 2000);
    // Avoid storing oversized inline data URLs inside Firestore 1 MiB document
    if (d?.localDataUrl && d.localDataUrl.length <= 35000) {
      clean.localDataUrl = d.localDataUrl;
    }
    return clean;
  });
}

function applicantFromFirestoreDoc(data: Record<string, unknown>): SantriApplicant {
  return {
    id: String(data.id || ''),
    registrationNumber: String(data.registrationNumber || ''),
    fullName: String(data.fullName || ''),
    nik: String(data.nik || ''),
    nisn: String(data.nisn || ''),
    gender: data.gender === 'Putri' ? 'Putri' : 'Putra',
    level: String(data.level || 'SMP / MTs'),
    birthPlace: String(data.birthPlace || ''),
    birthDate: String(data.birthDate || ''),
    parentName: String(data.parentName || ''),
    whatsapp: String(data.whatsapp || ''),
    email: String(data.email || ''),
    address: String(data.address || ''),
    previousSchool: String(data.previousSchool || ''),
    bsiVaNumber: typeof data.bsiVaNumber === 'string' ? data.bsiVaNumber : undefined,
    examQueueNumber: typeof data.examQueueNumber === 'string' ? data.examQueueNumber : undefined,
    paymentProofUrl: typeof data.paymentProofUrl === 'string' ? data.paymentProofUrl : undefined,
    isPaymentVerified: Boolean(data.isPaymentVerified),
    waSentStatus: (data.waSentStatus as SantriApplicant['waSentStatus']) || 'Belum Dikirim',
    waSentAt: typeof data.waSentAt === 'string' ? data.waSentAt : undefined,
    waLastTemplate: typeof data.waLastTemplate === 'string' ? data.waLastTemplate : undefined,
    waLastError: typeof data.waLastError === 'string' ? data.waLastError : undefined,
    agreementAccepted: Boolean(data.agreementAccepted),
    agreementAcceptedAt:
      typeof data.agreementAcceptedAt === 'string' ? data.agreementAcceptedAt : undefined,
    agreementStatementSnapshot:
      typeof data.agreementStatementSnapshot === 'string'
        ? data.agreementStatementSnapshot
        : undefined,
    currentStage: (typeof data.currentStage === 'number' ? data.currentStage : 1) as
      | 1
      | 2
      | 3
      | 4
      | 5
      | 6,
    verificationStatus:
      (data.verificationStatus as SantriApplicant['verificationStatus']) ||
      'Menunggu Verifikasi',
    examScore: typeof data.examScore === 'number' ? data.examScore : undefined,
    graduationStatus:
      (data.graduationStatus as SantriApplicant['graduationStatus']) || 'Belum Ditentukan',
    documents: Array.isArray(data.documents) ? (data.documents as UploadedDocumentMeta[]) : [],
    driveDossierFileId:
      typeof data.driveDossierFileId === 'string' ? data.driveDossierFileId : undefined,
    driveDossierLink:
      typeof data.driveDossierLink === 'string' ? data.driveDossierLink : undefined,
    createdAt:
      typeof data.createdAtIso === 'string' ? data.createdAtIso : new Date().toISOString(),
    updatedAt:
      typeof data.updatedAtIso === 'string' ? data.updatedAtIso : new Date().toISOString()
  };
}

export async function fetchFirestoreApplicants(): Promise<SantriApplicant[] | null> {
  if (!isFirebaseConfigured()) return null;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;

  const isAdmin = await checkIsFirebaseAdmin(user);
  const path = 'applicants';
  try {
    const q = isAdmin
      ? query(collection(db, 'applicants'), orderBy('createdAt', 'desc'), limit(200))
      : query(
          collection(db, 'applicants'),
          where('ownerUid', '==', user.uid),
          limit(20)
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      applicantFromFirestoreDoc(d.data() as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function lookupFirestorePublicStatus(
  regNumber: string
): Promise<SantriApplicant | null> {
  if (!isFirebaseConfigured()) return null;
  const cleaned = String(regNumber || '').trim().toUpperCase();
  if (!cleaned || !ID_PATTERN.test(cleaned)) return null;
  const path = `applicant_status/${cleaned}`;
  try {
    const snap = await getDoc(doc(db, 'applicant_status', cleaned));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    return {
      id: String(d.applicantId || cleaned),
      registrationNumber: String(d.registrationNumber || cleaned),
      fullName: `Calon Santri (${String(d.initials || 'T.I.')})`,
      nik: '****************',
      nisn: '-',
      gender: d.gender === 'Putri' ? 'Putri' : 'Putra',
      level: String(d.level || 'SMP / MTs'),
      birthPlace: '-',
      birthDate: '',
      parentName: 'Terlindungi (Akses Panitia PSB)',
      whatsapp: '-',
      email: '-',
      address: '-',
      previousSchool: '-',
      examQueueNumber: typeof d.examQueueNumber === 'string' ? d.examQueueNumber : undefined,
      isPaymentVerified: Boolean(d.isPaymentVerified),
      currentStage: (typeof d.currentStage === 'number' ? d.currentStage : 1) as
        | 1
        | 2
        | 3
        | 4
        | 5
        | 6,
      verificationStatus:
        (d.verificationStatus as SantriApplicant['verificationStatus']) ||
        'Menunggu Verifikasi',
      graduationStatus:
        (d.graduationStatus as SantriApplicant['graduationStatus']) || 'Belum Ditentukan',
      documents: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveFirestoreApplicant(
  applicant: SantriApplicant,
  mode: 'create' | 'update'
): Promise<boolean> {
  if (!isFirebaseConfigured()) return false;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;

  const isAdmin = await checkIsFirebaseAdmin(user);
  const safeId = sanitizeDocId(applicant.id, 'santri');
  const safeReg = sanitizeDocId(applicant.registrationNumber, 'PSB-TI-2027');
  const appRef = doc(db, 'applicants', safeId);
  const statusRef = doc(db, 'applicant_status', safeReg);
  const nowIso = applicant.updatedAt || new Date().toISOString();
  const createdIso = applicant.createdAt || nowIso;

  const safePaymentUrl =
    applicant.paymentProofUrl && applicant.paymentProofUrl.length <= 180000
      ? applicant.paymentProofUrl
      : '';

  const baseAppFields: Record<string, unknown> = stripUndefinedDeep({
    fullName: clampStr(applicant.fullName, 200, 'Calon Santri'),
    nik: clampStr(applicant.nik, 40, '-'),
    nisn: clampStr(applicant.nisn, 40),
    gender: applicant.gender === 'Putri' ? 'Putri' : 'Putra',
    level: clampStr(applicant.level, 80, 'SMP / MTs'),
    birthPlace: clampStr(applicant.birthPlace, 120),
    birthDate: clampStr(applicant.birthDate, 40),
    parentName: clampStr(applicant.parentName, 200),
    whatsapp: clampStr(applicant.whatsapp, 40),
    email: clampStr(applicant.email, 200),
    address: clampStr(applicant.address, 600),
    previousSchool: clampStr(applicant.previousSchool, 200),
    paymentProofUrl: safePaymentUrl,
    examQueueNumber: clampStr(applicant.examQueueNumber, 60),
    currentStage: isAdmin
      ? Math.min(6, Math.max(1, Number(applicant.currentStage) || 1))
      : Math.min(3, Math.max(1, Number(applicant.currentStage) || 1)),
    documents: sanitizeDocumentsForFirestore(applicant.documents),
    agreementAccepted: Boolean(applicant.agreementAccepted),
    agreementAcceptedAt: clampStr(applicant.agreementAcceptedAt, 60),
    agreementStatementSnapshot: clampStr(applicant.agreementStatementSnapshot, 6000),
    updatedAtIso: clampStr(nowIso, 60)
  });

  const adminOnlyFields: Record<string, unknown> = isAdmin
    ? stripUndefinedDeep({
        bsiVaNumber: clampStr(applicant.bsiVaNumber, 60),
        isPaymentVerified: Boolean(applicant.isPaymentVerified),
        waSentStatus: applicant.waSentStatus || 'Belum Dikirim',
        waSentAt: clampStr(applicant.waSentAt, 60),
        waLastTemplate: clampStr(applicant.waLastTemplate, 120),
        waLastError: clampStr(applicant.waLastError, 300),
        verificationStatus: applicant.verificationStatus || 'Menunggu Verifikasi',
        ...(typeof applicant.examScore === 'number'
          ? { examScore: Math.min(100, Math.max(0, applicant.examScore)) }
          : {}),
        graduationStatus: applicant.graduationStatus || 'Belum Ditentukan',
        driveDossierFileId: clampStr(applicant.driveDossierFileId, 200),
        driveDossierLink: clampStr(applicant.driveDossierLink, 2000)
      })
    : {};

  const path = `applicants/${safeId}`;
  try {
    const existingSnap = mode === 'update' ? await getDoc(appRef) : null;
    const batch = writeBatch(db);

    if (mode === 'create' || !existingSnap?.exists()) {
      const createDocData: Record<string, unknown> = stripUndefinedDeep({
        id: safeId,
        ownerUid: user.uid,
        registrationNumber: safeReg,
        ...baseAppFields,
        ...(isAdmin
          ? adminOnlyFields
          : {
              isPaymentVerified: false,
              verificationStatus: 'Menunggu Verifikasi',
              graduationStatus: 'Belum Ditentukan',
              currentStage: baseAppFields.currentStage === 3 ? 3 : 1
            }),
        createdAtIso: clampStr(createdIso, 60),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      const createStatusData: Record<string, unknown> = stripUndefinedDeep({
        registrationNumber: safeReg,
        applicantId: safeId,
        ownerUid: user.uid,
        initials: buildInitials(applicant.fullName),
        level: clampStr(applicant.level, 80, 'SMP / MTs'),
        gender: applicant.gender === 'Putri' ? 'Putri' : 'Putra',
        currentStage: createDocData.currentStage,
        verificationStatus: createDocData.verificationStatus,
        graduationStatus: createDocData.graduationStatus,
        examQueueNumber: clampStr(applicant.examQueueNumber, 60),
        isPaymentVerified: Boolean(createDocData.isPaymentVerified),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      batch.set(appRef, createDocData);
      batch.set(statusRef, createStatusData);
      await batch.commit();
      return true;
    }

    // Update existing document preserving immutable createdAt & ownerUid
    const updateDocData: Record<string, unknown> = {
      ...baseAppFields,
      ...adminOnlyFields,
      updatedAt: serverTimestamp()
    };

    batch.update(appRef, updateDocData);

    const statusSnap = await getDoc(statusRef);
    if (statusSnap.exists()) {
      const statusUpdateData: Record<string, unknown> = isAdmin
        ? stripUndefinedDeep({
            initials: buildInitials(applicant.fullName),
            level: clampStr(applicant.level, 80, 'SMP / MTs'),
            gender: applicant.gender === 'Putri' ? 'Putri' : 'Putra',
            currentStage: baseAppFields.currentStage,
            verificationStatus: applicant.verificationStatus || 'Menunggu Verifikasi',
            graduationStatus: applicant.graduationStatus || 'Belum Ditentukan',
            examQueueNumber: clampStr(applicant.examQueueNumber, 60),
            isPaymentVerified: Boolean(applicant.isPaymentVerified),
            updatedAt: serverTimestamp()
          })
        : stripUndefinedDeep({
            initials: buildInitials(applicant.fullName),
            level: clampStr(applicant.level, 80, 'SMP / MTs'),
            gender: applicant.gender === 'Putri' ? 'Putri' : 'Putra',
            currentStage: baseAppFields.currentStage,
            examQueueNumber: clampStr(applicant.examQueueNumber, 60),
            updatedAt: serverTimestamp()
          });
      batch.update(statusRef, statusUpdateData);
    }

    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(
      error,
      mode === 'create' ? OperationType.CREATE : OperationType.UPDATE,
      path
    );
  }
}

export async function syncAllApplicantsToFirestore(
  applicants: SantriApplicant[]
): Promise<{ ok: boolean; syncedCount: number; failedCount: number; error?: string }> {
  if (!isFirebaseConfigured()) {
    return { ok: false, syncedCount: 0, failedCount: applicants.length, error: 'Firebase belum aktif.' };
  }
  const user = auth.currentUser;
  if (!user || !(await checkIsFirebaseAdmin(user))) {
    return {
      ok: false,
      syncedCount: 0,
      failedCount: applicants.length,
      error: 'Masuk Google Admin terlebih dahulu untuk menyinkronkan data pendaftaran ke Cloud.'
    };
  }
  let syncedCount = 0;
  let failedCount = 0;
  for (const app of applicants) {
    try {
      const saved = await saveFirestoreApplicant(app, 'update');
      if (saved) syncedCount += 1;
      else failedCount += 1;
    } catch {
      failedCount += 1;
    }
  }
  return {
    ok: failedCount === 0,
    syncedCount,
    failedCount,
    error:
      failedCount > 0
        ? `${syncedCount} data tersimpan ke Cloud, ${failedCount} data gagal disinkronkan.`
        : undefined
  };
}

export async function deleteFirestoreApplicant(
  id: string,
  registrationNumber?: string
): Promise<boolean> {
  if (!isFirebaseConfigured()) return false;
  const user = auth.currentUser;
  if (!user || !(await checkIsFirebaseAdmin(user))) return false;

  const safeId = sanitizeDocId(id, 'santri');
  const path = `applicants/${safeId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'applicants', safeId));
    if (registrationNumber) {
      const safeReg = sanitizeDocId(registrationNumber, 'PSB');
      batch.delete(doc(db, 'applicant_status', safeReg));
    }
    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchFirestoreWebVersions(): Promise<WebVersionEntry[] | null> {
  if (!isFirebaseConfigured()) return null;
  const user = auth.currentUser;
  if (!user || !(await checkIsFirebaseAdmin(user))) return null;

  const path = 'web_versions';
  try {
    const q = query(collection(db, 'web_versions'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id || d.id),
        versionTag: String(data.versionTag || 'v2027.9.2'),
        title: String(data.title || ''),
        category: (data.category as WebVersionEntry['category']) || 'Pembaruan Sistem',
        summary: String(data.summary || ''),
        changes: Array.isArray(data.changes) ? (data.changes as string[]) : [],
        source: (data.source as WebVersionEntry['source']) || 'manual_admin',
        buildFingerprint:
          typeof data.buildFingerprint === 'string' ? data.buildFingerprint : undefined,
        recordedAt: String(data.recordedAt || new Date().toISOString()),
        recordedBy: String(data.recordedBy || 'Panitia PSB (Admin)')
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveFirestoreWebVersion(entry: WebVersionEntry): Promise<boolean> {
  if (!isFirebaseConfigured()) return false;
  const user = auth.currentUser;
  if (!user || !(await checkIsFirebaseAdmin(user))) return false;

  const safeId = sanitizeDocId(entry.id, 'ver');
  const path = `web_versions/${safeId}`;
  try {
    await setDoc(
      doc(db, 'web_versions', safeId),
      stripUndefinedDeep({
        id: safeId,
        versionTag: clampStr(entry.versionTag, 40, 'v2027.9.3'),
        title: clampStr(entry.title, 200, 'Pembaruan Aplikasi'),
        category: entry.category || 'Pembaruan Fitur',
        summary: clampStr(entry.summary, 1000),
        changes: (Array.isArray(entry.changes) ? entry.changes : [])
          .slice(0, 30)
          .map((c) => clampStr(c, 500)),
        source: entry.source || 'manual_admin',
        buildFingerprint: clampStr(entry.buildFingerprint, 80),
        recordedAt: clampStr(entry.recordedAt, 60, new Date().toISOString()),
        recordedBy: clampStr(entry.recordedBy, 120, 'Panitia PSB (Admin)'),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      })
    );
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteFirestoreWebVersion(id: string): Promise<boolean> {
  if (!isFirebaseConfigured()) return false;
  const user = auth.currentUser;
  if (!user || !(await checkIsFirebaseAdmin(user))) return false;

  const safeId = sanitizeDocId(id, 'ver');
  const path = `web_versions/${safeId}`;
  try {
    await deleteDoc(doc(db, 'web_versions', safeId));
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchFirestoreWaQueue(): Promise<WhatsAppQueueItem[] | null> {
  if (!isFirebaseConfigured()) return null;
  const user = auth.currentUser;
  if (!user || !(await checkIsFirebaseAdmin(user))) return null;

  const path = 'wa_queue';
  try {
    const q = query(collection(db, 'wa_queue'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id || d.id),
        applicantId: String(data.applicantId || ''),
        registrationNumber: String(data.registrationNumber || ''),
        recipientName: String(data.recipientName || ''),
        whatsapp: String(data.whatsapp || ''),
        templateName: String(data.templateName || ''),
        message: String(data.message || ''),
        status: (data.status as WhatsAppQueueItem['status']) || 'Antrean',
        error: typeof data.error === 'string' ? data.error : undefined,
        queuedAt: String(data.queuedAt || new Date().toISOString()),
        sentAt: typeof data.sentAt === 'string' ? data.sentAt : undefined
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveFirestoreWaQueueItems(items: WhatsAppQueueItem[]): Promise<boolean> {
  if (!isFirebaseConfigured() || items.length === 0) return false;
  const user = auth.currentUser;
  if (!user || !(await checkIsFirebaseAdmin(user))) return false;

  const path = 'wa_queue';
  try {
    const batch = writeBatch(db);
    for (const item of items.slice(0, 50)) {
      const safeId = sanitizeDocId(item.id, 'waq');
      const ref = doc(db, 'wa_queue', safeId);
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        batch.update(
          ref,
          stripUndefinedDeep({
            status: item.status || 'Antrean',
            error: clampStr(item.error, 500),
            sentAt: clampStr(item.sentAt, 60),
            updatedAt: serverTimestamp()
          })
        );
      } else {
        batch.set(
          ref,
          stripUndefinedDeep({
            id: safeId,
            applicantId: sanitizeDocId(item.applicantId, 'santri'),
            registrationNumber: clampStr(item.registrationNumber, 60, '-'),
            recipientName: clampStr(item.recipientName, 200, 'Wali Santri'),
            whatsapp: clampStr(item.whatsapp, 40, '-'),
            templateName: clampStr(item.templateName, 120, 'Pengumuman'),
            message: clampStr(item.message, 4000, '-'),
            status: item.status || 'Antrean',
            error: clampStr(item.error, 500),
            queuedAt: clampStr(item.queuedAt, 60, new Date().toISOString()),
            sentAt: clampStr(item.sentAt, 60),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          })
        );
      }
    }
    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteFirestoreWaQueueItem(id: string): Promise<boolean> {
  if (!isFirebaseConfigured()) return false;
  const user = auth.currentUser;
  if (!user || !(await checkIsFirebaseAdmin(user))) return false;

  const safeId = sanitizeDocId(id, 'waq');
  const path = `wa_queue/${safeId}`;
  try {
    await deleteDoc(doc(db, 'wa_queue', safeId));
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface FirebaseDiagnoseResult {
  configured: boolean;
  projectId: string;
  databaseId: string;
  firestoreReachable: boolean;
  configExistsInCloud: boolean;
  signedIn: boolean;
  userEmail: string | null;
  emailVerified: boolean;
  isAdmin: boolean;
  overallReady: boolean;
  recommendation: string;
}

export async function diagnoseFirebaseCloudSync(): Promise<FirebaseDiagnoseResult> {
  const configured = isFirebaseConfigured();
  const user = auth.currentUser;
  const signedIn = Boolean(user);
  const userEmail = user?.email || null;
  const emailVerified = Boolean(user?.emailVerified);
  const isAdmin = await checkIsFirebaseAdmin(user);

  let firestoreReachable = false;
  let configExistsInCloud = false;

  if (configured) {
    try {
      const snap = await getDocFromServer(doc(db, 'psb_public', 'config'));
      firestoreReachable = true;
      configExistsInCloud = snap.exists();
    } catch (error) {
      const msg = error instanceof Error ? error.message.toLowerCase() : '';
      firestoreReachable = !msg.includes('client is offline');
    }
  }

  const overallReady = configured && firestoreReachable && isAdmin;
  let recommendation = '';
  if (overallReady) {
    recommendation =
      'Firebase Firestore Cloud aktif penuh! Setiap perubahan di Panel Admin otomatis tersimpan ke cloud dan langsung muncul real-time di semua browser/HP (termasuk di Vercel tanpa Environment Variable manual).';
  } else if (!configured) {
    recommendation = 'Konfigurasi Firebase belum ditemukan.';
  } else if (!firestoreReachable) {
    recommendation =
      'Browser sedang offline atau koneksi ke server Firebase terputus. Periksa koneksi internet Anda.';
  } else if (!signedIn) {
    const preferredEmail = getPreferredAdminGoogleEmail();
    recommendation = `Database Firebase sudah online! Klik "Masuk Google" di Panel Admin menggunakan akun yang ditentukan (${preferredEmail}) agar data pendaftaran & pembaruan portal tersimpan ke Cloud dan dapat diakses dari perangkat mana pun.`;
  } else if (!isAdmin) {
    const preferredEmail = getPreferredAdminGoogleEmail();
    recommendation = `Anda masuk sebagai ${userEmail || 'akun non-admin'}. Gunakan akun Google Admin yang ditentukan (${preferredEmail}) atau daftarkan email tersebut di daftar Akun Google Admin.`;
  }

  return {
    configured,
    projectId: FIREBASE_PROJECT_ID,
    databaseId: FIREBASE_DATABASE_ID,
    firestoreReachable,
    configExistsInCloud,
    signedIn,
    userEmail,
    emailVerified,
    isAdmin,
    overallReady,
    recommendation
  };
}
