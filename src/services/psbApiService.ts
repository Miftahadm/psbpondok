import {
  AcademicGradeRecord,
  AcademicOverviewPayload,
  ActiveStudentRecord,
  AttendanceRecord,
  PSBConfig,
  SantriApplicant,
  TahfizhLogRecord,
  TeacherAccountPublic,
  TeachingScheduleItem,
  WhatsAppApiPublicConfig,
  WhatsAppProviderMode,
  WhatsAppQueueItem
} from '../types';
import {
  DEFAULT_SUPABASE_BUCKET,
  SUPABASE_ADMIN_ACCOUNT,
  syncApplicantAndDocumentsToSupabase,
  uploadBlobToSupabase
} from './supabaseStorageService';
import { getRegistrationCountdownState } from '../utils/registrationSchedule';

const CONFIG_STORAGE_KEY = 'psb_trubus_iman_config_v5';
const APPLICANTS_STORAGE_KEY = 'psb_trubus_iman_applicants_v2';
const ACADEMIC_STORAGE_KEY = 'psb_trubus_iman_academic_v1';
const WA_QUEUE_STORAGE_KEY = 'psb_trubus_iman_wa_queue_v1';
const WA_CONFIG_STORAGE_KEY = 'psb_trubus_iman_wa_cfg_v1';
const DEFAULT_ADMIN_PIN = '2011';

// Strictly in-memory session storage (never written to localStorage/sessionStorage)
interface InMemoryStaffSession {
  role: 'admin' | 'teacher' | null;
  token: string;
  adminPassword: string;
  teacher: TeacherAccountPublic | null;
}

const staffSession: InMemoryStaffSession = {
  role: null,
  token: '',
  adminPassword: '',
  teacher: null
};

export function getCurrentStaffSession(): InMemoryStaffSession {
  return { ...staffSession };
}

export function logoutStaffSession(): void {
  staffSession.role = null;
  staffSession.token = '';
  staffSession.adminPassword = '';
  staffSession.teacher = null;
}

function getStaffHeaders(explicitAdminPassword?: string): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (staffSession.token) {
    headers['Authorization'] = `Bearer ${staffSession.token}`;
  }
  const pin = explicitAdminPassword || staffSession.adminPassword;
  if (pin) {
    headers['x-admin-password'] = pin;
  }
  return headers;
}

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
  gallery: [
    {
      id: 'galeri-1',
      imageUrl: 'https://images.unsplash.com/photo-1584551246679-0daf3d275d0f?auto=format&fit=crop&w=1000&q=80',
      description: 'Masjid & Pusat Kegiatan Ibadah Santri - Santriwati Pondok Pesantren Trubus Iman'
    },
    {
      id: 'galeri-2',
      imageUrl: 'https://images.unsplash.com/photo-1577896851231-70ef18881754?auto=format&fit=crop&w=1000&q=80',
      description: 'Kegiatan Pembelajaran Tahfizhul Qur’an & Akademik Modern Berbasis Karakter'
    },
    {
      id: 'galeri-3',
      imageUrl: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=1000&q=80',
      description: 'Lingkungan Asrama & Fasilitas Pendidikan Pondok Pesantren Trubus Iman'
    }
  ],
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
      facebookLabel: 'Pesantren Trubus Iman Paser',
      facebookUrl: 'https://www.facebook.com/ponpestrubusiman',
      instagramLabel: '@trubus.iman',
      instagramUrl: 'https://www.instagram.com/trubus.iman',
      youtubeLabel: 'Ponpes Trubus Iman - Official',
      youtubeUrl: 'https://youtube.com/@ponpestrubusiman2',
      tiktokLabel: '@ponpestrubusiman',
      tiktokUrl: 'https://www.tiktok.com/@ponpestrubusiman',
      showWhatsapp: true,
      showInstagram: true,
      showYoutube: true,
      showFacebook: true,
      showTiktok: true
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
    gallery: Array.isArray(cfg.gallery)
      ? cfg.gallery
      : DEFAULT_PSB_CONFIG.gallery,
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
      ...(cfg.socialLinks || {}),
      facebookUrl:
        !cfg.socialLinks?.facebookUrl ||
        cfg.socialLinks.facebookUrl === 'https://facebook.com/trubusiman'
          ? DEFAULT_PSB_CONFIG.socialLinks!.facebookUrl
          : cfg.socialLinks.facebookUrl,
      facebookLabel:
        cfg.socialLinks?.facebookLabel || DEFAULT_PSB_CONFIG.socialLinks!.facebookLabel,
      instagramUrl:
        !cfg.socialLinks?.instagramUrl ||
        cfg.socialLinks.instagramUrl === 'https://instagram.com/trubusiman'
          ? DEFAULT_PSB_CONFIG.socialLinks!.instagramUrl
          : cfg.socialLinks.instagramUrl,
      instagramLabel:
        cfg.socialLinks?.instagramLabel || DEFAULT_PSB_CONFIG.socialLinks!.instagramLabel,
      youtubeUrl:
        !cfg.socialLinks?.youtubeUrl ||
        cfg.socialLinks.youtubeUrl === 'https://youtube.com/@trubusiman'
          ? DEFAULT_PSB_CONFIG.socialLinks!.youtubeUrl
          : cfg.socialLinks.youtubeUrl,
      youtubeLabel:
        cfg.socialLinks?.youtubeLabel || DEFAULT_PSB_CONFIG.socialLinks!.youtubeLabel,
      tiktokUrl:
        cfg.socialLinks?.tiktokUrl || DEFAULT_PSB_CONFIG.socialLinks!.tiktokUrl,
      tiktokLabel:
        cfg.socialLinks?.tiktokLabel || DEFAULT_PSB_CONFIG.socialLinks!.tiktokLabel,
      showTiktok:
        cfg.socialLinks?.showTiktok !== undefined ? cfg.socialLinks.showTiktok : true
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
  const apiRes = await safeApiFetch<{
    authenticated?: boolean;
    token?: string;
    error?: string;
  }>('/api/admin/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: cleaned })
  });

  if (apiRes.isJson && apiRes.data) {
    if (apiRes.ok && apiRes.data.authenticated) {
      staffSession.role = 'admin';
      staffSession.token = apiRes.data.token || '';
      staffSession.adminPassword = cleaned;
      staffSession.teacher = null;
      return true;
    }
    if (apiRes.status === 401 || apiRes.status === 403) {
      return false;
    }
  }

  if (cleaned === DEFAULT_ADMIN_PIN) {
    staffSession.role = 'admin';
    staffSession.adminPassword = cleaned;
    staffSession.teacher = null;
    return true;
  }
  return false;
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
  payload: Partial<SantriApplicant>,
  adminPassword?: string
): Promise<SantriApplicant> {
  if (!adminPassword) {
    const schedule = getRegistrationCountdownState(getLocalConfig(), new Date());
    if (!schedule.canPublicInput) {
      throw new Error(
        schedule.phase === 'upcoming'
          ? `Pendaftaran belum dibuka. Pendaftaran dimulai pada ${schedule.openDateFormattedWita}.`
          : 'Pendaftaran Berakhir. Input data publik telah ditutup.'
      );
    }
  }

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

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (adminPassword) {
    headers['x-admin-password'] = adminPassword;
  }

  const apiRes = await safeApiFetch<{ applicant?: SantriApplicant; error?: string }>(
    '/api/applicants',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(enrichedPayload)
    }
  );

  if (apiRes.isJson && !apiRes.ok && apiRes.status === 403 && apiRes.data?.error) {
    throw new Error(apiRes.data.error);
  }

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
  if (!password) {
    const schedule = getRegistrationCountdownState(getLocalConfig(), new Date());
    if (!schedule.canPublicInput) {
      throw new Error(
        schedule.phase === 'upcoming'
          ? `Pendaftaran belum dibuka. Input data publik dimulai pada ${schedule.openDateFormattedWita}.`
          : 'Pendaftaran Berakhir. Perubahan atau input data publik telah ditutup.'
      );
    }
  }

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

  if (apiRes.isJson && !apiRes.ok && apiRes.status === 403 && apiRes.data?.error) {
    throw new Error(apiRes.data.error);
  }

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
    headers: getStaffHeaders(password)
  });

  const current = getLocalApplicants();
  setLocalApplicants(current.filter((a) => a.id !== id));
}

// ============================================================================
// TEACHER AUTHENTICATION & ACCOUNT MANAGEMENT
// ============================================================================
export async function checkTeacherStatus(): Promise<{ hasTeachers: boolean }> {
  const apiRes = await safeApiFetch<{ hasTeachers?: boolean }>('/api/teacher/status');
  if (apiRes.isJson && apiRes.ok && typeof apiRes.data?.hasTeachers === 'boolean') {
    return { hasTeachers: apiRes.data.hasTeachers };
  }
  return { hasTeachers: false };
}

export async function bootstrapFirstTeacher(payload: {
  username: string;
  password: string;
  fullName: string;
  subjectSpecialty: string;
  homeroomClass?: string;
}): Promise<TeacherAccountPublic> {
  const apiRes = await safeApiFetch<{
    authenticated?: boolean;
    token?: string;
    teacher?: TeacherAccountPublic;
    error?: string;
  }>('/api/teacher/bootstrap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (apiRes.isJson) {
    if (!apiRes.ok) {
      throw new Error(apiRes.data?.error || 'Gagal mengaktivasi akun guru pertama.');
    }
    if (apiRes.data?.teacher) {
      staffSession.role = 'teacher';
      staffSession.token = apiRes.data.token || '';
      staffSession.adminPassword = '';
      staffSession.teacher = apiRes.data.teacher;
      return apiRes.data.teacher;
    }
  }
  throw new Error('Server tidak merespons permintaan aktivasi guru.');
}

export async function loginTeacher(
  username: string,
  password: string
): Promise<TeacherAccountPublic> {
  const apiRes = await safeApiFetch<{
    authenticated?: boolean;
    token?: string;
    teacher?: TeacherAccountPublic;
    error?: string;
  }>('/api/teacher/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });

  if (apiRes.isJson) {
    if (!apiRes.ok) {
      throw new Error(apiRes.data?.error || 'Username atau password guru salah.');
    }
    if (apiRes.data?.teacher) {
      staffSession.role = 'teacher';
      staffSession.token = apiRes.data.token || '';
      staffSession.adminPassword = '';
      staffSession.teacher = apiRes.data.teacher;
      return apiRes.data.teacher;
    }
  }
  throw new Error('Gagal menghubungi server autentikasi guru.');
}

export async function fetchTeachersList(
  adminPassword = DEFAULT_ADMIN_PIN
): Promise<TeacherAccountPublic[]> {
  const apiRes = await safeApiFetch<{ teachers?: TeacherAccountPublic[]; error?: string }>(
    '/api/admin/teachers',
    { headers: getStaffHeaders(adminPassword) }
  );
  if (apiRes.isJson && apiRes.ok && Array.isArray(apiRes.data?.teachers)) {
    return apiRes.data.teachers;
  }
  return [];
}

export async function saveTeacherAccount(
  payload: {
    id?: string;
    username: string;
    password?: string;
    fullName: string;
    subjectSpecialty: string;
    homeroomClass?: string;
  },
  adminPassword = DEFAULT_ADMIN_PIN
): Promise<TeacherAccountPublic> {
  const apiRes = await safeApiFetch<{ teacher?: TeacherAccountPublic; error?: string }>(
    '/api/admin/teachers',
    {
      method: 'POST',
      headers: getStaffHeaders(adminPassword),
      body: JSON.stringify(payload)
    }
  );
  if (apiRes.isJson) {
    if (!apiRes.ok) {
      throw new Error(apiRes.data?.error || 'Gagal menyimpan akun guru.');
    }
    if (apiRes.data?.teacher) return apiRes.data.teacher;
  }
  throw new Error('Gagal menghubungi server manajemen guru.');
}

export async function deleteTeacherAccount(
  id: string,
  adminPassword = DEFAULT_ADMIN_PIN
): Promise<void> {
  const apiRes = await safeApiFetch<{ success?: boolean; error?: string }>(
    `/api/admin/teachers/${id}`,
    {
      method: 'DELETE',
      headers: getStaffHeaders(adminPassword)
    }
  );
  if (apiRes.isJson && !apiRes.ok) {
    throw new Error(apiRes.data?.error || 'Gagal menghapus akun guru.');
  }
}

// ============================================================================
// ACADEMIC & DATA INDUK SANTRI (GURU & ADMIN)
// ============================================================================
const DEFAULT_ACADEMIC_PAYLOAD: AcademicOverviewPayload = {
  students: [],
  attendance: [],
  schedules: [],
  grades: [],
  tahfizhLogs: [],
  classes: [
    'I-A SD Putra',
    'I-B SD Putri',
    'VII-A SMP Putra',
    'VII-B SMP Putri',
    'X-A SMA Putra',
    'X-B SMA Putri'
  ]
};

function getLocalAcademic(): AcademicOverviewPayload {
  try {
    const raw = localStorage.getItem(ACADEMIC_STORAGE_KEY);
    if (raw) return { ...DEFAULT_ACADEMIC_PAYLOAD, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return DEFAULT_ACADEMIC_PAYLOAD;
}

function setLocalAcademic(payload: AcademicOverviewPayload) {
  try {
    localStorage.setItem(ACADEMIC_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
}

export async function fetchAcademicOverview(): Promise<AcademicOverviewPayload> {
  const apiRes = await safeApiFetch<AcademicOverviewPayload>('/api/academic/overview', {
    headers: getStaffHeaders()
  });
  if (apiRes.isJson && apiRes.ok && apiRes.data) {
    setLocalAcademic(apiRes.data);
    return apiRes.data;
  }
  return getLocalAcademic();
}

export async function syncGraduatesToMaster(): Promise<{
  syncedCount: number;
  students: ActiveStudentRecord[];
}> {
  const apiRes = await safeApiFetch<{
    syncedCount?: number;
    students?: ActiveStudentRecord[];
  }>('/api/academic/sync-graduates', {
    method: 'POST',
    headers: getStaffHeaders()
  });
  if (apiRes.isJson && apiRes.ok && apiRes.data?.students) {
    const local = getLocalAcademic();
    setLocalAcademic({ ...local, students: apiRes.data.students });
    return {
      syncedCount: apiRes.data.syncedCount || 0,
      students: apiRes.data.students
    };
  }
  return { syncedCount: 0, students: getLocalAcademic().students };
}

export async function updateActiveStudent(
  id: string,
  updates: Partial<ActiveStudentRecord>
): Promise<ActiveStudentRecord> {
  const apiRes = await safeApiFetch<{ student?: ActiveStudentRecord; error?: string }>(
    `/api/academic/students/${id}`,
    {
      method: 'PUT',
      headers: getStaffHeaders(),
      body: JSON.stringify(updates)
    }
  );
  if (apiRes.isJson && apiRes.ok && apiRes.data?.student) {
    return apiRes.data.student;
  }
  throw new Error(apiRes.data?.error || 'Gagal memperbarui data induk santri.');
}

export async function saveAttendanceBatch(
  records: Array<{
    date: string;
    sessionName: AttendanceRecord['sessionName'];
    className: string;
    studentId: string;
    studentName: string;
    status: AttendanceRecord['status'];
    notes?: string;
  }>
): Promise<AttendanceRecord[]> {
  const apiRes = await safeApiFetch<{ attendance?: AttendanceRecord[]; error?: string }>(
    '/api/academic/attendance',
    {
      method: 'POST',
      headers: getStaffHeaders(),
      body: JSON.stringify({ records })
    }
  );
  if (apiRes.isJson && apiRes.ok && Array.isArray(apiRes.data?.attendance)) {
    const local = getLocalAcademic();
    setLocalAcademic({ ...local, attendance: apiRes.data.attendance });
    return apiRes.data.attendance;
  }
  throw new Error(apiRes.data?.error || 'Gagal menyimpan presensi.');
}

export async function saveTeachingSchedule(
  item: Partial<TeachingScheduleItem>
): Promise<TeachingScheduleItem[]> {
  const apiRes = await safeApiFetch<{ schedules?: TeachingScheduleItem[]; error?: string }>(
    '/api/academic/schedules',
    {
      method: 'POST',
      headers: getStaffHeaders(),
      body: JSON.stringify(item)
    }
  );
  if (apiRes.isJson && apiRes.ok && Array.isArray(apiRes.data?.schedules)) {
    return apiRes.data.schedules;
  }
  throw new Error(apiRes.data?.error || 'Gagal menyimpan jadwal mengajar.');
}

export async function deleteTeachingSchedule(id: string): Promise<void> {
  await safeApiFetch(`/api/academic/schedules/${id}`, {
    method: 'DELETE',
    headers: getStaffHeaders()
  });
}

export async function saveAcademicGrade(
  payload: Partial<AcademicGradeRecord>
): Promise<AcademicGradeRecord[]> {
  const apiRes = await safeApiFetch<{ grades?: AcademicGradeRecord[]; error?: string }>(
    '/api/academic/grades',
    {
      method: 'POST',
      headers: getStaffHeaders(),
      body: JSON.stringify(payload)
    }
  );
  if (apiRes.isJson && apiRes.ok && Array.isArray(apiRes.data?.grades)) {
    return apiRes.data.grades;
  }
  throw new Error(apiRes.data?.error || 'Gagal menyimpan nilai rapor.');
}

export async function saveTahfizhLog(
  payload: Partial<TahfizhLogRecord>
): Promise<TahfizhLogRecord[]> {
  const apiRes = await safeApiFetch<{ tahfizhLogs?: TahfizhLogRecord[]; error?: string }>(
    '/api/academic/tahfizh',
    {
      method: 'POST',
      headers: getStaffHeaders(),
      body: JSON.stringify(payload)
    }
  );
  if (apiRes.isJson && apiRes.ok && Array.isArray(apiRes.data?.tahfizhLogs)) {
    return apiRes.data.tahfizhLogs;
  }
  throw new Error(apiRes.data?.error || 'Gagal menyimpan catatan mutabaah tahfizh.');
}

export async function deleteTahfizhLog(id: string): Promise<void> {
  await safeApiFetch(`/api/academic/tahfizh/${id}`, {
    method: 'DELETE',
    headers: getStaffHeaders()
  });
}

// ============================================================================
// ANTREAN PESAN MASSAL & INTEGRASI WHATSAPP API RESMI
// ============================================================================
const DEFAULT_WA_PUBLIC_CONFIG: WhatsAppApiPublicConfig = {
  providerMode: 'manual_wa_me',
  apiUrl: '',
  phoneNumberId: '',
  senderName: 'Panitia PSB Trubus Iman',
  hasApiToken: false
};

export async function fetchWhatsAppConfig(
  adminPassword = DEFAULT_ADMIN_PIN
): Promise<WhatsAppApiPublicConfig> {
  const apiRes = await safeApiFetch<{ config?: WhatsAppApiPublicConfig }>(
    '/api/admin/whatsapp/config',
    { headers: getStaffHeaders(adminPassword) }
  );
  if (apiRes.isJson && apiRes.ok && apiRes.data?.config) {
    try {
      localStorage.setItem(WA_CONFIG_STORAGE_KEY, JSON.stringify(apiRes.data.config));
    } catch {
      // ignore
    }
    return apiRes.data.config;
  }
  try {
    const raw = localStorage.getItem(WA_CONFIG_STORAGE_KEY);
    if (raw) return { ...DEFAULT_WA_PUBLIC_CONFIG, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return DEFAULT_WA_PUBLIC_CONFIG;
}

export async function saveWhatsAppConfig(
  payload: {
    providerMode: WhatsAppProviderMode;
    apiUrl: string;
    phoneNumberId: string;
    senderName: string;
    apiToken?: string;
  },
  adminPassword = DEFAULT_ADMIN_PIN
): Promise<WhatsAppApiPublicConfig> {
  const apiRes = await safeApiFetch<{ config?: WhatsAppApiPublicConfig; error?: string }>(
    '/api/admin/whatsapp/config',
    {
      method: 'PUT',
      headers: getStaffHeaders(adminPassword),
      body: JSON.stringify(payload)
    }
  );
  if (apiRes.isJson) {
    if (!apiRes.ok) {
      throw new Error(apiRes.data?.error || 'Gagal menyimpan konfigurasi WhatsApp API.');
    }
    if (apiRes.data?.config) {
      return apiRes.data.config;
    }
  }
  throw new Error('Gagal menyimpan konfigurasi WhatsApp API.');
}

export async function fetchWhatsAppQueue(
  adminPassword = DEFAULT_ADMIN_PIN
): Promise<WhatsAppQueueItem[]> {
  const apiRes = await safeApiFetch<{ queue?: WhatsAppQueueItem[] }>(
    '/api/admin/whatsapp/queue',
    { headers: getStaffHeaders(adminPassword) }
  );
  if (apiRes.isJson && apiRes.ok && Array.isArray(apiRes.data?.queue)) {
    try {
      localStorage.setItem(WA_QUEUE_STORAGE_KEY, JSON.stringify(apiRes.data.queue));
    } catch {
      // ignore
    }
    return apiRes.data.queue;
  }
  return [];
}

export async function enqueueWhatsAppBroadcast(
  payload: {
    applicantIds: string[];
    templateName: string;
    customMessage?: string;
  },
  adminPassword = DEFAULT_ADMIN_PIN
): Promise<{
  addedCount: number;
  queue: WhatsAppQueueItem[];
  applicants: SantriApplicant[];
}> {
  const apiRes = await safeApiFetch<{
    addedCount?: number;
    queue?: WhatsAppQueueItem[];
    applicants?: SantriApplicant[];
    error?: string;
  }>('/api/admin/whatsapp/queue', {
    method: 'POST',
    headers: getStaffHeaders(adminPassword),
    body: JSON.stringify(payload)
  });
  if (apiRes.isJson) {
    if (!apiRes.ok) {
      throw new Error(apiRes.data?.error || 'Gagal menambahkan antrean WhatsApp.');
    }
    if (apiRes.data?.queue && apiRes.data?.applicants) {
      setLocalApplicants(apiRes.data.applicants);
      return {
        addedCount: apiRes.data.addedCount || 0,
        queue: apiRes.data.queue,
        applicants: apiRes.data.applicants
      };
    }
  }
  throw new Error('Server antrean WhatsApp tidak merespons.');
}

export async function processWhatsAppQueue(
  options: { markManualSent?: boolean; queueIds?: string[] } = {},
  adminPassword = DEFAULT_ADMIN_PIN
): Promise<{
  sentCount: number;
  failedCount: number;
  queue: WhatsAppQueueItem[];
  applicants: SantriApplicant[];
}> {
  const apiRes = await safeApiFetch<{
    sentCount?: number;
    failedCount?: number;
    queue?: WhatsAppQueueItem[];
    applicants?: SantriApplicant[];
    error?: string;
  }>('/api/admin/whatsapp/send-queue', {
    method: 'POST',
    headers: getStaffHeaders(adminPassword),
    body: JSON.stringify(options)
  });
  if (apiRes.isJson) {
    if (!apiRes.ok) {
      throw new Error(apiRes.data?.error || 'Gagal memproses antrean WhatsApp.');
    }
    if (apiRes.data?.queue && apiRes.data?.applicants) {
      setLocalApplicants(apiRes.data.applicants);
      return {
        sentCount: apiRes.data.sentCount || 0,
        failedCount: apiRes.data.failedCount || 0,
        queue: apiRes.data.queue,
        applicants: apiRes.data.applicants
      };
    }
  }
  throw new Error('Server pengiriman WhatsApp tidak merespons.');
}

export async function markApplicantWhatsAppSent(
  applicantId: string,
  options: {
    status?: 'Sudah Dikirim' | 'Belum Dikirim' | 'Antrean' | 'Gagal';
    templateName?: string;
    queueItemId?: string;
  } = {},
  adminPassword = DEFAULT_ADMIN_PIN
): Promise<{ applicant: SantriApplicant; queue: WhatsAppQueueItem[] }> {
  const apiRes = await safeApiFetch<{
    applicant?: SantriApplicant;
    queue?: WhatsAppQueueItem[];
    error?: string;
  }>(`/api/admin/whatsapp/mark-sent/${applicantId}`, {
    method: 'POST',
    headers: getStaffHeaders(adminPassword),
    body: JSON.stringify(options)
  });
  if (apiRes.isJson && apiRes.ok && apiRes.data?.applicant) {
    return {
      applicant: apiRes.data.applicant,
      queue: apiRes.data.queue || []
    };
  }
  throw new Error(apiRes.data?.error || 'Gagal memperbarui status pengiriman WhatsApp.');
}

export async function deleteWhatsAppQueueItem(
  id: string,
  adminPassword = DEFAULT_ADMIN_PIN
): Promise<WhatsAppQueueItem[]> {
  const apiRes = await safeApiFetch<{ queue?: WhatsAppQueueItem[] }>(
    `/api/admin/whatsapp/queue/${id}`,
    {
      method: 'DELETE',
      headers: getStaffHeaders(adminPassword)
    }
  );
  return apiRes.isJson && apiRes.ok && Array.isArray(apiRes.data?.queue) ? apiRes.data.queue : [];
}
