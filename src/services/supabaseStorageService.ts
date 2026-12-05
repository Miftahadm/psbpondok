import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  PSBConfig,
  SantriApplicant,
  UploadedDocumentMeta,
  WebVersionEntry,
  WhatsAppApiPublicConfig,
  WhatsAppQueueItem
} from '../types';

declare const __PSB_SUPABASE_URL__: string;
declare const __PSB_SUPABASE_ANON_KEY__: string;
declare const __PSB_SUPABASE_BUCKET__: string;

export const SUPABASE_ADMIN_ACCOUNT = 'kaizura01@gmail.com';
export const DEFAULT_SUPABASE_BUCKET =
  (typeof __PSB_SUPABASE_BUCKET__ !== 'undefined' && __PSB_SUPABASE_BUCKET__) ||
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_SUPABASE_BUCKET_NAME) ||
  'psb-trubus-iman-2027-2028';
export const CLOUD_CONFIG_SNAPSHOT_FILE = 'PSB_Trubus_Iman_Config_Snapshot.json';
export const CLOUD_APPLICANTS_SNAPSHOT_FILE = 'PSB_Trubus_Iman_Applicants_Snapshot.json';
export const CLOUD_STORE_SNAPSHOT_FILE = 'PSB_Trubus_Iman_Store_Snapshot.json';
export const CLOUD_VERSIONS_SNAPSHOT_FILE = 'PSB_Trubus_Iman_Versions_Snapshot.json';
export const CLOUD_WA_SNAPSHOT_FILE = 'PSB_Trubus_Iman_WA_Snapshot.json';

const LOCAL_SUPABASE_FILES_KEY = 'psb_trubus_iman_supabase_files_v1';
const LOCAL_SUPABASE_CONNECTED_KEY = 'psb_trubus_iman_supabase_connected_v1';

export interface SupabaseFileItem {
  id: string;
  name: string;
  bucketName: string;
  adminEmail: string;
  mimeType: string;
  webViewLink?: string;
  createdTime?: string;
  size?: string;
  dataUrl?: string;
}

// Initialize @supabase/supabase-js client if VITE_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL / SUPABASE_URL are configured
const envSupabaseUrl =
  (typeof import.meta !== 'undefined' &&
    ((import.meta as any).env?.VITE_SUPABASE_URL ||
      (import.meta as any).env?.NEXT_PUBLIC_SUPABASE_URL)) ||
  (typeof __PSB_SUPABASE_URL__ !== 'undefined' ? __PSB_SUPABASE_URL__ : '') ||
  '';
const envSupabaseAnonKey =
  (typeof import.meta !== 'undefined' &&
    ((import.meta as any).env?.VITE_SUPABASE_ANON_KEY ||
      (import.meta as any).env?.NEXT_PUBLIC_SUPABASE_ANON_KEY)) ||
  (typeof __PSB_SUPABASE_ANON_KEY__ !== 'undefined' ? __PSB_SUPABASE_ANON_KEY__ : '') ||
  '';

let supabaseClient: SupabaseClient | null = null;
if (
  envSupabaseUrl &&
  envSupabaseAnonKey &&
  envSupabaseUrl.startsWith('http') &&
  !envSupabaseUrl.includes('your-project-id') &&
  !envSupabaseAnonKey.includes('your-supabase-anon-key')
) {
  try {
    supabaseClient = createClient(envSupabaseUrl, envSupabaseAnonKey);
  } catch {
    supabaseClient = null;
  }
}

let isConnectedInMemory = true;

function getLocalSupabaseFiles(): SupabaseFileItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_SUPABASE_FILES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function saveLocalSupabaseFiles(files: SupabaseFileItem[]) {
  try {
    // Store metadata in localStorage (strip oversized base64 if needed to prevent quota errors)
    const compact = files.map((f) => ({
      ...f,
      dataUrl: f.dataUrl && f.dataUrl.length < 350000 ? f.dataUrl : undefined
    }));
    localStorage.setItem(LOCAL_SUPABASE_FILES_KEY, JSON.stringify(compact));
  } catch {
    // ignore quota errors
  }
}

export function initSupabaseConnection(): void {
  try {
    const savedState = localStorage.getItem(LOCAL_SUPABASE_CONNECTED_KEY);
    if (savedState === 'false') {
      isConnectedInMemory = false;
    } else {
      isConnectedInMemory = true;
      localStorage.setItem(LOCAL_SUPABASE_CONNECTED_KEY, 'true');
    }
  } catch {
    isConnectedInMemory = true;
  }
}

export function isSupabaseConnected(): boolean {
  return isConnectedInMemory;
}

export function isCloudSupabaseConfigured(): boolean {
  return Boolean(supabaseClient);
}

export function getSupabaseAdminEmail(): string {
  return SUPABASE_ADMIN_ACCOUNT;
}

export async function connectSupabaseAdminAccount(
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<{
  adminEmail: string;
  bucketName: string;
  connected: boolean;
}> {
  isConnectedInMemory = true;
  try {
    localStorage.setItem(LOCAL_SUPABASE_CONNECTED_KEY, 'true');
  } catch {
    // ignore
  }

  const cleanBucket = (bucketName || DEFAULT_SUPABASE_BUCKET)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');

  try {
    const res = await fetch('/api/supabase/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        adminEmail: SUPABASE_ADMIN_ACCOUNT,
        bucketName: cleanBucket
      })
    });
    if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
      const data = await res.json();
      return {
        adminEmail: data.adminEmail || SUPABASE_ADMIN_ACCOUNT,
        bucketName: data.bucketName || cleanBucket,
        connected: true
      };
    }
  } catch {
    // fallback for static deployment
  }

  return {
    adminEmail: SUPABASE_ADMIN_ACCOUNT,
    bucketName: cleanBucket,
    connected: true
  };
}

export async function disconnectSupabaseAdminAccount(): Promise<void> {
  isConnectedInMemory = false;
  try {
    localStorage.setItem(LOCAL_SUPABASE_CONNECTED_KEY, 'false');
  } catch {
    // ignore
  }
  if (supabaseClient) {
    try {
      await supabaseClient.auth.signOut();
    } catch {
      // ignore
    }
  }
}

export async function ensureSupabaseBucket(
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<{ id: string; name: string; adminEmail: string }> {
  const cleanBucket = (bucketName || DEFAULT_SUPABASE_BUCKET)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');

  return {
    id: cleanBucket,
    name: cleanBucket,
    adminEmail: SUPABASE_ADMIN_ACCOUNT
  };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca Blob menjadi Data URL.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca Blob.'));
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlob(dataUrl: string, fallbackMime = 'application/octet-stream'): Blob {
  const parts = dataUrl.split(',');
  if (parts.length < 2) {
    return new Blob([dataUrl], { type: fallbackMime });
  }
  const mimeMatch = parts[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : fallbackMime;
  const binaryStr = atob(parts[1]);
  const len = binaryStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/**
 * Generates a visual document image Blob for pre-populated demo applicants
 * so demo santri documents also have real viewable files in Supabase Storage.
 */
async function createFallbackDocumentBlob(
  applicant: SantriApplicant,
  doc: UploadedDocumentMeta
): Promise<{ blob: Blob; mimeType: string; extension: string }> {
  const canvas = document.createElement('canvas');
  const isPhoto = doc.docType === 'foto';
  canvas.width = isPhoto ? 600 : 900;
  canvas.height = isPhoto ? 800 : 1200;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    const textContent = `BERKAS PERSYARATAN PSB PONDOK PESANTREN TRUBUS IMAN\nSupabase Storage (${SUPABASE_ADMIN_ACCOUNT})\nNo. Pendaftaran: ${applicant.registrationNumber}\nNama Santri: ${applicant.fullName}\nJenis Berkas: ${doc.label}\nNama File: ${doc.fileName}`;
    return {
      blob: new Blob([textContent], { type: 'text/plain' }),
      mimeType: 'text/plain',
      extension: '.txt'
    };
  }

  if (isPhoto) {
    const isRed = doc.label.toLowerCase().includes('merah') || applicant.level.includes('SD');
    ctx.fillStyle = isRed ? '#C8102E' : '#0057B7';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(300, 290, 95, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(300, 620, 190, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(6, 48, 30, 0.9)';
    ctx.fillRect(0, 680, 600, 120);

    ctx.fillStyle = '#E5C158';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(applicant.fullName, 300, 725);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '17px monospace';
    ctx.fillText(`${applicant.registrationNumber} · ${doc.label}`, 300, 760);
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#0B4F32';
    ctx.fillRect(0, 0, canvas.width, 160);
    ctx.fillStyle = '#C59B27';
    ctx.fillRect(0, 160, canvas.width, 10);

    ctx.fillStyle = '#E5C158';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('PONDOK PESANTREN TRUBUS IMAN', 50, 65);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '22px sans-serif';
    ctx.fillText('BERKAS PERSYARATAN PENDAFTARAN SANTRI - SANTRIWATI BARU (PSB)', 50, 105);
    ctx.font = '18px monospace';
    ctx.fillText(`Supabase Storage: ${SUPABASE_ADMIN_ACCOUNT} · No. PSB: ${applicant.registrationNumber}`, 50, 138);

    ctx.strokeStyle = '#0B4F32';
    ctx.lineWidth = 3;
    ctx.strokeRect(50, 210, 800, 920);

    ctx.fillStyle = '#0B4F32';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(doc.label.toUpperCase(), 90, 275);

    ctx.fillStyle = '#333333';
    ctx.font = '22px sans-serif';
    const lines = [
      `Nomor Pendaftaran : ${applicant.registrationNumber}`,
      `Nama Calon Santri : ${applicant.fullName}`,
      `NIK / NISN        : ${applicant.nik} / ${applicant.nisn}`,
      `Jenjang & Kategori: ${applicant.level} (${applicant.gender})`,
      `Tempat, Tgl Lahir : ${applicant.birthPlace}, ${applicant.birthDate}`,
      `Nama Orang Tua    : ${applicant.parentName}`,
      `Nomor WhatsApp    : ${applicant.whatsapp}`,
      `Asal Sekolah      : ${applicant.previousSchool}`,
      `Nama File Asli    : ${doc.fileName}`,
      `Akun Supabase     : ${SUPABASE_ADMIN_ACCOUNT}`
    ];

    lines.forEach((line, idx) => {
      ctx.fillText(line, 90, 350 + idx * 52);
    });

    ctx.fillStyle = '#0B4F32';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`TERSINKRONISASI DI SUPABASE STORAGE (${SUPABASE_ADMIN_ACCOUNT})`, 90, 1060);
  }

  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        resolve({
          blob: blob || new Blob([''], { type: 'image/jpeg' }),
          mimeType: 'image/jpeg',
          extension: '.jpg'
        });
      },
      'image/jpeg',
      0.9
    );
  });
}

/**
 * Uploads a Blob to Supabase Storage (both direct @supabase/supabase-js client if configured,
 * and server-side /api/supabase/storage/upload repository for kaizura01@gmail.com).
 */
export async function uploadBlobToSupabase(
  blob: Blob,
  fileName: string,
  mimeType: string,
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<SupabaseFileItem> {
  const cleanBucket = (bucketName || DEFAULT_SUPABASE_BUCKET)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');
  const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const dataUrl = await blobToDataUrl(blob);

  // 1. If a live Supabase client is configured via VITE_SUPABASE_URL, upload directly to Supabase Storage bucket
  if (supabaseClient) {
    try {
      const isJsonSnap =
        safeFileName.endsWith('.json') || (mimeType || '').includes('application/json');
      const uploadOpts = {
        contentType: mimeType || blob.type || 'application/octet-stream',
        cacheControl: isJsonSnap ? '0' : '3600',
        upsert: true
      };
      let { error } = await supabaseClient.storage
        .from(cleanBucket)
        .upload(safeFileName, blob, uploadOpts);

      if (error && /bucket.*not.*found|not found/i.test(error.message || '')) {
        try {
          await supabaseClient.storage.createBucket(cleanBucket, { public: true });
          const retry = await supabaseClient.storage
            .from(cleanBucket)
            .upload(safeFileName, blob, uploadOpts);
          error = retry.error;
        } catch {
          // ignore bucket creation permission errors
        }
      }

      if (!error) {
        const { data: pubData } = supabaseClient.storage
          .from(cleanBucket)
          .getPublicUrl(safeFileName);
        if (pubData?.publicUrl) {
          const item: SupabaseFileItem = {
            id: `${cleanBucket}/${safeFileName}`,
            name: safeFileName,
            bucketName: cleanBucket,
            adminEmail: SUPABASE_ADMIN_ACCOUNT,
            mimeType: mimeType || blob.type || 'application/octet-stream',
            webViewLink: pubData.publicUrl,
            createdTime: new Date().toISOString(),
            size: String(blob.size)
          };
          const existing = getLocalSupabaseFiles().filter((f) => f.name !== safeFileName);
          saveLocalSupabaseFiles([item, ...existing]);
          return item;
        }
      }
    } catch {
      // Fall through to server-side Supabase Storage proxy
    }
  }

  // 2. Upload via server-side Supabase Storage endpoint (/api/supabase/storage/upload)
  try {
    const res = await fetch('/api/supabase/storage/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        adminEmail: SUPABASE_ADMIN_ACCOUNT,
        bucketName: cleanBucket,
        fileName: safeFileName,
        mimeType: mimeType || blob.type || 'application/octet-stream',
        fileSize: blob.size,
        dataUrl
      })
    });

    if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
      const uploaded: SupabaseFileItem = await res.json();
      const existing = getLocalSupabaseFiles().filter((f) => f.name !== uploaded.name);
      saveLocalSupabaseFiles([{ ...uploaded, dataUrl }, ...existing]);
      return uploaded;
    }
  } catch {
    // Fall through to browser local storage fallback
  }

  // 3. Static deployment fallback (e.g., Vercel static bundle)
  const fallbackItem: SupabaseFileItem = {
    id: `sb-${Date.now()}-${safeFileName}`,
    name: safeFileName,
    bucketName: cleanBucket,
    adminEmail: SUPABASE_ADMIN_ACCOUNT,
    mimeType: mimeType || blob.type || 'application/octet-stream',
    webViewLink: dataUrl,
    createdTime: new Date().toISOString(),
    size: String(blob.size),
    dataUrl
  };

  const existing = getLocalSupabaseFiles().filter((f) => f.name !== safeFileName);
  saveLocalSupabaseFiles([fallbackItem, ...existing]);
  return fallbackItem;
}

export async function uploadFileToSupabase(
  file: File,
  bucketName = DEFAULT_SUPABASE_BUCKET,
  customName?: string
): Promise<SupabaseFileItem> {
  return uploadBlobToSupabase(
    file,
    customName || file.name,
    file.type || 'application/octet-stream',
    bucketName
  );
}

export async function uploadApplicantDossierToSupabase(
  applicant: SantriApplicant,
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<SupabaseFileItem> {
  const safeName = applicant.fullName.replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = `Formulir_${applicant.registrationNumber}_${safeName}.json`;

  const cleanApplicant = {
    ...applicant,
    documents: (applicant.documents || []).map((d) => ({
      docType: d.docType,
      label: d.label,
      fileName: d.fileName,
      fileSize: d.fileSize,
      mimeType: d.mimeType,
      driveFileId: d.driveFileId,
      driveWebViewLink: d.driveWebViewLink,
      uploadedAt: d.uploadedAt
    }))
  };

  const dossierContent = JSON.stringify(
    {
      institusi: 'Pondok Pesantren Trubus Iman',
      tahunAjaran: '2027-2028',
      storageProvider: 'Supabase Storage',
      supabaseAdminAccount: SUPABASE_ADMIN_ACCOUNT,
      bucketName,
      exportedAt: new Date().toISOString(),
      dataSantri: cleanApplicant
    },
    null,
    2
  );

  return uploadBlobToSupabase(
    new Blob([dossierContent], { type: 'application/json' }),
    fileName,
    'application/json',
    bucketName
  );
}

/**
 * Uploads all requirement documents (Pas Foto, KK, Akta, KTP Wali, Rapor) AND the JSON registration dossier
 * for a SantriApplicant into the Supabase bucket of kaizura01@gmail.com.
 */
export async function syncApplicantAndDocumentsToSupabase(
  applicant: SantriApplicant,
  bucketName = DEFAULT_SUPABASE_BUCKET,
  forceReupload = false
): Promise<{
  updatedApplicant: SantriApplicant;
  uploadedFilesCount: number;
}> {
  let uploadedFilesCount = 0;
  const safeSantriName = applicant.fullName.replace(/[^a-zA-Z0-9_-]/g, '_');
  const updatedDocs: UploadedDocumentMeta[] = [];

  for (const doc of applicant.documents || []) {
    if (doc.driveFileId && doc.driveWebViewLink && !forceReupload) {
      updatedDocs.push(doc);
      continue;
    }

    let blobToUpload: Blob;
    let finalMimeType = doc.mimeType || 'image/jpeg';
    let targetFileName = `${applicant.registrationNumber}_${safeSantriName}_${doc.docType.toUpperCase()}_${doc.fileName}`;

    if (doc.localDataUrl) {
      blobToUpload = dataUrlToBlob(doc.localDataUrl, finalMimeType);
    } else {
      const generated = await createFallbackDocumentBlob(applicant, doc);
      blobToUpload = generated.blob;
      finalMimeType = generated.mimeType;
      if (
        !targetFileName.toLowerCase().endsWith('.jpg') &&
        !targetFileName.toLowerCase().endsWith('.jpeg')
      ) {
        targetFileName = `${targetFileName.replace(/\.[^.]+$/, '')}${generated.extension}`;
      }
    }

    const uploadedDocFile = await uploadBlobToSupabase(
      blobToUpload,
      targetFileName,
      finalMimeType,
      bucketName
    );
    uploadedFilesCount++;

    updatedDocs.push({
      ...doc,
      driveFileId: uploadedDocFile.id,
      driveWebViewLink: uploadedDocFile.webViewLink
    });
  }

  const applicantWithSyncedDocs: SantriApplicant = {
    ...applicant,
    documents: updatedDocs
  };

  const dossierFile = await uploadApplicantDossierToSupabase(
    applicantWithSyncedDocs,
    bucketName
  );
  uploadedFilesCount++;

  const finalApplicant: SantriApplicant = {
    ...applicantWithSyncedDocs,
    driveDossierFileId: dossierFile.id,
    driveDossierLink: dossierFile.webViewLink
  };

  return {
    updatedApplicant: finalApplicant,
    uploadedFilesCount
  };
}

export async function listSupabaseBucketFiles(
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<SupabaseFileItem[]> {
  const cleanBucket = (bucketName || DEFAULT_SUPABASE_BUCKET)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');

  try {
    const res = await fetch(
      `/api/supabase/storage/files?bucket=${encodeURIComponent(cleanBucket)}`
    );
    if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
      const data = await res.json();
      if (Array.isArray(data.files)) {
        saveLocalSupabaseFiles(data.files);
        return data.files;
      }
    }
  } catch {
    // fallback to local list
  }

  return getLocalSupabaseFiles().filter(
    (f) => !cleanBucket || f.bucketName === cleanBucket
  );
}

export async function deleteSupabaseFile(
  fileIdOrName: string,
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<void> {
  const cleanBucket = (bucketName || DEFAULT_SUPABASE_BUCKET)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');

  if (supabaseClient) {
    try {
      await supabaseClient.storage.from(cleanBucket).remove([fileIdOrName]);
    } catch {
      // ignore
    }
  }

  try {
    await fetch(
      `/api/supabase/storage/files/${encodeURIComponent(fileIdOrName)}?bucket=${encodeURIComponent(cleanBucket)}`,
      {
        method: 'DELETE'
      }
    );
  } catch {
    // ignore
  }

  const remaining = getLocalSupabaseFiles().filter(
    (f) => f.id !== fileIdOrName && f.name !== fileIdOrName
  );
  saveLocalSupabaseFiles(remaining);
}

// ============================================================================
// REAL-TIME CROSS-DEVICE SUPABASE CLOUD SYNC (STORAGE + TABLE + REALTIME)
// ============================================================================
export interface CloudApplicantsPayload {
  updatedAt: string;
  applicants: SantriApplicant[];
  deletedApplicantIds?: Record<string, string>;
}

export interface CloudFullStorePayload {
  config?: PSBConfig;
  applicants?: SantriApplicant[];
  waQueue?: WhatsAppQueueItem[];
  whatsappConfig?: WhatsAppApiPublicConfig;
  versionHistory?: WebVersionEntry[];
  _meta?: {
    lastSavedAt?: string;
    configUpdatedAt?: string;
    deletedApplicantIds?: Record<string, string>;
    schemaVersion?: number;
  };
}

function normalizeBucketName(bucketName?: string): string {
  return (bucketName || DEFAULT_SUPABASE_BUCKET)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');
}

export interface CloudSyncResult {
  ok: boolean;
  error?: string;
  method?: 'storage' | 'table' | 'both';
}

function extractSnapshotTimestampMs(obj: any, fallbackIso?: string): number {
  const candidates = [
    obj?.updatedAt,
    obj?._meta?.configUpdatedAt,
    obj?._meta?.lastSavedAt,
    obj?.driveConfig?.lastSyncedAt,
    fallbackIso
  ];
  for (const val of candidates) {
    if (typeof val === 'string' && val) {
      const ms = new Date(val).getTime();
      if (Number.isFinite(ms) && ms > 0) return ms;
    }
  }
  return 0;
}

async function uploadCloudJsonObjectDetailed(
  fileName: string,
  payload: unknown,
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<CloudSyncResult> {
  if (!supabaseClient) {
    return {
      ok: false,
      error: 'Konfigurasi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY belum terpasang di hosting.'
    };
  }
  const cleanBucket = normalizeBucketName(bucketName);
  const jsonText = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json' });

  const storageTask = (async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const uploadOpts = {
        contentType: 'application/json',
        cacheControl: '0',
        upsert: true
      };
      let { error } = await supabaseClient!.storage
        .from(cleanBucket)
        .upload(fileName, blob, uploadOpts);

      if (error && /bucket.*not.*found|not found/i.test(error.message || '')) {
        try {
          await supabaseClient!.storage.createBucket(cleanBucket, { public: true });
          const retry = await supabaseClient!.storage
            .from(cleanBucket)
            .upload(fileName, blob, uploadOpts);
          error = retry.error;
        } catch {
          // keep original error if anon cannot create bucket
        }
      }

      if (error) {
        return { ok: false, error: error.message || 'Storage upload gagal' };
      }
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Storage upload error' };
    }
  })();

  const tableTask = (async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const { error } = await supabaseClient!
        .from('psb_sync_state')
        .upsert(
          {
            id: fileName,
            payload,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'id' }
        );
      if (error) {
        return { ok: false, error: error.message || 'Table upsert gagal' };
      }
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Table upsert error' };
    }
  })();

  const [storageRes, tableRes] = await Promise.all([storageTask, tableTask]);

  if (storageRes.ok && tableRes.ok) {
    return { ok: true, method: 'both' };
  }
  if (storageRes.ok) {
    return { ok: true, method: 'storage' };
  }
  if (tableRes.ok) {
    return { ok: true, method: 'table' };
  }

  return {
    ok: false,
    error: storageRes.error || tableRes.error || 'Gagal menulis snapshot ke Supabase.'
  };
}

async function uploadCloudJsonObject(
  fileName: string,
  payload: unknown,
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<boolean> {
  const res = await uploadCloudJsonObjectDetailed(fileName, payload, bucketName);
  return res.ok;
}

async function downloadCloudJsonObject<T = any>(
  fileName: string,
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<T | null> {
  if (!supabaseClient) return null;
  const cleanBucket = normalizeBucketName(bucketName);

  const storageTask = (async (): Promise<T | null> => {
    // 1. Try cache-busted public URL fetch first (bypasses CDN edge caching cleanly)
    try {
      const { data: pubData } = supabaseClient!.storage
        .from(cleanBucket)
        .getPublicUrl(fileName);
      if (pubData?.publicUrl) {
        const bustSep = pubData.publicUrl.includes('?') ? '&' : '?';
        const resp = await fetch(`${pubData.publicUrl}${bustSep}t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' }
        });
        if (resp.ok) {
          const parsed = (await resp.json()) as T;
          if (parsed && typeof parsed === 'object') {
            return parsed;
          }
        }
      }
    } catch {
      // Fall through to SDK download
    }

    // 2. Try SDK authenticated Storage download
    try {
      const { data, error } = await supabaseClient!.storage
        .from(cleanBucket)
        .download(fileName);
      if (!error && data) {
        const text = await data.text();
        const parsed = JSON.parse(text) as T;
        if (parsed && typeof parsed === 'object') {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return null;
  })();

  const tableTask = (async (): Promise<{ data: T; updatedAt?: string } | null> => {
    try {
      const { data, error } = await supabaseClient!
        .from('psb_sync_state')
        .select('payload, updated_at')
        .eq('id', fileName)
        .maybeSingle();
      if (!error && data?.payload && typeof data.payload === 'object') {
        return { data: data.payload as T, updatedAt: data.updated_at };
      }
    } catch {
      // ignore
    }
    return null;
  })();

  const [storagePayload, tableRow] = await Promise.all([storageTask, tableTask]);

  if (storagePayload && tableRow?.data) {
    const storageTs = extractSnapshotTimestampMs(storagePayload);
    const tableTs = extractSnapshotTimestampMs(tableRow.data, tableRow.updatedAt);
    return tableTs > storageTs ? tableRow.data : storagePayload;
  }
  if (storagePayload) return storagePayload;
  if (tableRow?.data) return tableRow.data;
  return null;
}

export async function pushCloudConfigSnapshotDetailed(
  config: PSBConfig,
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<CloudSyncResult> {
  if (!supabaseClient) {
    return {
      ok: false,
      error: 'Konfigurasi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY belum terpasang di hosting.'
    };
  }
  const nowIso = new Date().toISOString();
  const stamped: PSBConfig = {
    ...config,
    updatedAt: config.updatedAt || nowIso,
    driveConfig: {
      ...config.driveConfig,
      connectedAdminEmail: SUPABASE_ADMIN_ACCOUNT,
      lastSyncedAt: nowIso
    }
  };
  const res = await uploadCloudJsonObjectDetailed(
    CLOUD_CONFIG_SNAPSHOT_FILE,
    stamped,
    config.driveConfig?.folderName || bucketName
  );
  if (res.ok) {
    void broadcastCloudLiveSync('config');
  }
  return res;
}

export async function pushCloudConfigSnapshot(
  config: PSBConfig,
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<boolean> {
  const res = await pushCloudConfigSnapshotDetailed(config, bucketName);
  return res.ok;
}

export async function fetchCloudConfigSnapshot(
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<PSBConfig | null> {
  const cfg = await downloadCloudJsonObject<PSBConfig>(CLOUD_CONFIG_SNAPSHOT_FILE, bucketName);
  if (cfg && cfg.institutionName) return cfg;
  const storeSnap = await downloadCloudJsonObject<CloudFullStorePayload>(
    CLOUD_STORE_SNAPSHOT_FILE,
    bucketName
  );
  if (storeSnap?.config) return storeSnap.config;
  return null;
}

export async function pushCloudApplicantsSnapshot(
  applicants: SantriApplicant[],
  deletedApplicantIds: Record<string, string> = {},
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<boolean> {
  if (!supabaseClient) return false;
  // Strip huge inline base64 previews ONLY if a document already has a remote Supabase URL,
  // while keeping all essential fields & links intact for every device online.
  const compactApplicants = applicants.map((a) => ({
    ...a,
    documents: (a.documents || []).map((d) => ({
      ...d,
      localDataUrl:
        d.driveWebViewLink && !d.driveWebViewLink.startsWith('data:')
          ? undefined
          : d.localDataUrl && d.localDataUrl.length < 400000
          ? d.localDataUrl
          : undefined
    }))
  }));
  const payload: CloudApplicantsPayload = {
    updatedAt: new Date().toISOString(),
    applicants: compactApplicants,
    deletedApplicantIds
  };
  const ok = await uploadCloudJsonObject(
    CLOUD_APPLICANTS_SNAPSHOT_FILE,
    payload,
    bucketName
  );
  if (ok) {
    void broadcastCloudLiveSync('applicants');
  }
  return ok;
}

export async function fetchCloudApplicantsSnapshot(
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<CloudApplicantsPayload | null> {
  const snap = await downloadCloudJsonObject<CloudApplicantsPayload>(
    CLOUD_APPLICANTS_SNAPSHOT_FILE,
    bucketName
  );
  if (snap && Array.isArray(snap.applicants)) return snap;
  const storeSnap = await downloadCloudJsonObject<CloudFullStorePayload>(
    CLOUD_STORE_SNAPSHOT_FILE,
    bucketName
  );
  if (storeSnap && Array.isArray(storeSnap.applicants)) {
    return {
      updatedAt: storeSnap._meta?.lastSavedAt || new Date().toISOString(),
      applicants: storeSnap.applicants,
      deletedApplicantIds: storeSnap._meta?.deletedApplicantIds || {}
    };
  }
  return null;
}

export async function pushCloudFullStoreSnapshot(
  storePayload: CloudFullStorePayload,
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<boolean> {
  if (!supabaseClient) return false;
  return uploadCloudJsonObject(CLOUD_STORE_SNAPSHOT_FILE, storePayload, bucketName);
}

export async function fetchCloudFullStoreSnapshot(
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<CloudFullStorePayload | null> {
  return downloadCloudJsonObject<CloudFullStorePayload>(
    CLOUD_STORE_SNAPSHOT_FILE,
    bucketName
  );
}

export interface CloudVersionsPayload {
  updatedAt: string;
  currentVersion: string;
  versions: WebVersionEntry[];
}

export async function pushCloudVersionsSnapshot(
  versions: WebVersionEntry[],
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<boolean> {
  if (!supabaseClient) return false;
  const payload: CloudVersionsPayload = {
    updatedAt: new Date().toISOString(),
    currentVersion: versions[0]?.versionTag || 'v2027.9.2',
    versions
  };
  const ok = await uploadCloudJsonObject(CLOUD_VERSIONS_SNAPSHOT_FILE, payload, bucketName);
  if (ok) {
    void broadcastCloudLiveSync('versions');
  }
  return ok;
}

export async function fetchCloudVersionsSnapshot(
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<CloudVersionsPayload | null> {
  const snap = await downloadCloudJsonObject<CloudVersionsPayload>(
    CLOUD_VERSIONS_SNAPSHOT_FILE,
    bucketName
  );
  if (snap && Array.isArray(snap.versions)) return snap;
  const storeSnap = await downloadCloudJsonObject<CloudFullStorePayload>(
    CLOUD_STORE_SNAPSHOT_FILE,
    bucketName
  );
  if (storeSnap && Array.isArray(storeSnap.versionHistory)) {
    return {
      updatedAt: storeSnap._meta?.lastSavedAt || new Date().toISOString(),
      currentVersion: storeSnap.versionHistory[0]?.versionTag || 'v2027.9.2',
      versions: storeSnap.versionHistory
    };
  }
  return null;
}

export interface CloudWaPayload {
  updatedAt: string;
  waQueue: WhatsAppQueueItem[];
  whatsappConfig?: WhatsAppApiPublicConfig;
}

export async function pushCloudWaSnapshot(
  waQueue: WhatsAppQueueItem[],
  whatsappConfig?: WhatsAppApiPublicConfig,
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<boolean> {
  if (!supabaseClient) return false;
  const payload: CloudWaPayload = {
    updatedAt: new Date().toISOString(),
    waQueue,
    whatsappConfig
  };
  return uploadCloudJsonObject(CLOUD_WA_SNAPSHOT_FILE, payload, bucketName);
}

export async function fetchCloudWaSnapshot(
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<CloudWaPayload | null> {
  const snap = await downloadCloudJsonObject<CloudWaPayload>(
    CLOUD_WA_SNAPSHOT_FILE,
    bucketName
  );
  if (snap && Array.isArray(snap.waQueue)) return snap;
  const storeSnap = await downloadCloudJsonObject<CloudFullStorePayload>(
    CLOUD_STORE_SNAPSHOT_FILE,
    bucketName
  );
  if (storeSnap && Array.isArray(storeSnap.waQueue)) {
    return {
      updatedAt: storeSnap._meta?.lastSavedAt || new Date().toISOString(),
      waQueue: storeSnap.waQueue,
      whatsappConfig: storeSnap.whatsappConfig
    };
  }
  return null;
}

export async function broadcastCloudLiveSync(
  eventType: 'config' | 'applicants' | 'versions'
): Promise<void> {
  if (!supabaseClient) return;
  try {
    const channel = supabaseClient.channel('psb-trubus-iman-live');
    await channel.send({
      type: 'broadcast',
      event: 'psb-sync',
      payload: { eventType, timestamp: new Date().toISOString() }
    });
  } catch {
    // ignore realtime broadcast failure
  }
}

export function subscribeToCloudLiveSync(
  onSyncEvent: (eventType: 'config' | 'applicants' | 'versions') => void
): () => void {
  if (!supabaseClient) return () => {};
  try {
    const channel = supabaseClient
      .channel('psb-trubus-iman-live')
      .on('broadcast', { event: 'psb-sync' }, (msg: any) => {
        const ev = msg?.payload?.eventType;
        if (ev === 'config' || ev === 'applicants' || ev === 'versions') {
          onSyncEvent(ev);
        } else {
          onSyncEvent('config');
        }
      })
      .subscribe();
    return () => {
      try {
        supabaseClient?.removeChannel(channel);
      } catch {
        // ignore
      }
    };
  } catch {
    return () => {};
  }
}

export interface BrowserSupabaseDiagnoseResult {
  clientEnvConfigured: boolean;
  bucketName: string;
  storageOk: boolean;
  tableOk: boolean;
  storageError?: string;
  tableError?: string;
}

export async function testBrowserSupabaseReadWrite(
  bucketName = DEFAULT_SUPABASE_BUCKET
): Promise<BrowserSupabaseDiagnoseResult> {
  const cleanBucket = normalizeBucketName(bucketName);
  if (!supabaseClient) {
    return {
      clientEnvConfigured: false,
      bucketName: cleanBucket,
      storageOk: false,
      tableOk: false,
      storageError:
        'VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY belum terpasang pada build frontend.',
      tableError:
        'VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY belum terpasang pada build frontend.'
    };
  }

  const probePayload = { ok: true, source: 'browser', checkedAt: new Date().toISOString() };
  let storageOk = false;
  let storageError: string | undefined;
  let tableOk = false;
  let tableError: string | undefined;

  try {
    const blob = new Blob([JSON.stringify(probePayload)], { type: 'application/json' });
    let { error } = await supabaseClient.storage.from(cleanBucket).upload('_health_browser.json', blob, {
      contentType: 'application/json',
      cacheControl: '0',
      upsert: true
    });
    if (error && /bucket.*not.*found|not found/i.test(error.message || '')) {
      try {
        await supabaseClient.storage.createBucket(cleanBucket, { public: true });
        const retry = await supabaseClient.storage
          .from(cleanBucket)
          .upload('_health_browser.json', blob, {
            contentType: 'application/json',
            cacheControl: '0',
            upsert: true
          });
        error = retry.error;
      } catch {
        // keep original error
      }
    }
    if (!error) storageOk = true;
    else storageError = error.message;
  } catch (err: any) {
    storageError = err?.message || 'Storage browser error';
  }

  try {
    const { error } = await supabaseClient.from('psb_sync_state').upsert(
      {
        id: '_health_probe_browser',
        payload: probePayload,
        updated_at: probePayload.checkedAt
      },
      { onConflict: 'id' }
    );
    if (!error) tableOk = true;
    else tableError = error.message;
  } catch (err: any) {
    tableError = err?.message || 'Table browser error';
  }

  return {
    clientEnvConfigured: true,
    bucketName: cleanBucket,
    storageOk,
    tableOk,
    storageError,
    tableError
  };
}


