import { PSBConfig, SantriApplicant } from '../types';
import {
  DEFAULT_SUPABASE_BUCKET,
  SUPABASE_ADMIN_ACCOUNT,
  syncApplicantAndDocumentsToSupabase,
  uploadBlobToSupabase
} from './supabaseStorageService';

const CONFIG_STORAGE_KEY = 'psb_trubus_iman_config_v5';
const APPLICANTS_STORAGE_KEY = 'psb_trubus_iman_applicants_v2';
const DEFAULT_ADMIN_PIN = '2011';

export const DEFAULT_PSB_CONFIG: PSBConfig = {
  institutionName: 'Pondok Pesantren Trubus Iman',
  institutionSubtitle: "Berfikir Modern, Berakhlak Al-Qur'an",
  academicYear: '2027–2028',
  logoUrl: 'https://trubusiman.sch.id/wp-content/uploads/2023/02/Desain-tanpa-judul.png',
  heroHeading: 'Pendaftaran Santri - Santriwati Baru 2027–2028',
  heroSubheading:
    'Isi formulir secara online, pantau proses pendaftaran, dan terima kabar langsung melalui E-mail / WhatsApp.',
  registrationOpenDate: '2026-11-16T00:00:00+08:00',
  registrationCloseDate: '2026-12-16T23:59:59+08:00',
  isRegistrationOpen: true,
  announcements: [
    {
      id: 'open-announcement',
      badgeText: 'PEMBUKAAN PENDAFTARAN',
      dateText: '16 November 2026',
      title: 'Pendaftaran Santri - Santriwati Baru Telah Dibuka',
      arabicGreeting: 'بسم الله الرحمن الرحيم',
      content:
        'Pendaftaran Santri - Santriwati Baru Pondok Pesantren Trubus Iman telah dibuka. Silakan klik tombol "Pendaftaran PSB" lalu isi formulir dengan data yang benar. Persiapkan :',
      checklist: [
        'Foto kemeja putih & kerudung putih (putri)',
        'Pendaftar SD : Background Merah',
        'Pendaftar SMP / SMA : Background Biru',
        'Akta Kelahiran',
        'Kartu Keluarga',
        'KTP Orang Tua',
        'Rapor Terakhir',
        'Bukti Transfer Adm. PSB Rp 300.000 (BSI 7177124359 a.n. Pondok Pesantren Trubus Iman)'
      ],
      variant: 'opening'
    },
    {
      id: 'close-announcement',
      badgeText: 'PENUTUPAN PENDAFTARAN',
      dateText: '16 Desember 2026',
      title: 'PENUTUPAN',
      content:
        'Tanggal penutupan pendaftaran 16 Desember 2026. Pastikan seluruh formulir, berkas persyaratan, dan bukti transfer adm. PSB 300 telah diunggah dan terverifikasi sebelum batas waktu berakhir.',
      checklist: [],
      variant: 'closing'
    }
  ],
  timeline: [
    {
      id: 1,
      numberLabel: '1. Data Masuk',
      title: '1. Data Masuk',
      dateRange: 'Pendaftaran 16 November - 16 Desember 2026.',
      description: 'Isi formulir & unggah berkas persyaratan',
      iconName: 'inbox',
      isActive: true
    },
    {
      id: 2,
      numberLabel: '2. Verifikasi',
      title: '2. Verifikasi',
      dateRange: 'Panitia memeriksa data & berkas',
      description: '(16 Nov - 16 Des 2026)',
      iconName: 'badge-check',
      isActive: true
    },
    {
      id: 3,
      numberLabel: '3. Upload adm. PSB 300',
      title: '3. Upload adm. PSB 300',
      dateRange: 'Transfer BSI 7177124359 (Rp 300.000)',
      description: 'Upload bukti transfer & dapat Nomor Urut Tes',
      iconName: 'credit-card',
      isActive: true
    },
    {
      id: 4,
      numberLabel: '4. Ujian',
      title: '4. Ujian',
      dateRange: 'Pelaksanaan ujian seleksi santri baru',
      description: '24 - 26 Desember 2026',
      iconName: 'hourglass',
      isActive: false
    },
    {
      id: 5,
      numberLabel: '5. Penilaian',
      title: '5. Penilaian',
      dateRange: 'Hasil ujian dinilai panitia',
      description: '27 - 30 Desember 2026',
      iconName: 'clipboard-list',
      isActive: false
    },
    {
      id: 6,
      numberLabel: '6. Pengumuman',
      title: '6. Pengumuman',
      dateRange: 'Kamis, 31 Desember 2026',
      description: 'Pengumuman kelulusan via Portal & WhatsApp',
      iconName: 'megaphone',
      isActive: false
    }
  ],
    infoLinks: [
      {
        id: 'link-1',
        title: 'Website & Profil Resmi Pondok Pesantren Trubus Iman',
        url: 'https://trubusiman.sch.id',
        description:
          'Informasi lengkap profil pesantren, kurikulum tahfizh & akademik modern, serta fasilitas asrama santri - santriwati.',
        thumbnailUrl:
          'https://trubusiman.sch.id/wp-content/uploads/2023/02/Desain-tanpa-judul.png'
      },
      {
        id: 'link-2',
        title: 'Brosur & Rincian Biaya Pendidikan PSB 2027–2028',
        url: 'https://trubusiman.sch.id',
        description:
          'Unduh panduan pendaftaran, rincian biaya daftar ulang melalui Rekening BSI-VA, serta jadwal ujian masuk.',
        thumbnailUrl:
          'https://trubusiman.sch.id/wp-content/uploads/2023/02/Desain-tanpa-judul.png'
      },
      {
        id: 'link-3',
        title: 'Konsultasi Panitia PSB via WhatsApp Resmi',
        url: 'https://wa.me/6285645375707',
        description:
          'Layanan tanya jawab langsung bersama panitia PSB Pondok Pesantren Trubus Iman seputar berkas & tes seleksi.',
        thumbnailUrl:
          'https://trubusiman.sch.id/wp-content/uploads/2023/02/Desain-tanpa-judul.png'
      }
    ],
    contact: {
      address:
        'Jl. Padat Karya Desa Padang Pengrapat, Kec. Tanah Grogot, Kab. Paser, Kalimantan Timur 76251',
      email: 'psb@trubusiman.ponpes.id',
      phone: '085645375707',
      whatsapp: '085645375707',
      website: 'trubusiman.ponpes.id',
      mapsEmbedUrl:
        'https://www.google.com/maps?q=Pondok+Pesantren+Trubus+Iman+Paser+Kalimantan+Timur&output=embed',
      mapsExternalUrl:
        'https://maps.google.com/?q=Pondok+Pesantren+Trubus+Iman+Paser+Kalimantan+Timur'
    },
    socialLinks: {
      whatsappUrl: 'https://wa.me/6285645375707',
      instagramUrl: 'https://instagram.com/trubusiman',
      youtubeUrl: 'https://youtube.com/@trubusiman',
      facebookUrl: 'https://facebook.com/trubusiman',
      showWhatsapp: true,
      showInstagram: true,
      showYoutube: true,
      showFacebook: true
    },
    formConfig: {
      formTitle: 'Formulir Pendaftaran Santri - Santriwati Baru 2027–2028',
      formSubtitle: 'Pondok Pesantren Trubus Iman · Berfikir Modern, Berakhlak Al-Qur\'an',
      availableLevels: ['SD / MI', 'SMP / MTs', 'SMA / MA'],
      requiredDocuments: [
        {
          docType: 'foto',
          label: 'Pas Foto Santri (Kemeja Putih / Kerudung Putih)',
          hint: 'SD: Background Merah · SMP/SMA: Background Biru (JPG/PNG)',
          isPasFoto: true
        },
        {
          docType: 'akta',
          label: 'Akta Kelahiran',
          hint: 'Format PDF atau JPG/PNG jelas terbaca'
        },
        {
          docType: 'kk',
          label: 'Kartu Keluarga (KK)',
          hint: 'Format PDF atau JPG/PNG terbaru'
        },
        {
          docType: 'ktp_ortu',
          label: 'KTP Orang Tua / Wali',
          hint: 'Format PDF atau JPG/PNG'
        },
        {
          docType: 'rapor',
          label: 'Rapor Terakhir',
          hint: 'Halaman nilai semester terakhir (PDF/JPG)'
        }
      ]
    },
    driveConfig: {
      folderId: DEFAULT_SUPABASE_BUCKET,
      folderName: DEFAULT_SUPABASE_BUCKET,
      connectedAdminEmail: SUPABASE_ADMIN_ACCOUNT,
      lastSyncedAt: ''
    }
  };

export const DEFAULT_APPLICANTS: SantriApplicant[] = [
  {
    id: 'santri-001',
    registrationNumber: 'PSB-TI-2027-0001',
    fullName: 'Muhammad Azzam Al-Fatih',
    nik: '6401041205140001',
    nisn: '0148291023',
    gender: 'Putra',
    level: 'SMP / MTs',
    birthPlace: 'Tanah Grogot',
    birthDate: '2014-05-12',
    parentName: 'H. Ahmad Fauzi',
    whatsapp: '081254889900',
    email: 'ahmad.fauzi@email.com',
    address: 'Jl. Jenderal Sudirman No. 45, Tanah Grogot, Kab. Paser',
    previousSchool: 'SDIT Al-Khawarizmi Paser',
    bsiVaNumber: '900120270001',
    currentStage: 2,
    verificationStatus: 'Terverifikasi',
    examScore: 89,
    graduationStatus: 'Belum Ditentukan',
    documents: [
      {
        docType: 'foto',
        label: 'Pas Foto Latar Biru',
        fileName: 'Foto_Azzam_Biru.jpg',
        fileSize: 245000,
        mimeType: 'image/jpeg',
        uploadedAt: '2026-11-28T09:15:00.000Z'
      },
      {
        docType: 'kk',
        label: 'Kartu Keluarga',
        fileName: 'KK_Ahmad_Fauzi.pdf',
        fileSize: 512000,
        mimeType: 'application/pdf',
        uploadedAt: '2026-11-28T09:16:00.000Z'
      },
      {
        docType: 'akta',
        label: 'Akta Kelahiran',
        fileName: 'Akta_Azzam.pdf',
        fileSize: 380000,
        mimeType: 'application/pdf',
        uploadedAt: '2026-11-28T09:16:30.000Z'
      }
    ],
    createdAt: '2026-11-28T09:15:00.000Z',
    updatedAt: '2026-12-01T14:20:00.000Z'
  },
  {
    id: 'santri-002',
    registrationNumber: 'PSB-TI-2027-0002',
    fullName: 'Aisyah Humaira Zahra',
    nik: '6401042208150002',
    nisn: '0159283711',
    gender: 'Putri',
    level: 'SMP / MTs',
    birthPlace: 'Balikpapan',
    birthDate: '2014-08-22',
    parentName: 'Dr. Hendra Wijaya',
    whatsapp: '081347221199',
    email: 'hendra.wijaya@email.com',
    address: 'Perum Balikpapan Baru Blok C2 No. 12, Balikpapan',
    previousSchool: 'SD Muhammadiyah 1 Balikpapan',
    bsiVaNumber: '900120270002',
    examQueueNumber: 'TES-2027-001',
    paymentProofUrl: 'https://trubusiman.sch.id/wp-content/uploads/2023/02/Desain-tanpa-judul.png',
    isPaymentVerified: true,
    currentStage: 4,
    verificationStatus: 'Terverifikasi',
    examScore: 94,
    graduationStatus: 'Lulus Seleksi',
    documents: [
      {
        docType: 'foto',
        label: 'Pas Foto Kerudung Putih Latar Biru',
        fileName: 'Foto_Aisyah_Biru.jpg',
        fileSize: 210000,
        mimeType: 'image/jpeg',
        uploadedAt: '2026-11-29T10:00:00.000Z'
      },
      {
        docType: 'rapor',
        label: 'Rapor Terakhir',
        fileName: 'Rapor_Aisyah_Sem1_2.pdf',
        fileSize: 840000,
        mimeType: 'application/pdf',
        uploadedAt: '2026-11-29T10:02:00.000Z'
      },
      {
        docType: 'bukti_transfer_adm',
        label: 'Bukti Transfer Adm. PSB Rp 300.000 (BSI 7177124359)',
        fileName: 'Bukti_Transfer_BSI_300rb_Aisyah.jpg',
        fileSize: 195000,
        mimeType: 'image/jpeg',
        uploadedAt: '2026-11-29T10:05:00.000Z'
      }
    ],
    createdAt: '2026-11-29T10:00:00.000Z',
    updatedAt: '2026-12-02T11:10:00.000Z'
  }
];

function normalizeConfig(cfg: Partial<PSBConfig>): PSBConfig {
  const hasAdmStageInTimeline =
    Array.isArray(cfg.timeline) &&
    cfg.timeline.some(
      (st) =>
        st.title?.toLowerCase().includes('adm. psb 300') ||
        st.title?.toLowerCase().includes('upload adm')
    );

  const merged: PSBConfig = {
    ...DEFAULT_PSB_CONFIG,
    ...cfg,
    timeline: hasAdmStageInTimeline ? cfg.timeline! : DEFAULT_PSB_CONFIG.timeline,
    infoLinks: Array.isArray(cfg.infoLinks)
      ? cfg.infoLinks
      : DEFAULT_PSB_CONFIG.infoLinks,
    contact: {
      ...DEFAULT_PSB_CONFIG.contact,
      ...(cfg.contact || {})
    },
    socialLinks: {
      ...DEFAULT_PSB_CONFIG.socialLinks!,
      ...(cfg.socialLinks || {})
    },
    formConfig: {
      ...DEFAULT_PSB_CONFIG.formConfig!,
      ...(cfg.formConfig || {}),
      availableLevels:
        cfg.formConfig?.availableLevels && cfg.formConfig.availableLevels.length > 0
          ? cfg.formConfig.availableLevels
          : DEFAULT_PSB_CONFIG.formConfig!.availableLevels,
      requiredDocuments:
        cfg.formConfig?.requiredDocuments && cfg.formConfig.requiredDocuments.length > 0
          ? cfg.formConfig.requiredDocuments
          : DEFAULT_PSB_CONFIG.formConfig!.requiredDocuments
    },
    driveConfig: {
      ...DEFAULT_PSB_CONFIG.driveConfig,
      ...(cfg.driveConfig || {}),
      connectedAdminEmail: SUPABASE_ADMIN_ACCOUNT
    }
  };

  if (
    merged.institutionSubtitle === "Li Tahfizhil Qur'an & Pendidikan Islam Modern" ||
    !merged.institutionSubtitle
  ) {
    merged.institutionSubtitle = "Berfikir Modern, Berakhlak Al-Qur'an";
  }

  return merged;
}

function getLocalConfig(): PSBConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) {
      return normalizeConfig(JSON.parse(raw));
    }
  } catch {
    // ignore storage read error
  }
  return DEFAULT_PSB_CONFIG;
}

function setLocalConfig(cfg: PSBConfig) {
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(normalizeConfig(cfg)));
  } catch {
    // ignore storage write error
  }
}

function getLocalApplicants(): SantriApplicant[] {
  try {
    const raw = localStorage.getItem(APPLICANTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_APPLICANTS;
}

function setLocalApplicants(list: SantriApplicant[]) {
  try {
    localStorage.setItem(APPLICANTS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

/**
 * Automatically snapshots the latest PSB configuration to Supabase Storage in the background.
 */
async function autoBackupConfigToSupabase(config: PSBConfig) {
  try {
    const bucketName = config.driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET;
    const blob = new Blob([JSON.stringify(config, null, 2)], {
      type: 'application/json'
    });
    await uploadBlobToSupabase(
      blob,
      'PSB_Trubus_Iman_Config_Snapshot.json',
      'application/json',
      bucketName
    );
  } catch {
    // Silent background sync
  }
}

async function safeApiFetch<T = any>(
  url: string,
  options?: RequestInit
): Promise<{ ok: boolean; status: number; data: T | null; isJson: boolean }> {
  try {
    const res = await fetch(url, options);
    const contentType = res.headers.get('content-type') || '';
    const text = await res.text();

    if (!contentType.includes('application/json')) {
      return { ok: false, status: res.status, data: null, isJson: false };
    }

    try {
      const parsed = JSON.parse(text) as T;
      return { ok: res.ok, status: res.status, data: parsed, isJson: true };
    } catch {
      return { ok: false, status: res.status, data: null, isJson: false };
    }
  } catch {
    return { ok: false, status: 0, data: null, isJson: false };
  }
}

export async function verifyAdminPassword(password: string): Promise<boolean> {
  const cleaned = String(password || '').trim();
  const apiRes = await safeApiFetch<{ authenticated?: boolean; error?: string }>(
    '/api/admin/verify',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: cleaned })
    }
  );

  if (apiRes.isJson && apiRes.data) {
    if (apiRes.ok && apiRes.data.authenticated) {
      return true;
    }
    if (apiRes.status === 401 || apiRes.status === 403) {
      return false;
    }
  }

  return cleaned === DEFAULT_ADMIN_PIN;
}

export async function fetchPSBConfig(): Promise<PSBConfig> {
  const apiRes = await safeApiFetch<{ config?: PSBConfig }>('/api/config');
  if (apiRes.isJson && apiRes.ok && apiRes.data?.config) {
    const normalized = normalizeConfig(apiRes.data.config);
    setLocalConfig(normalized);
    return normalized;
  }
  return getLocalConfig();
}

export async function updatePSBConfig(
  newConfig: PSBConfig,
  password = DEFAULT_ADMIN_PIN
): Promise<PSBConfig> {
  const normalized = normalizeConfig({
    ...newConfig,
    driveConfig: {
      ...newConfig.driveConfig,
      connectedAdminEmail: SUPABASE_ADMIN_ACCOUNT,
      lastSyncedAt: new Date().toISOString()
    }
  });
  setLocalConfig(normalized);

  // Automatically sync config snapshot to Supabase Storage
  void autoBackupConfigToSupabase(normalized);

  const apiRes = await safeApiFetch<{ config?: PSBConfig }>('/api/admin/config', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-password': password
    },
    body: JSON.stringify({ config: normalized })
  });

  if (apiRes.isJson && apiRes.ok && apiRes.data?.config) {
    const serverNormalized = normalizeConfig(apiRes.data.config);
    setLocalConfig(serverNormalized);
    return serverNormalized;
  }
  return normalized;
}

export async function fetchAllApplicants(
  password = DEFAULT_ADMIN_PIN
): Promise<SantriApplicant[]> {
  const apiRes = await safeApiFetch<{ applicants?: SantriApplicant[] }>(
    '/api/admin/applicants',
    {
      headers: { 'x-admin-password': password }
    }
  );

  if (apiRes.isJson && apiRes.ok && Array.isArray(apiRes.data?.applicants)) {
    setLocalApplicants(apiRes.data.applicants);
    return apiRes.data.applicants;
  }
  return getLocalApplicants();
}

export async function lookupSantriApplicant(query: string): Promise<SantriApplicant> {
  const q = query.trim();
  const apiRes = await safeApiFetch<{ applicant?: SantriApplicant; error?: string }>(
    `/api/applicants/lookup?q=${encodeURIComponent(q)}`
  );

  if (apiRes.isJson) {
    if (apiRes.ok && apiRes.data?.applicant) {
      return apiRes.data.applicant;
    }
    if (apiRes.status === 404 && apiRes.data?.error) {
      const localFound = findApplicantInList(getLocalApplicants(), q);
      if (localFound) return localFound;
      throw new Error(apiRes.data.error);
    }
  }

  const localFound = findApplicantInList(getLocalApplicants(), q);
  if (!localFound) {
    throw new Error(
      'Data calon santri tidak ditemukan. Pastikan Nomor Pendaftaran (contoh: PSB-TI-2027-0001) atau NIK sudah benar.'
    );
  }
  return localFound;
}

function findApplicantInList(
  list: SantriApplicant[],
  rawQuery: string
): SantriApplicant | undefined {
  const query = rawQuery.trim().toLowerCase();
  const digits = query.replace(/\D/g, '');
  return list.find(
    (a) =>
      a.registrationNumber.toLowerCase() === query ||
      a.nik.toLowerCase() === query ||
      a.nisn.toLowerCase() === query ||
      (digits.length >= 8 && a.whatsapp.replace(/\D/g, '') === digits) ||
      a.fullName.toLowerCase().includes(query)
  );
}

export function generateNextExamQueueNumber(existingList?: SantriApplicant[]): string {
  const list = existingList || getLocalApplicants();
  const countWithQueue = list.filter(
    (a) =>
      Boolean(a.examQueueNumber) ||
      Boolean(a.paymentProofUrl) ||
      (a.documents || []).some((d) => d.docType === 'bukti_transfer_adm')
  ).length;
  const nextSeq = String(countWithQueue + 1).padStart(3, '0');
  return `TES-2027-${nextSeq}`;
}

export async function registerSantriApplicant(
  payload: Partial<SantriApplicant>
): Promise<SantriApplicant> {
  const currentBefore = getLocalApplicants();
  const hasTransferDoc =
    Boolean(payload.paymentProofUrl) ||
    (Array.isArray(payload.documents) &&
      payload.documents.some((d) => d.docType === 'bukti_transfer_adm'));
  const autoQueueNumber =
    payload.examQueueNumber ||
    (hasTransferDoc ? generateNextExamQueueNumber(currentBefore) : undefined);

  const initialStage: 1 | 2 | 3 | 4 | 5 | 6 = hasTransferDoc ? 3 : 1;

  const enrichedPayload: Partial<SantriApplicant> = {
    ...payload,
    examQueueNumber: autoQueueNumber,
    currentStage: initialStage
  };

  const apiRes = await safeApiFetch<{ applicant?: SantriApplicant; error?: string }>(
    '/api/applicants',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(enrichedPayload)
    }
  );

  let createdApplicant: SantriApplicant;

  if (apiRes.isJson && apiRes.ok && apiRes.data?.applicant) {
    createdApplicant = apiRes.data.applicant;
  } else {
    const current = getLocalApplicants();
    const nextIndex = current.length + 1;
    const padded = String(nextIndex).padStart(4, '0');
    const registrationNumber = `PSB-TI-2027-${padded}`;
    const now = new Date().toISOString();

    const transferDoc = (enrichedPayload.documents || []).find(
      (d) => d.docType === 'bukti_transfer_adm'
    );

    createdApplicant = {
      id: `santri-${Date.now()}`,
      registrationNumber,
      fullName: enrichedPayload.fullName || '',
      nik: enrichedPayload.nik || '',
      nisn: enrichedPayload.nisn || '-',
      gender: enrichedPayload.gender || 'Putra',
      level: enrichedPayload.level || 'SMP / MTs',
      birthPlace: enrichedPayload.birthPlace || '',
      birthDate: enrichedPayload.birthDate || '',
      parentName: enrichedPayload.parentName || '',
      whatsapp: enrichedPayload.whatsapp || '',
      email: enrichedPayload.email || '',
      address: enrichedPayload.address || '',
      previousSchool: enrichedPayload.previousSchool || '',
      bsiVaNumber: enrichedPayload.bsiVaNumber || `90012027${padded}`,
      examQueueNumber: autoQueueNumber,
      paymentProofUrl:
        enrichedPayload.paymentProofUrl ||
        transferDoc?.driveWebViewLink ||
        transferDoc?.localDataUrl,
      isPaymentVerified: Boolean(enrichedPayload.isPaymentVerified),
      currentStage: initialStage,
      verificationStatus: 'Menunggu Verifikasi',
      graduationStatus: 'Belum Ditentukan',
      documents: Array.isArray(enrichedPayload.documents) ? enrichedPayload.documents : [],
      driveDossierFileId: enrichedPayload.driveDossierFileId || '',
      driveDossierLink: enrichedPayload.driveDossierLink || '',
      createdAt: now,
      updatedAt: now
    };
  }

  // Automatically sync all applicant documents & dossier to Supabase
  try {
    const cfg = getLocalConfig();
    const bucketName = cfg.driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET;
    const { updatedApplicant } = await syncApplicantAndDocumentsToSupabase(
      createdApplicant,
      bucketName,
      false
    );
    createdApplicant = updatedApplicant;
  } catch {
    // ignore background sync warning
  }

  const current = getLocalApplicants();
  setLocalApplicants([
    createdApplicant,
    ...current.filter((a) => a.id !== createdApplicant.id)
  ]);

  return createdApplicant;
}

export async function updateSantriApplicant(
  id: string,
  updates: Partial<SantriApplicant>,
  password?: string
): Promise<SantriApplicant> {
  const current = getLocalApplicants();
  const idx = current.findIndex((a) => a.id === id || a.registrationNumber === id);
  const existing = idx !== -1 ? current[idx] : undefined;

  const mergedDocs = Array.isArray(updates.documents)
    ? updates.documents
    : existing?.documents || [];
  const transferDoc = mergedDocs.find((d) => d.docType === 'bukti_transfer_adm');
  const hasTransfer =
    Boolean(updates.paymentProofUrl) ||
    Boolean(existing?.paymentProofUrl) ||
    Boolean(transferDoc);

  const resolvedQueueNumber =
    updates.examQueueNumber ??
    existing?.examQueueNumber ??
    (hasTransfer ? generateNextExamQueueNumber(current) : undefined);

  const prevStage = existing?.currentStage || 1;
  const resolvedStage = (
    updates.currentStage !== undefined
      ? updates.currentStage
      : hasTransfer && prevStage < 3
      ? 3
      : prevStage
  ) as 1 | 2 | 3 | 4 | 5 | 6;

  const enrichedUpdates: Partial<SantriApplicant> = {
    ...updates,
    currentStage: resolvedStage,
    examQueueNumber: resolvedQueueNumber,
    paymentProofUrl:
      updates.paymentProofUrl ??
      existing?.paymentProofUrl ??
      transferDoc?.driveWebViewLink ??
      transferDoc?.localDataUrl
  };

  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  if (password) {
    headers['x-admin-password'] = password;
  }

  const apiRes = await safeApiFetch<{ applicant?: SantriApplicant; error?: string }>(
    `/api/applicants/${id}`,
    {
      method: 'PUT',
      headers,
      body: JSON.stringify(enrichedUpdates)
    }
  );

  let updatedApplicant: SantriApplicant;

  if (apiRes.isJson && apiRes.ok && apiRes.data?.applicant) {
    updatedApplicant = apiRes.data.applicant;
  } else if (idx !== -1) {
    updatedApplicant = {
      ...current[idx],
      ...enrichedUpdates,
      updatedAt: new Date().toISOString()
    };
  } else {
    throw new Error('Data pendaftar tidak ditemukan.');
  }

  // Automatically sync updated applicant dossier & documents to Supabase
  try {
    const cfg = getLocalConfig();
    const bucketName = cfg.driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET;
    const { updatedApplicant: synced } = await syncApplicantAndDocumentsToSupabase(
      updatedApplicant,
      bucketName,
      true
    );
    updatedApplicant = synced;
  } catch {
    // ignore background sync warning
  }

  if (idx !== -1) {
    current[idx] = updatedApplicant;
    setLocalApplicants([...current]);
  }

  return updatedApplicant;
}

export async function removeSantriApplicant(
  id: string,
  password = DEFAULT_ADMIN_PIN
): Promise<void> {
  await safeApiFetch(`/api/admin/applicants/${id}`, {
    method: 'DELETE',
    headers: { 'x-admin-password': password }
  });

  const current = getLocalApplicants();
  setLocalApplicants(current.filter((a) => a.id !== id));
}
