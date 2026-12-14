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
  Timestamp
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isVerifiedFirebaseAdminUser,
  OperationType,
  PRIMARY_ADMIN_EMAIL
} from '../firebase';
import {
  PSBConfig,
  SantriApplicant,
  UploadedDocumentMeta,
  WebVersionEntry,
  WhatsAppQueueItem
} from '../types';

const PORTAL_CONFIG_COLLECTION = 'portal_config';
const PORTAL_CONFIG_DOC_ID = 'main';
const APPLICANTS_COLLECTION = 'applicants';
const WA_QUEUE_COLLECTION = 'wa_queue';
const WEB_VERSIONS_COLLECTION = 'web_versions';
const ADMINS_COLLECTION = 'admins';

function toSafeFirestoreId(raw: string, fallbackPrefix = 'item'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned || `${fallbackPrefix}_${Date.now()}`;
}

function clampString(value: unknown, maxLen: number, fallback = ''): string {
  const s = typeof value === 'string' ? value : value == null ? fallback : String(value);
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function toIsoFromField(val: unknown, fallbackIso?: string): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof (val as any).toDate === 'function') {
    try {
      return (val as any).toDate().toISOString();
    } catch {
      // ignore
    }
  }
  if (typeof val === 'string' && val.trim()) {
    return val;
  }
  return fallbackIso || new Date().toISOString();
}

export async function canCurrentUserWriteAdminFirestore(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  if (isVerifiedFirebaseAdminUser(user)) return true;
  try {
    const adminSnap = await getDoc(doc(db, ADMINS_COLLECTION, user.uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

export function getFirebaseCloudStatus(): {
  configured: boolean;
  signedIn: boolean;
  emailVerified: boolean;
  email: string | null;
  isPrimaryAdmin: boolean;
} {
  const user = auth.currentUser;
  return {
    configured: true,
    signedIn: Boolean(user),
    emailVerified: Boolean(user?.emailVerified),
    email: user?.email || null,
    isPrimaryAdmin: isVerifiedFirebaseAdminUser(user)
  };
}

function buildPortalConfigPayload(
  config: PSBConfig,
  uid: string,
  existingCreatedAt?: unknown
): Record<string, unknown> {
  const nowIso = config.updatedAt || new Date().toISOString();
  const safeLogo =
    config.logoUrl && config.logoUrl.length <= 240000
      ? config.logoUrl
      : 'https://trubusiman.sch.id/wp-content/uploads/2023/02/Desain-tanpa-judul.png';

  const safeAnnouncements = Array.isArray(config.announcements)
    ? config.announcements.slice(0, 30)
    : [];
  const safeTimeline = Array.isArray(config.timeline) ? config.timeline.slice(0, 20) : [];

  const payload: Record<string, unknown> = {
    institutionName: clampString(config.institutionName, 200, 'Pondok Pesantren Trubus Iman'),
    institutionSubtitle: clampString(
      config.institutionSubtitle,
      250,
      "Berfikir Modern, Berakhlak Al-Qur'an"
    ),
    academicYear: clampString(config.academicYear, 50, '2027-2028'),
    logoUrl: safeLogo,
    heroHeading: clampString(config.heroHeading, 250),
    heroSubheading: clampString(config.heroSubheading, 500),
    registrationOpenDate: clampString(config.registrationOpenDate, 64),
    registrationCloseDate: clampString(config.registrationCloseDate, 64),
    isRegistrationOpen: Boolean(config.isRegistrationOpen),
    announcements: safeAnnouncements,
    timeline: safeTimeline,
    contact: config.contact || {},
    clientUpdatedAt: clampString(nowIso, 64),
    updatedByUid: toSafeFirestoreId(uid, 'admin'),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  if (config.socialLinks && typeof config.socialLinks === 'object') {
    payload.socialLinks = config.socialLinks;
  }
  if (config.formConfig && typeof config.formConfig === 'object') {
    payload.formConfig = config.formConfig;
  }
  return payload;
}

function mapPortalConfigDoc(data: Record<string, any>): Partial<PSBConfig> {
  const resolvedUpdatedAt =
    typeof data.clientUpdatedAt === 'string' && data.clientUpdatedAt
      ? data.clientUpdatedAt
      : toIsoFromField(data.updatedAt);

  return {
    institutionName: data.institutionName,
    institutionSubtitle: data.institutionSubtitle,
    academicYear: data.academicYear,
    logoUrl: data.logoUrl,
    heroHeading: data.heroHeading,
    heroSubheading: data.heroSubheading,
    registrationOpenDate: data.registrationOpenDate,
    registrationCloseDate: data.registrationCloseDate,
    isRegistrationOpen: Boolean(data.isRegistrationOpen),
    announcements: Array.isArray(data.announcements) ? data.announcements : undefined,
    timeline: Array.isArray(data.timeline) ? data.timeline : undefined,
    contact: data.contact,
    socialLinks: data.socialLinks,
    formConfig: data.formConfig,
    updatedAt: resolvedUpdatedAt
  };
}

export async function fetchFirestorePortalConfig(): Promise<Partial<PSBConfig> | null> {
  const docPath = `${PORTAL_CONFIG_COLLECTION}/${PORTAL_CONFIG_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, PORTAL_CONFIG_COLLECTION, PORTAL_CONFIG_DOC_ID));
    if (!snap.exists()) return null;
    return mapPortalConfigDoc(snap.data() as Record<string, any>);
  } catch (error) {
    // Non-fatal fallback on offline/first boot, while logging structured info on permission failure
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission')) {
      handleFirestoreError(error, OperationType.GET, docPath);
    }
    return null;
  }
}

export function subscribeToFirestorePortalConfig(
  onUpdate: (configPartial: Partial<PSBConfig>) => void
): () => void {
  const docPath = `${PORTAL_CONFIG_COLLECTION}/${PORTAL_CONFIG_DOC_ID}`;
  const docRef = doc(db, PORTAL_CONFIG_COLLECTION, PORTAL_CONFIG_DOC_ID);
  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) return;
      onUpdate(mapPortalConfigDoc(snap.data() as Record<string, any>));
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, docPath);
    }
  );
}

export async function saveFirestorePortalConfig(
  config: PSBConfig
): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user || !(await canCurrentUserWriteAdminFirestore())) {
    return {
      ok: false,
      error: `Masuk dengan Akun Google Admin (${PRIMARY_ADMIN_EMAIL}) pada Panel Admin untuk mengaktifkan simpan cloud otomatis lintas perangkat.`
    };
  }

  const docPath = `${PORTAL_CONFIG_COLLECTION}/${PORTAL_CONFIG_DOC_ID}`;
  const docRef = doc(db, PORTAL_CONFIG_COLLECTION, PORTAL_CONFIG_DOC_ID);

  try {
    const existingSnap = await getDoc(docRef);
    const existingCreatedAt = existingSnap.exists()
      ? (existingSnap.data() as Record<string, any>).createdAt
      : undefined;

    const payload = buildPortalConfigPayload(config, user.uid, existingCreatedAt);
    await setDoc(docRef, payload);
    return { ok: true };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    } catch (wrappedErr: any) {
      return {
        ok: false,
        error: wrappedErr?.message || 'Gagal menyimpan konfigurasi ke Firestore.'
      };
    }
  }
}

const APPLICANT_OPTIONAL_STRING_LIMITS: Array<[keyof SantriApplicant, number]> = [
  ['nisn', 32],
  ['targetClass', 80],
  ['birthPlace', 100],
  ['birthDate', 32],
  ['email', 150],
  ['address', 500],
  ['city', 100],
  ['province', 100],
  ['previousSchool', 200],
  ['previousSchoolNpsn', 32],
  ['previousSchoolAddress', 300],
  ['fatherName', 150],
  ['fatherBirthPlace', 100],
  ['fatherBirthDate', 32],
  ['fatherProfession', 120],
  ['fatherEducation', 80],
  ['fatherIncome', 80],
  ['motherName', 150],
  ['motherBirthPlace', 100],
  ['motherBirthDate', 32],
  ['motherProfession', 120],
  ['motherEducation', 80],
  ['motherIncome', 80],
  ['organization', 200],
  ['angketTujuan', 1000],
  ['angketKemauan', 100],
  ['angketPernahPondok', 100],
  ['angketPernahUjian', 100],
  ['angketSaudara', 300],
  ['angketPenanggungJawab', 200],
  ['angketPenyakitDahulu', 500],
  ['angketPenyakitMenular', 500],
  ['angketBelumDiterima', 500],
  ['healthPenyakitTertentu', 500],
  ['healthRawatInap', 100],
  ['healthRawatInapKapan', 150],
  ['healthDiagnosa', 300],
  ['healthOperasi', 300],
  ['healthAlergi', 300],
  ['healthKulit', 300],
  ['healthEpilepsi', 150],
  ['healthPengobatan', 300],
  ['healthObatRutin', 300],
  ['healthRiwayatMenular', 300],
  ['healthPenyakitBawaan', 300],
  ['healthGigi', 300],
  ['bsiVaNumber', 64],
  ['examQueueNumber', 64],
  ['waSentAt', 64],
  ['waLastTemplate', 150],
  ['waLastError', 500],
  ['agreementAcceptedAt', 64],
  ['agreementStatementSnapshot', 4000],
  ['driveDossierFileId', 200],
  ['driveDossierLink', 1000]
];

function sanitizeApplicantDocuments(docs: UploadedDocumentMeta[]): UploadedDocumentMeta[] {
  if (!Array.isArray(docs)) return [];
  return docs.slice(0, 30).map((d) => ({
    docType: clampString(d.docType, 64),
    label: clampString(d.label, 120),
    fileName: clampString(d.fileName, 200),
    fileSize: Number.isFinite(Number(d.fileSize)) ? Number(d.fileSize) : 0,
    mimeType: clampString(d.mimeType, 100),
    driveFileId: d.driveFileId ? clampString(d.driveFileId, 200) : '',
    driveWebViewLink:
      d.driveWebViewLink && !d.driveWebViewLink.startsWith('data:')
        ? clampString(d.driveWebViewLink, 1000)
        : '',
    uploadedAt: clampString(d.uploadedAt, 64)
  }));
}

function buildApplicantPayload(
  applicant: SantriApplicant,
  uid: string,
  existingOwnerUid?: string,
  existingCreatedAt?: unknown
): Record<string, unknown> {
  const safeId = toSafeFirestoreId(applicant.id, 'santri');
  const stageNum = Math.min(6, Math.max(1, Math.round(Number(applicant.currentStage || 1))));
  const verificationStatus =
    applicant.verificationStatus === 'Terverifikasi' ||
    applicant.verificationStatus === 'Perlu Perbaikan'
      ? applicant.verificationStatus
      : 'Menunggu Verifikasi';
  const graduationStatus =
    applicant.graduationStatus === 'Lulus Seleksi' ||
    applicant.graduationStatus === 'Cadangan' ||
    applicant.graduationStatus === 'Tidak Lulus'
      ? applicant.graduationStatus
      : 'Belum Ditentukan';

  const payload: Record<string, unknown> = {
    id: safeId,
    ownerUid: toSafeFirestoreId(existingOwnerUid || uid, 'owner'),
    registrationNumber: clampString(applicant.registrationNumber, 64),
    fullName: clampString(applicant.fullName, 150, 'Calon Santri'),
    nik: clampString(applicant.nik, 32),
    gender: applicant.gender === 'Putri' ? 'Putri' : 'Putra',
    level: clampString(applicant.level, 80, 'MTs'),
    parentName: clampString(applicant.parentName, 150),
    whatsapp: clampString(applicant.whatsapp, 40),
    currentStage: stageNum,
    verificationStatus,
    graduationStatus,
    documents: sanitizeApplicantDocuments(applicant.documents),
    clientCreatedAt: clampString(applicant.createdAt || new Date().toISOString(), 64),
    clientUpdatedAt: clampString(applicant.updatedAt || new Date().toISOString(), 64),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  for (const [key, maxLen] of APPLICANT_OPTIONAL_STRING_LIMITS) {
    const val = applicant[key];
    if (typeof val === 'string') {
      payload[key as string] = clampString(val, maxLen);
    }
  }

  if (typeof applicant.paymentProofUrl === 'string') {
    payload.paymentProofUrl = applicant.paymentProofUrl.startsWith('data:')
      ? clampString(applicant.paymentProofUrl, 45000)
      : clampString(applicant.paymentProofUrl, 1000);
  }
  if (typeof applicant.isPaymentVerified === 'boolean') {
    payload.isPaymentVerified = applicant.isPaymentVerified;
  }
  if (
    applicant.waSentStatus === 'Belum Dikirim' ||
    applicant.waSentStatus === 'Antrean' ||
    applicant.waSentStatus === 'Sudah Dikirim' ||
    applicant.waSentStatus === 'Gagal'
  ) {
    payload.waSentStatus = applicant.waSentStatus;
  }
  if (typeof applicant.agreementAccepted === 'boolean') {
    payload.agreementAccepted = applicant.agreementAccepted;
  }
  if (typeof applicant.examScore === 'number' && Number.isFinite(applicant.examScore)) {
    payload.examScore = applicant.examScore;
  }
  if (applicant.examScores && typeof applicant.examScores === 'object') {
    payload.examScores = applicant.examScores;
  }
  if (applicant.interview && typeof applicant.interview === 'object') {
    payload.interview = applicant.interview;
  }
  if (applicant.reRegistration && typeof applicant.reRegistration === 'object') {
    const rr = { ...applicant.reRegistration };
    if (typeof rr.proofUrl === 'string' && rr.proofUrl.length > 45000) {
      rr.proofUrl = '';
    }
    payload.reRegistration = rr;
  }

  return payload;
}

function mapApplicantDoc(data: Record<string, any>): SantriApplicant {
  const {
    ownerUid: _ownerUid,
    clientCreatedAt,
    clientUpdatedAt,
    createdAt,
    updatedAt,
    ...rest
  } = data;
  return {
    ...(rest as SantriApplicant),
    createdAt:
      typeof clientCreatedAt === 'string' && clientCreatedAt
        ? clientCreatedAt
        : toIsoFromField(createdAt),
    updatedAt:
      typeof clientUpdatedAt === 'string' && clientUpdatedAt
        ? clientUpdatedAt
        : toIsoFromField(updatedAt)
  };
}

export async function fetchFirestoreApplicants(): Promise<SantriApplicant[] | null> {
  if (!(await canCurrentUserWriteAdminFirestore())) return null;
  try {
    const q = query(collection(db, APPLICANTS_COLLECTION), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapApplicantDoc(d.data() as Record<string, any>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, APPLICANTS_COLLECTION);
  }
}

export function subscribeToFirestoreApplicants(
  onList: (list: SantriApplicant[]) => void
): () => void {
  const user = auth.currentUser;
  if (!user || !isVerifiedFirebaseAdminUser(user)) {
    return () => {};
  }
  const q = query(collection(db, APPLICANTS_COLLECTION), limit(500));
  return onSnapshot(
    q,
    (snap) => {
      onList(snap.docs.map((d) => mapApplicantDoc(d.data() as Record<string, any>)));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, APPLICANTS_COLLECTION);
    }
  );
}

export async function upsertFirestoreApplicant(
  applicant: SantriApplicant
): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, error: 'Akun Google belum terhubung.' };
  }
  const safeId = toSafeFirestoreId(applicant.id, 'santri');
  const docPath = `${APPLICANTS_COLLECTION}/${safeId}`;
  const docRef = doc(db, APPLICANTS_COLLECTION, safeId);
  try {
    const existingSnap = await getDoc(docRef);
    const existingData = existingSnap.exists()
      ? (existingSnap.data() as Record<string, any>)
      : undefined;
    const payload = buildApplicantPayload(
      { ...applicant, id: safeId },
      user.uid,
      existingData?.ownerUid,
      existingData?.createdAt
    );
    await setDoc(docRef, payload);
    return { ok: true };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    } catch (wrappedErr: any) {
      return { ok: false, error: wrappedErr?.message || 'Gagal menulis data santri ke Firestore.' };
    }
  }
}

export async function deleteFirestoreApplicant(id: string): Promise<boolean> {
  if (!(await canCurrentUserWriteAdminFirestore())) return false;
  const safeId = toSafeFirestoreId(id, 'santri');
  const docPath = `${APPLICANTS_COLLECTION}/${safeId}`;
  try {
    await deleteDoc(doc(db, APPLICANTS_COLLECTION, safeId));
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function fetchFirestoreWaQueue(): Promise<WhatsAppQueueItem[] | null> {
  if (!(await canCurrentUserWriteAdminFirestore())) return null;
  try {
    const q = query(collection(db, WA_QUEUE_COLLECTION), limit(300));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, any>;
      return {
        id: data.id,
        applicantId: data.applicantId,
        registrationNumber: data.registrationNumber,
        recipientName: data.recipientName,
        whatsapp: data.whatsapp,
        templateName: data.templateName,
        message: data.message,
        status: data.status,
        error: data.error,
        queuedAt: data.queuedAt,
        sentAt: data.sentAt
      } as WhatsAppQueueItem;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, WA_QUEUE_COLLECTION);
  }
}

export async function syncFirestoreWaQueue(queue: WhatsAppQueueItem[]): Promise<void> {
  const user = auth.currentUser;
  if (!user || !(await canCurrentUserWriteAdminFirestore())) return;
  const limited = queue.slice(0, 150);
  for (const item of limited) {
    const safeId = toSafeFirestoreId(item.id, 'waq');
    const docPath = `${WA_QUEUE_COLLECTION}/${safeId}`;
    try {
      const ref = doc(db, WA_QUEUE_COLLECTION, safeId);
      const existingSnap = await getDoc(ref);
      const existingData = existingSnap.exists()
        ? (existingSnap.data() as Record<string, any>)
        : undefined;
      const payload: Record<string, unknown> = {
        id: safeId,
        applicantId: toSafeFirestoreId(item.applicantId, 'santri'),
        registrationNumber: clampString(item.registrationNumber, 64),
        recipientName: clampString(item.recipientName, 150),
        whatsapp: clampString(item.whatsapp, 40),
        templateName: clampString(item.templateName, 120),
        message: clampString(item.message, 2000),
        status:
          item.status === 'Sudah Dikirim' || item.status === 'Gagal' ? item.status : 'Antrean',
        queuedAt: clampString(item.queuedAt || new Date().toISOString(), 64),
        ownerUid: existingData?.ownerUid || toSafeFirestoreId(user.uid, 'admin'),
        createdAt: existingData?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      if (item.error) payload.error = clampString(item.error, 500);
      if (item.sentAt) payload.sentAt = clampString(item.sentAt, 64);
      await setDoc(ref, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    }
  }
}

export async function fetchFirestoreWebVersions(): Promise<WebVersionEntry[] | null> {
  if (!(await canCurrentUserWriteAdminFirestore())) return null;
  try {
    const q = query(collection(db, WEB_VERSIONS_COLLECTION), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, any>;
      return {
        id: data.id,
        versionTag: data.versionTag,
        title: data.title,
        category: data.category,
        summary: data.summary,
        changes: Array.isArray(data.changes) ? data.changes : [],
        source: data.source,
        buildFingerprint: data.buildFingerprint,
        recordedAt: data.recordedAt,
        recordedBy: data.recordedBy
      } as WebVersionEntry;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, WEB_VERSIONS_COLLECTION);
  }
}

export async function upsertFirestoreWebVersion(entry: WebVersionEntry): Promise<void> {
  const user = auth.currentUser;
  if (!user || !(await canCurrentUserWriteAdminFirestore())) return;
  const safeId = toSafeFirestoreId(entry.id, 'ver');
  const docPath = `${WEB_VERSIONS_COLLECTION}/${safeId}`;
  try {
    const ref = doc(db, WEB_VERSIONS_COLLECTION, safeId);
    const existingSnap = await getDoc(ref);
    const existingData = existingSnap.exists()
      ? (existingSnap.data() as Record<string, any>)
      : undefined;
    const payload: Record<string, unknown> = {
      id: safeId,
      versionTag: clampString(entry.versionTag, 64),
      title: clampString(entry.title, 200),
      category: clampString(entry.category, 80),
      summary: clampString(entry.summary, 1000),
      changes: Array.isArray(entry.changes)
        ? entry.changes.slice(0, 30).map((c) => clampString(c, 300))
        : [],
      source: clampString(entry.source, 40),
      recordedAt: clampString(entry.recordedAt || new Date().toISOString(), 64),
      recordedBy: clampString(entry.recordedBy || PRIMARY_ADMIN_EMAIL, 150),
      ownerUid: existingData?.ownerUid || toSafeFirestoreId(user.uid, 'admin'),
      createdAt: existingData?.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    if (entry.buildFingerprint) {
      payload.buildFingerprint = clampString(entry.buildFingerprint, 64);
    }
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function syncAllAdminStateToFirestore(params: {
  config: PSBConfig;
  applicants: SantriApplicant[];
  waQueue?: WhatsAppQueueItem[];
  versions?: WebVersionEntry[];
}): Promise<{ ok: boolean; syncedApplicants: number; error?: string }> {
  if (!(await canCurrentUserWriteAdminFirestore())) {
    return {
      ok: false,
      syncedApplicants: 0,
      error: `Belum login Google Admin (${PRIMARY_ADMIN_EMAIL}).`
    };
  }
  const cfgRes = await saveFirestorePortalConfig(params.config);
  if (!cfgRes.ok) {
    return { ok: false, syncedApplicants: 0, error: cfgRes.error };
  }
  let count = 0;
  for (const app of params.applicants.slice(0, 200)) {
    const res = await upsertFirestoreApplicant(app);
    if (res.ok) count += 1;
  }
  if (Array.isArray(params.waQueue) && params.waQueue.length > 0) {
    await syncFirestoreWaQueue(params.waQueue);
  }
  if (Array.isArray(params.versions) && params.versions.length > 0) {
    for (const v of params.versions.slice(0, 30)) {
      await upsertFirestoreWebVersion(v);
    }
  }
  return { ok: true, syncedApplicants: count };
}
