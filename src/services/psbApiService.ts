import {
  AuditLogEntry,
  PersistenceMetaSummary,
  PSBConfig,
  SantriApplicant,
  StaffAccountPublic,
  StaffRole,
  StaffSessionInfo,
  UniformSizes,
  WebVersionCategory,
  WebVersionEntry,
  WhatsAppApiPublicConfig,
  WhatsAppAutoEventsConfig,
  WhatsAppProviderMode,
  WhatsAppQueueItem
} from '../types';
import {
  DEFAULT_SUPABASE_BUCKET,
  SUPABASE_ADMIN_ACCOUNT,
  syncApplicantAndDocumentsToSupabase,
  isCloudSupabaseConfigured,
  CloudSyncResult,
  pushCloudConfigSnapshot,
  pushCloudConfigSnapshotDetailed,
  fetchCloudConfigSnapshot,
  pushCloudApplicantsSnapshot,
  fetchCloudApplicantsSnapshot,
  pushCloudFullStoreSnapshot,
  pushCloudVersionsSnapshot,
  fetchCloudVersionsSnapshot,
  pushCloudWaSnapshot,
  fetchCloudWaSnapshot,
  broadcastCloudLiveSync,
  testBrowserSupabaseReadWrite,
  BrowserSupabaseDiagnoseResult
} from './supabaseStorageService';
import {
  notifyLocalRealtimeMutation,
  updateKnownLiveRevision
} from './realtimeSyncService';
import {
  canCurrentUserWriteAdminFirestore,
  deleteFirestoreApplicant,
  fetchFirestoreApplicants,
  fetchFirestorePortalConfig,
  fetchFirestoreWaQueue,
  fetchFirestoreWebVersions,
  saveFirestorePortalConfig,
  syncAllAdminStateToFirestore,
  syncFirestoreWaQueue,
  upsertFirestoreApplicant,
  upsertFirestoreWebVersion
} from './firestoreSyncService';
import { getRegistrationCountdownState } from '../utils/registrationSchedule';

declare const __PSB_BUILD_FINGERPRINT__: string;

const CONFIG_STORAGE_KEY = 'psb_trubus_iman_config_v5';
const LEGACY_CONFIG_KEYS = [
  'psb_trubus_iman_config_v4',
  'psb_trubus_iman_config_v3',
  'psb_trubus_iman_config_v2',
  'psb_trubus_iman_config_v1'
];
const APPLICANTS_STORAGE_KEY = 'psb_trubus_iman_applicants_v2';
const LEGACY_APPLICANTS_KEYS = ['psb_trubus_iman_applicants_v1'];
const DELETED_APPLICANTS_STORAGE_KEY = 'psb_trubus_iman_deleted_applicants_v1';
const WA_QUEUE_STORAGE_KEY = 'psb_trubus_iman_wa_queue_v1';
const WA_CONFIG_STORAGE_KEY = 'psb_trubus_iman_wa_cfg_v1';
const WEB_VERSIONS_STORAGE_KEY = 'psb_trubus_iman_web_versions_v1';
export const DEFAULT_ADMIN_PIN = '2011';
const VALID_ADMIN_PINS = [
  '2011',
  '2022',
  ...(import.meta.env.VITE_ADMIN_PASSWORD
    ? [String(import.meta.env.VITE_ADMIN_PASSWORD).trim()]
    : [])
];

function isValidClientAdminPin(pin: string): boolean {
  const cleaned = String(pin || '').trim();
  return Boolean(cleaned) && VALID_ADMIN_PINS.includes(cleaned);
}

// Strictly in-memory admin session storage (never written to localStorage/sessionStorage)
interface InMemoryAdminSession {
  token: string;
  adminPassword: string;
  role: StaffRole;
  userId: string;
  username: string;
  fullName: string;
}

const adminSession: InMemoryAdminSession = {
  token: '',
  adminPassword: '',
  role: 'admin_utama',
  userId: '',
  username: '',
  fullName: ''
};

export function getAdminSessionInfo(): StaffSessionInfo | null {
  if (!adminSession.token && !adminSession.adminPassword) return null;
  return {
    role: adminSession.role || 'admin_utama',
    userId: adminSession.userId || 'admin_utama',
    username: adminSession.username || 'admin',
    fullName: adminSession.fullName || 'Administrator Utama PSB'
  };
}

export function clearAdminSession(): void {
  adminSession.token = '';
  adminSession.adminPassword = '';
  adminSession.role = 'admin_utama';
  adminSession.userId = '';
  adminSession.username = '';
  adminSession.fullName = '';
}

function getStaffHeaders(explicitAdminPassword?: string): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (adminSession.token) {
    headers['Authorization'] = `Bearer ${adminSession.token}`;
  }
  const pin = explicitAdminPassword || adminSession.adminPassword;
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
  heroHeading: 'Penerimaan Santri & Santriwati Baru 2027–2028',
  heroSubheading:
    'Tahun Ajaran 2027 - 2028 · Isi formulir online, pantau mekanisme pendaftaran, dan terima info resmi langsung ke WhatsApp.',
  registrationOpenDate: '2027-01-04T00:00:00+08:00',
  registrationCloseDate: '2027-02-28T23:59:59+08:00',
  isRegistrationOpen: true,
  announcements: [
    {
      id: 'open-announcement',
      badgeText: 'SYARAT & PEMBUKAAN PENDAFTARAN',
      dateText: '04 Januari 2027 – 28 Februari 2027',
      title: 'Penerimaan Santri & Santriwati Baru TA 2027–2028',
      arabicGreeting: 'بسم الله الرحمن الرحيم',
      content:
        'Pengambilan dan penyerahan formulir pendaftaran dimulai 04 Januari 2027 – 28 Februari 2027 secara online atau di Kantor Al-Fatihah Pondok Pesantren Trubus Iman. Persiapkan Syarat Pendaftaran:',
      checklist: [
        'Biaya Pendaftaran Rp. 300.000 (Transfer BSI 7177124359 a.n. Pondok Pesantren Trubus Iman)',
        'Fotokopi Akta Kelahiran anak (1 lembar)',
        'Fotokopi KTP (orang tua/wali), KK dan KIA (1 lembar)',
        'Pas Foto 3x4 (2 lembar) — Kemeja putih / kerudung putih (SD: Latar Merah, MTs/MA: Latar Biru)',
        'Surat Keterangan Lulus (SKL) dari Sekolah Sebelumnya',
        'Surat Kesehatan (Rumah Sakit, Klinik atau dari Puskesmas)',
        'Ceklis Formulir Digital Pernyataan Kesediaan Belajar di Pondok Pesantren Trubus Iman'
      ],
      variant: 'opening'
    },
    {
      id: 'close-announcement',
      badgeText: 'MEKANISME & BIAYA PSB 2027–2028',
      dateText: '27 Maret – 11 Juli 2027',
      title: 'Sosialisasi, Pelunasan Biaya & Awal Masuk',
      content:
        'Jadwal resmi mekanisme pendaftaran santri & santriwati baru setelah penyerahan formulir (28 Februari 2027):',
      checklist: [
        'Sosialisasi calon wali santri/santriwati bersama pimpinan pondok & wawancara calon santri: 27 Maret 2027',
        'Pelunasan biaya pendaftaran (Daftar Ulang): 27 Maret 2027 – 10 April 2027',
        'Total Daftar Administrasi Pembayaran PSB: Biaya MTs Rp. 9.000.000 | Biaya MA Rp. 9.500.000',
        'Awal masuk tahun ajaran baru santri-santriwati baru: 11 Juli 2027'
      ],
      variant: 'closing'
    }
  ],
  timeline: [
    {
      id: 1,
      numberLabel: '1. Data Masuk',
      title: '1. Data Masuk',
      dateRange: '04 Januari – 28 Februari 2027',
      description: 'Pengambilan & penyerahan formulir di Kantor Al-Fatihah / Online',
      iconName: 'inbox',
      isActive: true
    },
    {
      id: 2,
      numberLabel: '2. Verifikasi',
      title: '2. Verifikasi',
      dateRange: '04 Jan – 28 Feb 2027',
      description: 'Pemeriksaan Akta, KTP/KK/KIA, Pas Foto 3x4, SKL & Surat Kesehatan',
      iconName: 'badge-check',
      isActive: true
    },
    {
      id: 3,
      numberLabel: '3. Upload adm. PSB 300',
      title: '3. Upload adm. PSB 300',
      dateRange: 'Biaya Pendaftaran Rp. 300.000',
      description: 'Transfer BSI 7177124359 & upload bukti untuk Nomor Urut Tes',
      iconName: 'credit-card',
      isActive: true
    },
    {
      id: 4,
      numberLabel: '4. Sosialisasi & Wawancara',
      title: '4. Sosialisasi & Wawancara',
      dateRange: 'Sabtu, 27 Maret 2027',
      description: 'Sosialisasi wali santri bersama Pimpinan Pondok & wawancara calon santri',
      iconName: 'hourglass',
      isActive: false
    },
    {
      id: 5,
      numberLabel: '5. Pelunasan Biaya PSB',
      title: '5. Pelunasan Biaya PSB',
      dateRange: '27 Maret – 10 April 2027',
      description: 'Pelunasan daftar ulang (MTs Rp. 9.000.000 | MA Rp. 9.500.000)',
      iconName: 'clipboard-list',
      isActive: false
    },
    {
      id: 6,
      numberLabel: '6. Awal Masuk Ajaran Baru',
      title: '6. Awal Masuk Ajaran Baru',
      dateRange: 'Ahad, 11 Juli 2027',
      description: 'Awal masuk tahun ajaran baru santri-santriwati TA 2027–2028',
      iconName: 'megaphone',
      isActive: false
    }
  ],
    contact: {
      address:
        'Jl. Salak Pondoh, Blok C, Desa Padang Pengrapat, Kec. Tanah Grogot, Kab. Paser, Kalimantan Timur 76251',
      email: '',
      phone: '0815-3292-0683',
      whatsapp: '081532920683',
      website: 'trubusiman.sch.id',
      contactPersons: [
        { name: 'Ustadz Miftah', phone: '0815-3292-0683' },
        { name: 'Ustadz Mujib', phone: '0813-4895-6616' },
        { name: 'Ustadzah Nisa', phone: '0823-4525-1224' }
      ],
      mapsEmbedUrl:
        'https://www.google.com/maps?q=Pondok+Pesantren+Trubus+Iman+Paser+Kalimantan+Timur&output=embed',
      mapsExternalUrl:
        'https://maps.google.com/?q=Pondok+Pesantren+Trubus+Iman+Paser+Kalimantan+Timur'
    },
    socialLinks: {
      whatsappUrl: 'https://wa.me/6281532920683',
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
      formTitle: 'Formulir Pendaftaran Santri & Santriwati Baru 2027–2028',
      formSubtitle: 'Pondok Pesantren Trubus Iman · Berfikir Modern, Berakhlak Al-Qur\'an',
      availableLevels: ['MTs', 'MA', 'SD / MI'],
      requiredDocuments: [
        {
          docType: 'foto',
          label: 'Pas Foto 3x4 (2 Lembar · Kemeja/Kerudung Putih)',
          hint: 'MTs / MA: Background Biru · SD: Background Merah (JPG/PNG)',
          isPasFoto: true
        },
        {
          docType: 'akta',
          label: 'Fotokopi Akta Kelahiran Anak (1 Lembar)',
          hint: 'Format PDF atau JPG/PNG jelas terbaca'
        },
        {
          docType: 'kk',
          label: 'Fotokopi Kartu Keluarga (KK) (1 Lembar)',
          hint: 'Format PDF atau JPG/PNG terbaru'
        },
        {
          docType: 'ktp_ortu',
          label: 'Fotokopi KTP (Orang Tua/Wali) & KIA (1 Lembar)',
          hint: 'Unggah KTP Orang Tua/Wali & KIA anak (PDF atau JPG/PNG)'
        },
        {
          docType: 'rapor',
          label: 'Surat Keterangan Lulus (SKL) / Rapor Sekolah Sebelumnya',
          hint: 'SKL dari sekolah sebelumnya atau halaman rapor terakhir (PDF/JPG/PNG)'
        },
        {
          docType: 'surat_sehat',
          label: 'Surat Kesehatan (Rumah Sakit, Klinik, atau Puskesmas)',
          hint: 'Surat keterangan sehat dari Rumah Sakit, Klinik, atau Puskesmas (PDF/JPG/PNG)'
        }
      ],
      agreementEnabled: true,
      agreementTitle:
        'Formulir Digital Pernyataan Persetujuan Kesediaan Belajar di Pondok Pesantren Trubus Iman',
      agreementCheckLabel:
        'Saya selaku Orang Tua / Wali dan Calon Santri menyetujui seluruh isi pernyataan di atas, bersedia belajar dan tinggal di Pondok Pesantren Trubus Iman, serta menyerahkan pendidikan santri sepenuhnya kepada pihak Pondok Pesantren.',
      agreementStatementText: [
        'Dengan memohon ridho Allah Subhanahu wa Ta’ala, kami selaku Orang Tua / Wali dari calon santri tersebut di atas dengan penuh kesadaran dan keikhlasan menyatakan:',
        '1. Menyetujui dan bersedia agar putra/putri kami belajar serta mengikuti seluruh program pendidikan dan pembinaan kepesantrenan di Pondok Pesantren Trubus Iman hingga selesai.',
        '2. Menyerahkan sepenuhnya pendidikan akademik, keagamaan, tahfizhul Qur’an, pembinaan akhlak, serta penegakan disiplin putra/putri kami kepada Pimpinan dan Dewan Guru Pondok Pesantren Trubus Iman.',
        '3. Sanggup mematuhi seluruh peraturan, tata tertib, norma kesantrian, dan ketentuan administrasi yang ditetapkan oleh Pondok Pesantren Trubus Iman.',
        '4. Menerima segala kebijakan dan keputusan pembinaan Pimpinan Pondok Pesantren Trubus Iman demi kebaikan, keselamatan, dan keberkahan pendidikan putra/putri kami.'
      ].join('\n')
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
    level: 'MTs',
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
    level: 'MTs',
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

export function normalizeConfig(cfg: Partial<PSBConfig>): PSBConfig {
  const isLegacyNovSchedule =
    cfg.registrationOpenDate === '2026-11-16T00:00:00+08:00' &&
    cfg.registrationCloseDate === '2026-12-16T23:59:59+08:00';

  const hasAdmStageInTimeline =
    Array.isArray(cfg.timeline) &&
    cfg.timeline.some(
      (st) =>
        st.title?.toLowerCase().includes('adm. psb 300') ||
        st.title?.toLowerCase().includes('upload adm')
    );

  const hasBrochureTimeline =
    Array.isArray(cfg.timeline) &&
    cfg.timeline.some((st) => (st.dateRange || '').includes('04 Jan') || (st.dateRange || '').includes('27 Maret 2027'));

  const resolvedTimeline =
    isLegacyNovSchedule && !hasBrochureTimeline
      ? DEFAULT_PSB_CONFIG.timeline
      : hasAdmStageInTimeline
      ? cfg.timeline!
      : DEFAULT_PSB_CONFIG.timeline;

  const resolvedAnnouncements =
    isLegacyNovSchedule ||
    (Array.isArray(cfg.announcements) &&
      cfg.announcements[0]?.dateText === '16 November 2026')
      ? DEFAULT_PSB_CONFIG.announcements
      : Array.isArray(cfg.announcements) && cfg.announcements.length > 0
      ? cfg.announcements
      : DEFAULT_PSB_CONFIG.announcements;

  const {
    infoLinks: _omittedInfoLinks,
    gallery: _omittedGallery,
    quotaConfig: _omittedQuotaConfig,
    ...restCfg
  } = cfg as any;

  const merged: PSBConfig = {
    ...DEFAULT_PSB_CONFIG,
    ...restCfg,
    heroHeading:
      !cfg.heroHeading ||
      cfg.heroHeading === 'Pendaftaran Santri - Santriwati Baru 2027–2028'
        ? DEFAULT_PSB_CONFIG.heroHeading
        : cfg.heroHeading,
    heroSubheading: (() => {
      const rawSub = String(cfg.heroSubheading || '').trim();
      if (
        !rawSub ||
        rawSub ===
          'Isi formulir secara online, pantau proses pendaftaran, dan terima kabar langsung melalui E-mail / WhatsApp.'
      ) {
        return DEFAULT_PSB_CONFIG.heroSubheading;
      }
      const cleaned = rawSub
        .replace(/\s*Seluruh data pendaftar tersimpan otomatis di Supabase\s*\([^)]*\)\.?/gi, '')
        .trim();
      return cleaned || DEFAULT_PSB_CONFIG.heroSubheading;
    })(),
    registrationOpenDate: isLegacyNovSchedule
      ? DEFAULT_PSB_CONFIG.registrationOpenDate
      : cfg.registrationOpenDate || DEFAULT_PSB_CONFIG.registrationOpenDate,
    registrationCloseDate: isLegacyNovSchedule
      ? DEFAULT_PSB_CONFIG.registrationCloseDate
      : cfg.registrationCloseDate || DEFAULT_PSB_CONFIG.registrationCloseDate,
    announcements: resolvedAnnouncements,
    timeline: resolvedTimeline,
    contact: (() => {
      const rawContact = {
        ...DEFAULT_PSB_CONFIG.contact,
        ...(cfg.contact || {})
      };
      const normalizedAddress =
        !rawContact.address ||
        rawContact.address.trim() ===
          'Jl. Padat Karya Desa Padang Pengrapat, Kec. Tanah Grogot, Kab. Paser, Kalimantan Timur 76251'
          ? DEFAULT_PSB_CONFIG.contact.address
          : rawContact.address;
      const normalizedEmail =
        rawContact.email?.trim().toLowerCase() === 'psb@trubusiman.ponpes.id'
          ? ''
          : rawContact.email || '';
      const normalizedPhone =
        !rawContact.phone || rawContact.phone.trim() === '085645375707'
          ? DEFAULT_PSB_CONFIG.contact.phone
          : rawContact.phone;
      const normalizedWhatsapp =
        !rawContact.whatsapp || rawContact.whatsapp.trim() === '085645375707'
          ? DEFAULT_PSB_CONFIG.contact.whatsapp
          : rawContact.whatsapp;
      const normalizedWebsite =
        !rawContact.website ||
        rawContact.website.trim().toLowerCase() === 'trubusiman.ponpes.id'
          ? DEFAULT_PSB_CONFIG.contact.website
          : rawContact.website;
      const normalizedContactPersons = Array.isArray(cfg.contact?.contactPersons)
        ? cfg.contact.contactPersons
        : DEFAULT_PSB_CONFIG.contact.contactPersons;
      return {
        ...rawContact,
        address: normalizedAddress,
        email: normalizedEmail,
        phone: normalizedPhone,
        whatsapp: normalizedWhatsapp,
        website: normalizedWebsite,
        contactPersons: normalizedContactPersons
      };
    })(),
    socialLinks: {
      ...DEFAULT_PSB_CONFIG.socialLinks!,
      ...(cfg.socialLinks || {}),
      whatsappUrl:
        !cfg.socialLinks?.whatsappUrl ||
        cfg.socialLinks.whatsappUrl === 'https://wa.me/6285645375707'
          ? DEFAULT_PSB_CONFIG.socialLinks!.whatsappUrl
          : cfg.socialLinks.whatsappUrl,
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
    formConfig: (() => {
      const baseDocs =
        cfg.formConfig?.requiredDocuments && cfg.formConfig.requiredDocuments.length > 0
          ? [...cfg.formConfig.requiredDocuments]
          : [...DEFAULT_PSB_CONFIG.formConfig!.requiredDocuments];
      try {
        const m6Done = localStorage.getItem('psb_m6_surat_sehat_migrated_v1');
        if (!m6Done) {
          const hasSuratSehat = baseDocs.some(
            (d) =>
              d?.docType === 'surat_sehat' ||
              String(d?.label || '').toLowerCase().includes('surat keterangan sehat')
          );
          if (!hasSuratSehat) {
            const defDoc = DEFAULT_PSB_CONFIG.formConfig!.requiredDocuments.find(
              (d) => d.docType === 'surat_sehat'
            );
            if (defDoc) baseDocs.push(defDoc);
          }
          localStorage.setItem('psb_m6_surat_sehat_migrated_v1', '1');
        }
      } catch {
        // ignore
      }
      const isLegacyLevels =
        Array.isArray(cfg.formConfig?.availableLevels) &&
        cfg.formConfig.availableLevels.length === 3 &&
        cfg.formConfig.availableLevels[0] === 'SD / MI' &&
        cfg.formConfig.availableLevels[1] === 'SMP / MTs' &&
        cfg.formConfig.availableLevels[2] === 'SMA / MA';
      return {
        ...DEFAULT_PSB_CONFIG.formConfig!,
        ...(cfg.formConfig || {}),
        formTitle:
          !cfg.formConfig?.formTitle ||
          cfg.formConfig.formTitle === 'Formulir Pendaftaran Santri - Santriwati Baru 2027–2028'
            ? DEFAULT_PSB_CONFIG.formConfig!.formTitle
            : cfg.formConfig.formTitle,
        availableLevels:
          isLegacyLevels ||
          !cfg.formConfig?.availableLevels ||
          cfg.formConfig.availableLevels.length === 0
            ? DEFAULT_PSB_CONFIG.formConfig!.availableLevels
            : cfg.formConfig.availableLevels,
        requiredDocuments: baseDocs,
        agreementEnabled:
          cfg.formConfig?.agreementEnabled !== undefined
            ? cfg.formConfig.agreementEnabled
            : true,
        agreementTitle:
          cfg.formConfig?.agreementTitle ||
          DEFAULT_PSB_CONFIG.formConfig!.agreementTitle,
        agreementCheckLabel:
          cfg.formConfig?.agreementCheckLabel ||
          DEFAULT_PSB_CONFIG.formConfig!.agreementCheckLabel,
        agreementStatementText:
          cfg.formConfig?.agreementStatementText ||
          DEFAULT_PSB_CONFIG.formConfig!.agreementStatementText
      };
    })(),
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
    // Non-destructive migration from any prior client localStorage version
    for (const oldKey of LEGACY_CONFIG_KEYS) {
      const legacyRaw = localStorage.getItem(oldKey);
      if (legacyRaw) {
        const migrated = normalizeConfig(JSON.parse(legacyRaw));
        localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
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
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
    for (const oldKey of LEGACY_APPLICANTS_KEYS) {
      const legacyRaw = localStorage.getItem(oldKey);
      if (legacyRaw) {
        const parsed = JSON.parse(legacyRaw);
        if (Array.isArray(parsed)) {
          localStorage.setItem(APPLICANTS_STORAGE_KEY, JSON.stringify(parsed));
          return parsed;
        }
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

function toTimestampMs(iso?: string): number {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function getDeletedApplicantsMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(DELETED_APPLICANTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore
  }
  return {};
}

function setDeletedApplicantsMap(map: Record<string, string>) {
  try {
    localStorage.setItem(DELETED_APPLICANTS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function pickNewerConfig(a: PSBConfig | null, b: PSBConfig | null): PSBConfig | null {
  if (!a) return b;
  if (!b) return a;
  const aTs = toTimestampMs(a.updatedAt || a.driveConfig?.lastSyncedAt);
  const bTs = toTimestampMs(b.updatedAt || b.driveConfig?.lastSyncedAt);
  return bTs > aTs ? b : a;
}

function mergeApplicantsNewestWins(
  primaryList: SantriApplicant[],
  secondaryList: SantriApplicant[],
  deletedMap: Record<string, string> = {}
): SantriApplicant[] {
  const byId = new Map<string, SantriApplicant>();

  const consider = (item: SantriApplicant) => {
    if (!item?.id) return;
    const delTs = toTimestampMs(deletedMap[item.id]);
    const itemTs = toTimestampMs(item.updatedAt || item.createdAt);
    if (delTs > itemTs) return;
    const existing = byId.get(item.id);
    if (!existing) {
      byId.set(item.id, item);
      return;
    }
    const existingTs = toTimestampMs(existing.updatedAt || existing.createdAt);
    if (itemTs > existingTs) {
      byId.set(item.id, item);
    }
  };

  for (const item of primaryList || []) consider(item);
  for (const item of secondaryList || []) consider(item);

  return Array.from(byId.values()).sort(
    (a, b) => toTimestampMs(b.createdAt || b.updatedAt) - toTimestampMs(a.createdAt || a.updatedAt)
  );
}

function computeNextRegistrationNumber(list: SantriApplicant[]): {
  regNum: string;
  padded: string;
} {
  let maxSeq = 0;
  for (const a of list || []) {
    const m = String(a?.registrationNumber || '').match(/(\d+)$/);
    if (m) {
      const val = Number(m[1]);
      if (Number.isFinite(val) && val > maxSeq) maxSeq = val;
    }
  }
  const padded = String(maxSeq + 1).padStart(4, '0');
  return { regNum: `PSB-TI-2027-${padded}`, padded };
}

/**
 * Automatically snapshots the latest PSB configuration & full store to Supabase Storage in the background.
 */
async function autoBackupConfigToSupabase(config: PSBConfig): Promise<CloudSyncResult> {
  try {
    const bucketName = config.driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET;
    return await pushCloudConfigSnapshotDetailed(config, bucketName);
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Gagal sinkron ke Supabase Cloud.' };
  }
}

export async function syncFullStateToCloud(overrideConfig?: PSBConfig): Promise<boolean> {
  const localCfg = normalizeConfig(overrideConfig || getLocalConfig());
  let firestoreOk = false;

  try {
    if (await canCurrentUserWriteAdminFirestore()) {
      const fsApplicants = await fetchFirestoreApplicants().catch(() => null);
      const mergedForFs = fsApplicants
        ? mergeApplicantsNewestWins(getLocalApplicants(), fsApplicants, getDeletedApplicantsMap())
        : getLocalApplicants();
      setLocalApplicants(mergedForFs);
      const fsRes = await syncAllAdminStateToFirestore({
        config: localCfg,
        applicants: mergedForFs,
        waQueue: getLocalWaQueue(),
        versions: getLocalWebVersionBundle().versions
      });
      firestoreOk = fsRes.ok;
    }
  } catch {
    firestoreOk = false;
  }

  if (!isCloudSupabaseConfigured()) {
    return firestoreOk;
  }

  try {
    const bucketName = localCfg.driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET;

    const [remoteCfg, remoteAppsSnap] = await Promise.all([
      fetchCloudConfigSnapshot(bucketName).catch(() => null),
      fetchCloudApplicantsSnapshot(bucketName).catch(() => null)
    ]);

    const cfg = overrideConfig
      ? localCfg
      : normalizeConfig(pickNewerConfig(localCfg, remoteCfg ? normalizeConfig(remoteCfg) : null) || localCfg);

    const deletedMap = {
      ...getDeletedApplicantsMap(),
      ...(remoteAppsSnap?.deletedApplicantIds || {})
    };
    setDeletedApplicantsMap(deletedMap);

    const applicants = mergeApplicantsNewestWins(
      getLocalApplicants(),
      remoteAppsSnap?.applicants || [],
      deletedMap
    );
    setLocalApplicants(applicants);

    const waQueue = getLocalWaQueue();
    const versionBundle = getLocalWebVersionBundle();
    const nowIso = new Date().toISOString();

    const [cfgOk, appsOk, fullOk] = await Promise.all([
      pushCloudConfigSnapshot(cfg, bucketName),
      pushCloudApplicantsSnapshot(applicants, deletedMap, bucketName),
      pushCloudWaSnapshot(waQueue, undefined, bucketName),
      pushCloudVersionsSnapshot(versionBundle.versions, bucketName),
      pushCloudFullStoreSnapshot(
        {
          config: cfg,
          applicants,
          waQueue,
          versionHistory: versionBundle.versions,
          _meta: {
            lastSavedAt: nowIso,
            configUpdatedAt: cfg.updatedAt || nowIso,
            deletedApplicantIds: deletedMap
          }
        },
        bucketName
      )
    ]);
    return Boolean(firestoreOk || cfgOk || appsOk || fullOk);
  } catch {
    return firestoreOk;
  }
}

export interface SupabaseDiagnoseSummary {
  server: {
    reachable: boolean;
    serverEnvConfigured: boolean;
    hasServiceRoleKey: boolean;
    storageOk: boolean;
    tableOk: boolean;
    storageError?: string;
    tableError?: string;
  };
  browser: BrowserSupabaseDiagnoseResult;
  overallReady: boolean;
  recommendation: string;
}

export async function diagnoseSupabaseCrossDeviceSync(
  adminPassword = DEFAULT_ADMIN_PIN
): Promise<SupabaseDiagnoseSummary> {
  const bucketName = getLocalConfig().driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET;
  const [serverRes, browserRes] = await Promise.all([
    safeApiFetch<{
      serverEnvConfigured?: boolean;
      hasServiceRoleKey?: boolean;
      storageOk?: boolean;
      tableOk?: boolean;
      storageError?: string;
      tableError?: string;
    }>(`/api/supabase/diagnose?bucket=${encodeURIComponent(bucketName)}`, {
      headers: getStaffHeaders(adminPassword)
    }),
    testBrowserSupabaseReadWrite(bucketName)
  ]);

  const server = {
    reachable: Boolean(serverRes.isJson && serverRes.ok),
    serverEnvConfigured: Boolean(serverRes.data?.serverEnvConfigured),
    hasServiceRoleKey: Boolean(serverRes.data?.hasServiceRoleKey),
    storageOk: Boolean(serverRes.data?.storageOk),
    tableOk: Boolean(serverRes.data?.tableOk),
    storageError: serverRes.data?.storageError,
    tableError: serverRes.data?.tableError
  };

  const serverWritable = server.serverEnvConfigured && (server.storageOk || server.tableOk);
  const browserWritable = browserRes.clientEnvConfigured && (browserRes.storageOk || browserRes.tableOk);
  const overallReady = serverWritable || browserWritable;

  let recommendation = '';
  if (overallReady && (server.storageOk || browserRes.storageOk) && (server.tableOk || browserRes.tableOk)) {
    recommendation =
      'Sinkronisasi Supabase Cloud aktif penuh! Setiap pembaruan Admin di browser mana pun otomatis tersimpan online dan langsung tampil di semua perangkat.';
  } else if (!server.serverEnvConfigured && !browserRes.clientEnvConfigured) {
    recommendation =
      server.storageError ||
      'Environment Variable Supabase (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) belum diatur atau formatnya belum valid pada hosting (Vercel / server). Perbaiki Environment Variables lalu Redeploy.';
  } else if (!server.storageOk && !browserRes.storageOk && !server.tableOk && !browserRes.tableOk) {
    recommendation = `Penulisan ke Supabase belum berhasil (${server.storageError || browserRes.storageError || server.tableError || browserRes.tableError || 'periksa RLS / SQL Setup'}). Salin & jalankan SQL Setup di SQL Editor Supabase Anda.`;
  } else {
    recommendation =
      'Sebagian jalur Supabase sudah aktif. Pastikan SQL Setup (bucket publik & tabel psb_sync_state) sudah dijalankan agar Storage dan tabel sinkronisasi berfungsi penuh.';
  }

  return {
    server,
    browser: browserRes,
    overallReady,
    recommendation
  };
}

async function safeApiFetch<T = any>(
  url: string,
  options?: RequestInit
): Promise<{ ok: boolean; status: number; data: T | null; isJson: boolean }> {
  try {
    const mergedHeaders: Record<string, string> = {
      'Cache-Control': 'no-cache',
      Pragma: 'no-cache',
      ...((options?.headers as Record<string, string>) || {})
    };
    const res = await fetch(url, {
      ...options,
      cache: 'no-store',
      headers: mergedHeaders
    });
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

export async function verifyStaffLogin(
  password: string,
  username?: string
): Promise<{ authenticated: boolean; session?: StaffSessionInfo; error?: string }> {
  const cleanedPin = String(password || '').trim();
  const cleanedUser = String(username || '').trim().toLowerCase();
  const apiRes = await safeApiFetch<{
    authenticated?: boolean;
    role?: StaffRole;
    userId?: string;
    username?: string;
    fullName?: string;
    token?: string;
    error?: string;
  }>('/api/admin/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: cleanedPin, username: cleanedUser || undefined })
  });

  if (apiRes.isJson && apiRes.data) {
    if (apiRes.ok && apiRes.data.authenticated) {
      adminSession.token = apiRes.data.token || '';
      adminSession.adminPassword = !cleanedUser || cleanedUser === 'admin' ? cleanedPin : '';
      adminSession.role = apiRes.data.role || 'admin_utama';
      adminSession.userId = apiRes.data.userId || 'admin_utama';
      adminSession.username = apiRes.data.username || cleanedUser || 'admin';
      adminSession.fullName = apiRes.data.fullName || 'Administrator Utama PSB';
      return {
        authenticated: true,
        session: {
          role: adminSession.role,
          userId: adminSession.userId,
          username: adminSession.username,
          fullName: adminSession.fullName
        }
      };
    }
    if (apiRes.status === 401 || apiRes.status === 403) {
      return {
        authenticated: false,
        error: apiRes.data.error || 'Kode otorisasi atau kredensial staf salah.'
      };
    }
  }

  // Fallback for static deployments without Express backend
  if ((!cleanedUser || cleanedUser === 'admin') && isValidClientAdminPin(cleanedPin)) {
    adminSession.adminPassword = cleanedPin;
    adminSession.role = 'admin_utama';
    adminSession.userId = 'admin_utama';
    adminSession.username = 'admin';
    adminSession.fullName = 'Administrator Utama PSB';
    return {
      authenticated: true,
      session: {
        role: 'admin_utama',
        userId: 'admin_utama',
        username: 'admin',
        fullName: 'Administrator Utama PSB'
      }
    };
  }
  return { authenticated: false, error: 'Kode otorisasi salah.' };
}

export async function verifyAdminPassword(password: string): Promise<boolean> {
  const res = await verifyStaffLogin(password);
  return res.authenticated;
}

export function computeDefaultTotalFee(level: string): number {
  const l = String(level || '').toUpperCase();
  if (l.includes('MA')) return 9500000;
  if (l.includes('SD')) return 8500000;
  return 9000000;
}

export async function checkDuplicateNik(nik: string): Promise<{
  exists: boolean;
  applicantSummary?: {
    registrationNumber: string;
    fullNameMasked: string;
    level: string;
    gender: string;
    createdAt?: string;
  };
}> {
  const cleanNik = String(nik || '').replace(/\D/g, '');
  if (cleanNik.length < 16) return { exists: false };

  const apiRes = await safeApiFetch<{
    exists?: boolean;
    applicantSummary?: {
      registrationNumber: string;
      fullNameMasked: string;
      level: string;
      gender: string;
      createdAt?: string;
    };
  }>(`/api/applicants/check-nik?nik=${encodeURIComponent(cleanNik)}`);

  if (apiRes.isJson && apiRes.ok && apiRes.data) {
    return {
      exists: Boolean(apiRes.data.exists),
      applicantSummary: apiRes.data.applicantSummary
    };
  }

  const localApps = getLocalApplicants();
  const found = localApps.find((a) => String(a.nik || '').replace(/\D/g, '') === cleanNik);
  if (!found) return { exists: false };
  const maskedName = String(found.fullName || '')
    .split(/\s+/)
    .map((p) => (p.length <= 2 ? `${p[0] || ''}*` : `${p.slice(0, 2)}***`))
    .join(' ');
  return {
    exists: true,
    applicantSummary: {
      registrationNumber: found.registrationNumber,
      fullNameMasked: maskedName,
      level: found.level,
      gender: found.gender,
      createdAt: found.createdAt
    }
  };
}

export async function fetchPSBConfigBundle(): Promise<{
  config: PSBConfig;
  persistenceMeta?: PersistenceMetaSummary;
}> {
  const localCfg = getLocalConfig();
  const bucketName = localCfg.driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET;

  const [apiRes, cloudCfg, firestoreCfg] = await Promise.all([
    safeApiFetch<{
      config?: PSBConfig;
      liveRevision?: number;
      persistenceMeta?: PersistenceMetaSummary;
    }>('/api/config'),
    isCloudSupabaseConfigured()
      ? fetchCloudConfigSnapshot(bucketName).catch(() => null)
      : Promise.resolve(null),
    fetchFirestorePortalConfig().catch(() => null)
  ]);

  updateKnownLiveRevision(
    apiRes.data?.liveRevision ?? apiRes.data?.persistenceMeta?.liveRevision
  );

  const serverCfg =
    apiRes.isJson && apiRes.ok && apiRes.data?.config
      ? normalizeConfig(apiRes.data.config)
      : null;
  const normalizedCloudCfg = cloudCfg ? normalizeConfig(cloudCfg) : null;
  const normalizedFirestoreCfg = firestoreCfg
    ? normalizeConfig({
        ...localCfg,
        ...firestoreCfg,
        contact: {
          ...localCfg.contact,
          ...(firestoreCfg.contact || {})
        },
        socialLinks: {
          ...(localCfg.socialLinks || {}),
          ...(firestoreCfg.socialLinks || {})
        } as any,
        formConfig: {
          ...(localCfg.formConfig || {}),
          ...(firestoreCfg.formConfig || {})
        } as any
      })
    : null;

  let winningCfg: PSBConfig | null = null;
  for (const candidate of [serverCfg, normalizedCloudCfg, normalizedFirestoreCfg]) {
    if (candidate) {
      winningCfg = pickNewerConfig(winningCfg, candidate);
    }
  }

  if (!winningCfg) {
    winningCfg = localCfg;
  } else if (!serverCfg && (normalizedCloudCfg || normalizedFirestoreCfg)) {
    winningCfg = pickNewerConfig(localCfg, winningCfg);
  }

  const finalCfg = normalizeConfig(winningCfg || localCfg);
  setLocalConfig(finalCfg);

  return {
    config: finalCfg,
    persistenceMeta: apiRes.data?.persistenceMeta
  };
}

export async function fetchPSBConfig(): Promise<PSBConfig> {
  const { config } = await fetchPSBConfigBundle();
  return config;
}

export interface SavePSBConfigResult {
  config: PSBConfig;
  serverSaved: boolean;
  cloudSaved: boolean;
  firestoreSaved: boolean;
  cloudConfigured: boolean;
  cloudError?: string;
  requiresGoogleAdminAuth?: boolean;
}

export async function updatePSBConfigWithStatus(
  newConfig: PSBConfig,
  password = DEFAULT_ADMIN_PIN
): Promise<SavePSBConfigResult> {
  const nowIso = new Date().toISOString();
  const normalized = normalizeConfig({
    ...newConfig,
    updatedAt: nowIso,
    driveConfig: {
      ...newConfig.driveConfig,
      connectedAdminEmail:
        newConfig.driveConfig?.connectedAdminEmail?.trim() || SUPABASE_ADMIN_ACCOUNT,
      lastSyncedAt: nowIso
    }
  });
  setLocalConfig(normalized);

  const apiRes = await safeApiFetch<{
    config?: PSBConfig;
    liveRevision?: number;
    ephemeralOnly?: boolean;
    supabaseConfigured?: boolean;
    supabaseSaved?: boolean;
    supabaseError?: string;
    persistenceMeta?: PersistenceMetaSummary;
  }>('/api/admin/config', {
    method: 'PUT',
    headers: getStaffHeaders(password),
    body: JSON.stringify({ config: normalized })
  });

  updateKnownLiveRevision(
    apiRes.data?.liveRevision ?? apiRes.data?.persistenceMeta?.liveRevision
  );

  const apiOk = Boolean(apiRes.isJson && apiRes.ok && apiRes.data?.config);
  const serverSaved = apiOk && !apiRes.data?.ephemeralOnly;
  let finalConfig = normalized;
  if (apiOk && apiRes.data?.config) {
    finalConfig = normalizeConfig({
      ...apiRes.data.config,
      updatedAt: apiRes.data.config.updatedAt || nowIso
    });
    setLocalConfig(finalConfig);
  }

  // Primary Cloud Sync (Firebase Firestore + optional Supabase)
  const [firestoreRes, cloudRes] = await Promise.all([
    saveFirestorePortalConfig(finalConfig),
    isCloudSupabaseConfigured()
      ? autoBackupConfigToSupabase(finalConfig)
      : Promise.resolve({ ok: false } as CloudSyncResult)
  ]);

  notifyLocalRealtimeMutation('config');

  const firestoreSaved = Boolean(firestoreRes.ok);
  const supabaseSaved = Boolean(cloudRes.ok || apiRes.data?.supabaseSaved);
  const cloudConfigured = true;
  const cloudSaved = firestoreSaved || supabaseSaved;
  const requiresGoogleAdminAuth = !firestoreSaved && !serverSaved && !supabaseSaved;

  return {
    config: finalConfig,
    serverSaved,
    cloudSaved,
    firestoreSaved,
    cloudConfigured,
    requiresGoogleAdminAuth,
    cloudError: cloudSaved
      ? undefined
      : firestoreRes.error || apiRes.data?.supabaseError || cloudRes.error
  };
}

export async function updatePSBConfig(
  newConfig: PSBConfig,
  password = DEFAULT_ADMIN_PIN
): Promise<PSBConfig> {
  const result = await updatePSBConfigWithStatus(newConfig, password);
  return result.config;
}

export async function syncApplicantsWithCloud(): Promise<SantriApplicant[]> {
  const localList = getLocalApplicants();
  const deletedMap = getDeletedApplicantsMap();
  const bucketName = getLocalConfig().driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET;

  try {
    const [cloudSnap, fsApplicants] = await Promise.all([
      isCloudSupabaseConfigured()
        ? fetchCloudApplicantsSnapshot(bucketName).catch(() => null)
        : Promise.resolve(null),
      fetchFirestoreApplicants().catch(() => null)
    ]);

    const mergedDeletes = {
      ...deletedMap,
      ...(cloudSnap?.deletedApplicantIds || {})
    };
    setDeletedApplicantsMap(mergedDeletes);

    let merged = localList;
    if (cloudSnap && Array.isArray(cloudSnap.applicants)) {
      merged = mergeApplicantsNewestWins(merged, cloudSnap.applicants, mergedDeletes);
    }
    if (Array.isArray(fsApplicants) && fsApplicants.length > 0) {
      merged = mergeApplicantsNewestWins(merged, fsApplicants, mergedDeletes);
    }
    setLocalApplicants(merged);
    return merged;
  } catch {
    return localList;
  }
}

export async function fetchAllApplicants(
  password = DEFAULT_ADMIN_PIN
): Promise<SantriApplicant[]> {
  const bucketName = getLocalConfig().driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET;
  const [apiRes, cloudSnap, fsApplicants] = await Promise.all([
    safeApiFetch<{ applicants?: SantriApplicant[] }>('/api/admin/applicants', {
      headers: getStaffHeaders(password)
    }),
    isCloudSupabaseConfigured()
      ? fetchCloudApplicantsSnapshot(bucketName).catch(() => null)
      : Promise.resolve(null),
    fetchFirestoreApplicants().catch(() => null)
  ]);

  const deletedMap = {
    ...getDeletedApplicantsMap(),
    ...(cloudSnap?.deletedApplicantIds || {})
  };
  setDeletedApplicantsMap(deletedMap);

  const serverList =
    apiRes.isJson && apiRes.ok && Array.isArray(apiRes.data?.applicants)
      ? apiRes.data.applicants
      : null;
  const cloudList = cloudSnap && Array.isArray(cloudSnap.applicants) ? cloudSnap.applicants : null;

  let merged: SantriApplicant[] = getLocalApplicants();
  if (serverList) {
    merged = mergeApplicantsNewestWins(serverList, merged, deletedMap);
  }
  if (cloudList) {
    merged = mergeApplicantsNewestWins(merged, cloudList, deletedMap);
  }
  if (Array.isArray(fsApplicants)) {
    merged = mergeApplicantsNewestWins(merged, fsApplicants, deletedMap);
  }

  setLocalApplicants(merged);
  return merged;
}

export async function lookupSantriApplicant(query: string): Promise<SantriApplicant> {
  const q = query.trim();
  const bucketName = getLocalConfig().driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET;

  const [apiRes, cloudSnap] = await Promise.all([
    safeApiFetch<{ applicant?: SantriApplicant; error?: string }>(
      `/api/applicants/lookup?q=${encodeURIComponent(q)}`
    ),
    isCloudSupabaseConfigured()
      ? fetchCloudApplicantsSnapshot(bucketName).catch(() => null)
      : Promise.resolve(null)
  ]);

  const mergedDeletes = {
    ...getDeletedApplicantsMap(),
    ...(cloudSnap?.deletedApplicantIds || {})
  };
  let mergedList = getLocalApplicants();
  if (cloudSnap && Array.isArray(cloudSnap.applicants)) {
    mergedList = mergeApplicantsNewestWins(mergedList, cloudSnap.applicants, mergedDeletes);
  }
  setLocalApplicants(mergedList);

  const cloudMatch = findApplicantInList(mergedList, q);
  if (apiRes.isJson && apiRes.ok && apiRes.data?.applicant) {
    const srv = apiRes.data.applicant;
    if (
      cloudMatch &&
      cloudMatch.id === srv.id &&
      toTimestampMs(cloudMatch.updatedAt) > toTimestampMs(srv.updatedAt)
    ) {
      return cloudMatch;
    }
    return srv;
  }

  if (cloudMatch) {
    return cloudMatch;
  }

  if (apiRes.isJson && apiRes.status === 404 && apiRes.data?.error) {
    throw new Error(apiRes.data.error);
  }

  throw new Error(
    'Data calon santri tidak ditemukan. Pastikan Nomor Pendaftaran (contoh: PSB-TI-2027-0001) atau NIK sudah benar.'
  );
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
  let maxSeq = 0;
  for (const a of list) {
    const m = String(a?.examQueueNumber || '').match(/(\d+)$/);
    if (m) {
      const val = Number(m[1]);
      if (Number.isFinite(val) && val > maxSeq) maxSeq = val;
    }
  }
  const countWithQueue = list.filter(
    (a) =>
      Boolean(a.examQueueNumber) ||
      Boolean(a.paymentProofUrl) ||
      (a.documents || []).some((d) => d.docType === 'bukti_transfer_adm')
  ).length;
  const nextSeq = String(Math.max(maxSeq, countWithQueue) + 1).padStart(3, '0');
  return `TES-2027-${nextSeq}`;
}

export async function registerSantriApplicant(
  payload: Partial<SantriApplicant>,
  adminPassword?: string
): Promise<SantriApplicant> {
  const latestCfgBundle = await fetchPSBConfigBundle();
  const latestCfg = latestCfgBundle.config;

  if (!adminPassword) {
    const schedule = getRegistrationCountdownState(latestCfg, new Date());
    if (!schedule.canPublicInput) {
      throw new Error(
        schedule.phase === 'upcoming'
          ? `Pendaftaran belum dibuka. Pendaftaran dimulai pada ${schedule.openDateFormattedWita}.`
          : 'Pendaftaran Berakhir. Input data publik telah ditutup.'
      );
    }
  }

  // Pull newest cloud applicants before allocating reg number & exam queue number
  const currentBefore = await syncApplicantsWithCloud();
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

  const headers = adminPassword || adminSession.token ? getStaffHeaders(adminPassword) : { 'Content-Type': 'application/json' };

  const apiRes = await safeApiFetch<{ applicant?: SantriApplicant; error?: string }>(
    '/api/applicants',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(enrichedPayload)
    }
  );

  if (apiRes.isJson && !apiRes.ok && (apiRes.status === 403 || apiRes.status === 409) && apiRes.data?.error) {
    throw new Error(apiRes.data.error);
  }

  let createdApplicant: SantriApplicant;

  if (apiRes.isJson && apiRes.ok && apiRes.data?.applicant) {
    createdApplicant = apiRes.data.applicant;
  } else {
    const { regNum: registrationNumber, padded } = computeNextRegistrationNumber(currentBefore);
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
      level: enrichedPayload.level || latestCfg.formConfig?.availableLevels?.[0] || 'MTs',
      targetClass: enrichedPayload.targetClass || '',
      birthPlace: enrichedPayload.birthPlace || '',
      birthDate: enrichedPayload.birthDate || '',
      parentName: enrichedPayload.parentName || enrichedPayload.fatherName || '',
      whatsapp: enrichedPayload.whatsapp || '',
      email: enrichedPayload.email || '',
      address: enrichedPayload.address || '',
      city: enrichedPayload.city || '',
      province: enrichedPayload.province || '',
      previousSchool: enrichedPayload.previousSchool || '',
      previousSchoolNpsn: enrichedPayload.previousSchoolNpsn || '',
      previousSchoolAddress: enrichedPayload.previousSchoolAddress || '',
      fatherName: enrichedPayload.fatherName || '',
      fatherBirthPlace: enrichedPayload.fatherBirthPlace || '',
      fatherBirthDate: enrichedPayload.fatherBirthDate || '',
      fatherProfession: enrichedPayload.fatherProfession || '',
      fatherEducation: enrichedPayload.fatherEducation || '',
      fatherIncome: enrichedPayload.fatherIncome || '',
      motherName: enrichedPayload.motherName || '',
      motherBirthPlace: enrichedPayload.motherBirthPlace || '',
      motherBirthDate: enrichedPayload.motherBirthDate || '',
      motherProfession: enrichedPayload.motherProfession || '',
      motherEducation: enrichedPayload.motherEducation || '',
      motherIncome: enrichedPayload.motherIncome || '',
      organization: enrichedPayload.organization || 'Tidak Ada',
      angketTujuan: enrichedPayload.angketTujuan || '',
      angketKemauan: enrichedPayload.angketKemauan || '',
      angketPernahPondok: enrichedPayload.angketPernahPondok || '',
      angketPernahUjian: enrichedPayload.angketPernahUjian || '',
      angketSaudara: enrichedPayload.angketSaudara || '',
      angketPenanggungJawab: enrichedPayload.angketPenanggungJawab || '',
      angketPenyakitDahulu: enrichedPayload.angketPenyakitDahulu || '',
      angketPenyakitMenular: enrichedPayload.angketPenyakitMenular || '',
      angketBelumDiterima: enrichedPayload.angketBelumDiterima || '',
      healthPenyakitTertentu: enrichedPayload.healthPenyakitTertentu || 'Tidak',
      healthRawatInap: enrichedPayload.healthRawatInap || 'Tidak',
      healthRawatInapKapan: enrichedPayload.healthRawatInapKapan || '',
      healthDiagnosa: enrichedPayload.healthDiagnosa || '',
      healthOperasi: enrichedPayload.healthOperasi || 'Tidak',
      healthAlergi: enrichedPayload.healthAlergi || 'Tidak',
      healthKulit: enrichedPayload.healthKulit || 'Tidak',
      healthEpilepsi: enrichedPayload.healthEpilepsi || 'Tidak',
      healthPengobatan: enrichedPayload.healthPengobatan || 'Tidak',
      healthObatRutin: enrichedPayload.healthObatRutin || 'Tidak',
      healthRiwayatMenular: enrichedPayload.healthRiwayatMenular || 'Tidak',
      healthPenyakitBawaan: enrichedPayload.healthPenyakitBawaan || 'Tidak',
      healthGigi: enrichedPayload.healthGigi || 'Tidak',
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
      agreementAccepted: Boolean(enrichedPayload.agreementAccepted),
      agreementAcceptedAt: enrichedPayload.agreementAccepted
        ? enrichedPayload.agreementAcceptedAt || now
        : undefined,
      agreementStatementSnapshot: enrichedPayload.agreementStatementSnapshot || '',
      driveDossierFileId: enrichedPayload.driveDossierFileId || '',
      driveDossierLink: enrichedPayload.driveDossierLink || '',
      waSentStatus: 'Belum Dikirim',
      createdAt: now,
      updatedAt: now
    };
  }

  // Automatically sync all applicant documents & dossier to Supabase
  const bucketName = latestCfg.driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET;
  try {
    const { updatedApplicant } = await syncApplicantAndDocumentsToSupabase(
      createdApplicant,
      bucketName,
      false
    );
    createdApplicant = updatedApplicant;
  } catch {
    // ignore background sync warning
  }

  const latestAfter = await syncApplicantsWithCloud();
  const nextList = [
    createdApplicant,
    ...latestAfter.filter((a) => a.id !== createdApplicant.id)
  ];
  setLocalApplicants(nextList);

  if (isCloudSupabaseConfigured()) {
    await pushCloudApplicantsSnapshot(nextList, getDeletedApplicantsMap(), bucketName);
  }
  await upsertFirestoreApplicant(createdApplicant).catch(() => null);
  notifyLocalRealtimeMutation('applicants', {
    applicantId: createdApplicant.id,
    registrationNumber: createdApplicant.registrationNumber
  });

  return createdApplicant;
}

export async function updateSantriApplicant(
  id: string,
  updates: Partial<SantriApplicant>,
  password?: string
): Promise<SantriApplicant> {
  const latestCfgBundle = await fetchPSBConfigBundle();
  const latestCfg = latestCfgBundle.config;

  if (!password) {
    const schedule = getRegistrationCountdownState(latestCfg, new Date());
    if (!schedule.canPublicInput) {
      throw new Error(
        schedule.phase === 'upcoming'
          ? `Pendaftaran belum dibuka. Input data publik dimulai pada ${schedule.openDateFormattedWita}.`
          : 'Pendaftaran Berakhir. Perubahan atau input data publik telah ditutup.'
      );
    }
  }

  const current = await syncApplicantsWithCloud();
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

  const headers = password || adminSession.token ? getStaffHeaders(password) : { 'Content-Type': 'application/json' };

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
  const bucketName = latestCfg.driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET;
  try {
    const { updatedApplicant: synced } = await syncApplicantAndDocumentsToSupabase(
      updatedApplicant,
      bucketName,
      true
    );
    updatedApplicant = synced;
  } catch {
    // ignore background sync warning
  }

  const nextList =
    idx !== -1
      ? current.map((a) => (a.id === updatedApplicant.id ? updatedApplicant : a))
      : [updatedApplicant, ...current];
  setLocalApplicants(nextList);

  if (isCloudSupabaseConfigured()) {
    await pushCloudApplicantsSnapshot(nextList, getDeletedApplicantsMap(), bucketName);
  }
  await upsertFirestoreApplicant(updatedApplicant).catch(() => null);
  notifyLocalRealtimeMutation('applicants', {
    applicantId: updatedApplicant.id,
    registrationNumber: updatedApplicant.registrationNumber
  });

  return updatedApplicant;
}

export async function removeSantriApplicant(
  id: string,
  password = DEFAULT_ADMIN_PIN
): Promise<void> {
  const apiRes = await safeApiFetch<{ liveRevision?: number }>(`/api/admin/applicants/${id}`, {
    method: 'DELETE',
    headers: getStaffHeaders(password)
  });
  updateKnownLiveRevision(apiRes.data?.liveRevision);

  const deletedMap = {
    ...getDeletedApplicantsMap(),
    [id]: new Date().toISOString()
  };
  setDeletedApplicantsMap(deletedMap);

  const current = await syncApplicantsWithCloud();
  const nextList = current.filter((a) => a.id !== id);
  setLocalApplicants(nextList);

  if (isCloudSupabaseConfigured()) {
    const bucketName = getLocalConfig().driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET;
    await pushCloudApplicantsSnapshot(nextList, deletedMap, bucketName);
  }
  await deleteFirestoreApplicant(id).catch(() => null);
  notifyLocalRealtimeMutation('applicants', { applicantId: id, deleted: true });
}

// ============================================================================
// ANTREAN PESAN MASSAL & INTEGRASI WHATSAPP API RESMI
// ============================================================================
const DEFAULT_WA_AUTO_EVENTS: WhatsAppAutoEventsConfig = {
  onRegister: true,
  onDocRevision: true,
  onAdm300Verified: true,
  onGraduated: true,
  onReRegVerified: true
};

const DEFAULT_WA_PUBLIC_CONFIG: WhatsAppApiPublicConfig = {
  providerMode: 'manual_wa_me',
  apiUrl: '',
  phoneNumberId: '',
  senderName: 'Panitia PSB Trubus Iman',
  hasApiToken: false,
  autoEvents: DEFAULT_WA_AUTO_EVENTS
};

export async function fetchWhatsAppConfig(
  adminPassword = DEFAULT_ADMIN_PIN
): Promise<WhatsAppApiPublicConfig> {
  const apiRes = await safeApiFetch<{ config?: WhatsAppApiPublicConfig }>(
    '/api/admin/whatsapp/config',
    { headers: getStaffHeaders(adminPassword) }
  );
  if (apiRes.isJson && apiRes.ok && apiRes.data?.config) {
    const merged = {
      ...DEFAULT_WA_PUBLIC_CONFIG,
      ...apiRes.data.config,
      autoEvents: {
        ...DEFAULT_WA_AUTO_EVENTS,
        ...(apiRes.data.config.autoEvents || {})
      }
    };
    try {
      localStorage.setItem(WA_CONFIG_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // ignore
    }
    return merged;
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
    autoEvents?: WhatsAppAutoEventsConfig;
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
      try {
        localStorage.setItem(WA_CONFIG_STORAGE_KEY, JSON.stringify(apiRes.data.config));
      } catch {
        // ignore
      }
      notifyLocalRealtimeMutation('wa');
      return apiRes.data.config;
    }
  }

  // Fallback for static Vercel deployments without Express /api backend
  const localCfg: WhatsAppApiPublicConfig = {
    providerMode: payload.providerMode || 'manual_wa_me',
    apiUrl: String(payload.apiUrl || '').trim(),
    phoneNumberId: String(payload.phoneNumberId || '').trim(),
    senderName: String(payload.senderName || 'Panitia PSB Trubus Iman').trim(),
    hasApiToken: Boolean(payload.apiToken?.trim()),
    autoEvents: payload.autoEvents || DEFAULT_WA_AUTO_EVENTS
  };
  try {
    localStorage.setItem(WA_CONFIG_STORAGE_KEY, JSON.stringify(localCfg));
  } catch {
    // ignore
  }
  return localCfg;
}

function getLocalWaQueue(): WhatsAppQueueItem[] {
  try {
    const raw = localStorage.getItem(WA_QUEUE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function setLocalWaQueue(list: WhatsAppQueueItem[]) {
  try {
    localStorage.setItem(WA_QUEUE_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function formatWaPhoneLocal(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  return `62${digits}`;
}

function renderLocalWaTemplate(
  applicant: SantriApplicant,
  config: PSBConfig,
  templateName: string,
  customBody?: string
): string {
  const instName = config?.institutionName || 'Pondok Pesantren Trubus Iman';
  const acadYear = config?.academicYear || '2027–2028';
  const bsiVa = applicant.bsiVaNumber || '900120270001';
  const scoreText = applicant.examScore !== undefined ? `${applicant.examScore} / 100` : 'Terverifikasi';

  if (templateName === 'Pengingat Adm. PSB 300') {
    return [
      `*PENGINGAT ADMINISTRASI PSB ${acadYear}*`,
      `*${instName.toUpperCase()}*`,
      '',
      `Assalamu'alaikum Wr. Wb. Bapak/Ibu *${applicant.parentName || 'Wali Santri'}*,`,
      `Ananda *${applicant.fullName}* (No. Reg: *${applicant.registrationNumber}*) saat ini tercatat belum menyelesaikan unggah bukti transfer Adm. PSB sebesar *Rp 300.000*.`,
      `Mohon transfer ke *BSI 7177124359 a.n. Pondok Pesantren Trubus Iman* lalu unggah bukti melalui menu *Cek Status PSB* agar otomatis memperoleh Nomor Urut Tes Masuk.`,
      `Terima kasih. Wassalamu'alaikum Wr. Wb.`
    ].join('\n');
  }

  if (templateName === 'Jadwal Ujian Seleksi') {
    return [
      `*INFORMASI KARTU & JADWAL UJIAN SELEKSI PSB ${acadYear}*`,
      `*${instName.toUpperCase()}*`,
      '',
      `Assalamu'alaikum Wr. Wb. Bapak/Ibu *${applicant.parentName || 'Wali Santri'}*,`,
      `Berikut data kepesertaan ujian ananda *${applicant.fullName}*:`,
      `• No. Pendaftaran : *${applicant.registrationNumber}*`,
      `• No. Urut Tes : *${applicant.examQueueNumber || 'Menunggu Verifikasi Adm. 300'}*`,
      `• Jenjang : ${applicant.level} (${applicant.gender})`,
      `• Jadwal : Sabtu, 27 Maret 2027 (Sosialisasi Wali & Wawancara Santri)`,
      `Mohon membawa Kartu Tes Masuk & berkas asli saat hadir di pesantren.`
    ].join('\n');
  }

  if (templateName === 'Pesan Khusus' && customBody) {
    return customBody
      .replace(/\{\{nama\}\}/gi, applicant.fullName || '')
      .replace(/\{\{wali\}\}/gi, applicant.parentName || 'Wali Santri')
      .replace(/\{\{noreg\}\}/gi, applicant.registrationNumber || '')
      .replace(/\{\{jenjang\}\}/gi, applicant.level || '')
      .replace(/\{\{bsiva\}\}/gi, bsiVa)
      .replace(/\{\{status\}\}/gi, applicant.graduationStatus || '')
      .replace(/\{\{notes\}\}/gi, applicant.examQueueNumber || '-');
  }

  return [
    `*PENGUMUMAN RESMI HASIL SELEKSI PSB*`,
    `*${instName.toUpperCase()}* _(${acadYear})_`,
    '',
    `Assalamu'alaikum Warahmatullahi Wabarakatuh,`,
    `Yth. Bapak/Ibu *${applicant.parentName || 'Wali Santri'}*,`,
    `Berikut hasil seleksi ananda:`,
    `• No. Pendaftaran : *${applicant.registrationNumber}*`,
    `• Nama Lengkap : *${applicant.fullName}*`,
    `• Jenjang : ${applicant.level} (${applicant.gender})`,
    `• Nilai Ujian : ${scoreText}`,
    `• Status Kelulusan : *${String(applicant.graduationStatus || 'Belum Ditentukan').toUpperCase()}*`,
    `• Rekening BSI-VA : *${bsiVa}*`,
    '',
    `Silakan konfirmasi daftar ulang melalui Panitia PSB (${config?.contact?.whatsapp || '081532920683'}).`,
    `Wassalamu'alaikum Warahmatullahi Wabarakatuh.`
  ].join('\n');
}

export async function fetchWhatsAppQueue(
  adminPassword = DEFAULT_ADMIN_PIN
): Promise<WhatsAppQueueItem[]> {
  const bucketName = getLocalConfig().driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET;
  const [apiRes, cloudWa, fsWa] = await Promise.all([
    safeApiFetch<{ queue?: WhatsAppQueueItem[] }>('/api/admin/whatsapp/queue', {
      headers: getStaffHeaders(adminPassword)
    }),
    isCloudSupabaseConfigured()
      ? fetchCloudWaSnapshot(bucketName).catch(() => null)
      : Promise.resolve(null),
    fetchFirestoreWaQueue().catch(() => null)
  ]);

  if (Array.isArray(fsWa) && fsWa.length > 0) {
    setLocalWaQueue(fsWa);
    return fsWa;
  }
  if (cloudWa && Array.isArray(cloudWa.waQueue) && cloudWa.waQueue.length > 0) {
    setLocalWaQueue(cloudWa.waQueue);
    return cloudWa.waQueue;
  }
  if (apiRes.isJson && apiRes.ok && Array.isArray(apiRes.data?.queue)) {
    setLocalWaQueue(apiRes.data.queue);
    return apiRes.data.queue;
  }
  return getLocalWaQueue();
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
      setLocalWaQueue(apiRes.data.queue);
      void syncFullStateToCloud();
      notifyLocalRealtimeMutation('wa');
      notifyLocalRealtimeMutation('applicants');
      return {
        addedCount: apiRes.data.addedCount || 0,
        queue: apiRes.data.queue,
        applicants: apiRes.data.applicants
      };
    }
  }

  // Fallback for static Vercel deployments
  const cfg = getLocalConfig();
  const applicants = getLocalApplicants();
  const queue = getLocalWaQueue();
  const idSet = new Set(payload.applicantIds || []);
  let addedCount = 0;
  const now = new Date().toISOString();

  const updatedApplicants = applicants.map((a) => {
    if (!idSet.has(a.id)) return a;
    const phone62 = formatWaPhoneLocal(a.whatsapp);
    const msg = renderLocalWaTemplate(a, cfg, payload.templateName, payload.customMessage);
    const item: WhatsAppQueueItem = {
      id: `waq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      applicantId: a.id,
      registrationNumber: a.registrationNumber,
      recipientName: a.fullName,
      whatsapp: phone62 || a.whatsapp,
      templateName: payload.templateName,
      message: msg,
      status: 'Antrean',
      queuedAt: now
    };
    queue.unshift(item);
    addedCount += 1;
    return {
      ...a,
      waSentStatus: 'Antrean' as const,
      waLastTemplate: payload.templateName,
      updatedAt: now
    };
  });

  setLocalApplicants(updatedApplicants);
  setLocalWaQueue(queue);
  void syncFullStateToCloud();
  return { addedCount, queue, applicants: updatedApplicants };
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
      setLocalWaQueue(apiRes.data.queue);
      void syncFullStateToCloud();
      notifyLocalRealtimeMutation('wa');
      notifyLocalRealtimeMutation('applicants');
      return {
        sentCount: apiRes.data.sentCount || 0,
        failedCount: apiRes.data.failedCount || 0,
        queue: apiRes.data.queue,
        applicants: apiRes.data.applicants
      };
    }
  }

  // Fallback for static Vercel deployments (marks queued items as sent in manual/semi-auto mode)
  const queue = getLocalWaQueue();
  const applicants = getLocalApplicants();
  const targetIds = options.queueIds ? new Set(options.queueIds) : null;
  const now = new Date().toISOString();
  let sentCount = 0;

  const updatedApplicantIds = new Map<string, string>();
  const nextQueue = queue.map((item) => {
    if (item.status !== 'Antrean') return item;
    if (targetIds && !targetIds.has(item.id)) return item;
    sentCount += 1;
    updatedApplicantIds.set(item.applicantId, item.templateName);
    return {
      ...item,
      status: 'Sudah Dikirim' as const,
      sentAt: now
    };
  });

  const nextApplicants = applicants.map((a) => {
    const tpl = updatedApplicantIds.get(a.id);
    if (!tpl) return a;
    return {
      ...a,
      waSentStatus: 'Sudah Dikirim' as const,
      waSentAt: now,
      waLastTemplate: tpl,
      updatedAt: now
    };
  });

  setLocalWaQueue(nextQueue);
  setLocalApplicants(nextApplicants);
  void syncFullStateToCloud();
  return { sentCount, failedCount: 0, queue: nextQueue, applicants: nextApplicants };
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
    if (Array.isArray(apiRes.data.queue)) setLocalWaQueue(apiRes.data.queue);
    const updatedList = getLocalApplicants().map((a) =>
      a.id === applicantId ? apiRes.data!.applicant! : a
    );
    setLocalApplicants(updatedList);
    void syncFullStateToCloud();
    notifyLocalRealtimeMutation('wa');
    notifyLocalRealtimeMutation('applicants', { applicantId });
    return {
      applicant: apiRes.data.applicant,
      queue: apiRes.data.queue || []
    };
  }
  if (apiRes.isJson && !apiRes.ok) {
    throw new Error(apiRes.data?.error || 'Gagal memperbarui status pengiriman WhatsApp.');
  }

  // Fallback for static Vercel deployments
  const nextStatus = options.status || 'Sudah Dikirim';
  const now = new Date().toISOString();
  const applicants = getLocalApplicants();
  const idx = applicants.findIndex((a) => a.id === applicantId);
  if (idx === -1) {
    throw new Error('Data calon santri tidak ditemukan.');
  }
  const updatedApplicant: SantriApplicant = {
    ...applicants[idx],
    waSentStatus: nextStatus,
    waSentAt: nextStatus === 'Sudah Dikirim' ? now : applicants[idx].waSentAt,
    waLastTemplate: options.templateName || applicants[idx].waLastTemplate || 'Manual wa.me',
    updatedAt: now
  };
  applicants[idx] = updatedApplicant;
  setLocalApplicants(applicants);

  const queueStatus: WhatsAppQueueItem['status'] =
    nextStatus === 'Belum Dikirim' ? 'Antrean' : nextStatus;

  const queue: WhatsAppQueueItem[] = getLocalWaQueue().map((item) => {
    if (options.queueItemId && item.id === options.queueItemId) {
      return {
        ...item,
        status: queueStatus,
        sentAt: nextStatus === 'Sudah Dikirim' ? now : item.sentAt
      };
    }
    if (!options.queueItemId && item.applicantId === applicantId && item.status === 'Antrean') {
      return {
        ...item,
        status: queueStatus,
        sentAt: nextStatus === 'Sudah Dikirim' ? now : item.sentAt
      };
    }
    return item;
  });
  setLocalWaQueue(queue);
  void syncFullStateToCloud();
  return { applicant: updatedApplicant, queue };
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
  if (apiRes.isJson && apiRes.ok && Array.isArray(apiRes.data?.queue)) {
    setLocalWaQueue(apiRes.data.queue);
    void syncFirestoreWaQueue(apiRes.data.queue).catch(() => null);
    return apiRes.data.queue;
  }
  const nextQueue = getLocalWaQueue().filter((q) => q.id !== id);
  setLocalWaQueue(nextQueue);
  void syncFirestoreWaQueue(nextQueue).catch(() => null);
  return nextQueue;
}

// ============================================================================
// KETAHANAN DATA & CADANGAN DATABASE PERMANEN (EXPORT / RESTORE)
// ============================================================================
export async function fetchPersistenceMeta(
  adminPassword = DEFAULT_ADMIN_PIN
): Promise<PersistenceMetaSummary | null> {
  const apiRes = await safeApiFetch<{ persistenceMeta?: PersistenceMetaSummary }>(
    '/api/admin/backup/meta',
    { headers: getStaffHeaders(adminPassword) }
  );
  if (apiRes.isJson && apiRes.ok && apiRes.data?.persistenceMeta) {
    return apiRes.data.persistenceMeta;
  }
  const bundle = getLocalWebVersionBundle();
  return {
    schemaVersion: bundle.schemaVersion,
    lastSavedAt: new Date().toISOString(),
    backupCount: 1,
    supabaseRemoteConfigured: isCloudSupabaseConfigured(),
    totalApplicants: getLocalApplicants().length,
    totalWaQueue: getLocalWaQueue().length,
    appliedMigrationsCount: 5,
    currentWebVersion: bundle.currentVersion,
    totalVersionLogs: bundle.versions.length
  };
}

export async function exportFullDatabaseBackup(
  adminPassword = DEFAULT_ADMIN_PIN
): Promise<{ fileName: string; totalApplicants: number }> {
  const apiRes = await safeApiFetch<any>('/api/admin/backup/export', {
    headers: getStaffHeaders(adminPassword)
  });

  const payload =
    apiRes.isJson && apiRes.ok && apiRes.data
      ? apiRes.data
      : {
          exportedAt: new Date().toISOString(),
          schemaVersion: 4,
          institutionName: getLocalConfig().institutionName,
          data: {
            config: getLocalConfig(),
            applicants: getLocalApplicants(),
            waQueue: getLocalWaQueue(),
            supabaseFiles: [],
            versionHistory: getLocalWebVersionBundle().versions
          }
        };

  const fileName = `PSB_TrubusIman_Backup_${new Date().toISOString().slice(0, 10)}.json`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  const count = Array.isArray(payload?.data?.applicants) ? payload.data.applicants.length : 0;
  return { fileName, totalApplicants: count };
}

export async function restoreFullDatabaseBackup(
  backupPayload: any,
  mode: 'merge' | 'replace' = 'merge',
  adminPassword = DEFAULT_ADMIN_PIN
): Promise<{
  mode: 'merge' | 'replace';
  addedApplicants: number;
  config: PSBConfig;
  applicants: SantriApplicant[];
  waQueue: WhatsAppQueueItem[];
  persistenceMeta?: PersistenceMetaSummary;
}> {
  const apiRes = await safeApiFetch<{
    success?: boolean;
    mode?: 'merge' | 'replace';
    addedApplicants?: number;
    config?: PSBConfig;
    applicants?: SantriApplicant[];
    waQueue?: WhatsAppQueueItem[];
    persistenceMeta?: PersistenceMetaSummary;
    error?: string;
  }>('/api/admin/backup/restore', {
    method: 'POST',
    headers: getStaffHeaders(adminPassword),
    body: JSON.stringify({ mode, backup: backupPayload })
  });

  if (apiRes.isJson && !apiRes.ok) {
    throw new Error(apiRes.data?.error || 'Gagal memulihkan file cadangan database.');
  }

  if (apiRes.isJson && apiRes.ok && apiRes.data?.config) {
    updateKnownLiveRevision(apiRes.data.persistenceMeta?.liveRevision);
    const normalized = normalizeConfig({
      ...apiRes.data.config,
      updatedAt: new Date().toISOString()
    });
    setLocalConfig(normalized);
    if (Array.isArray(apiRes.data.applicants)) {
      setLocalApplicants(apiRes.data.applicants);
    }
    void syncFullStateToCloud(normalized);
    notifyLocalRealtimeMutation('all');
    return {
      mode: apiRes.data.mode || mode,
      addedApplicants: apiRes.data.addedApplicants || 0,
      config: normalized,
      applicants: apiRes.data.applicants || [],
      waQueue: apiRes.data.waQueue || [],
      persistenceMeta: apiRes.data.persistenceMeta
    };
  }

  // Fallback for static Vercel deployments without Express /api backend
  const rawData = backupPayload?.data ? backupPayload.data : backupPayload;
  if (!rawData || typeof rawData !== 'object') {
    throw new Error('Format file cadangan JSON tidak dikenali.');
  }

  const nextConfig = rawData.config
    ? normalizeConfig({ ...rawData.config, updatedAt: new Date().toISOString() })
    : getLocalConfig();
  setLocalConfig(nextConfig);

  const existingApplicants = getLocalApplicants();
  const incomingApplicants: SantriApplicant[] = Array.isArray(rawData.applicants)
    ? rawData.applicants
    : [];
  let addedApplicants = 0;
  let mergedApplicants: SantriApplicant[] = existingApplicants;

  if (mode === 'replace') {
    mergedApplicants = incomingApplicants;
    addedApplicants = incomingApplicants.length;
  } else {
    const seen = new Set(existingApplicants.map((a) => a.id || a.registrationNumber));
    const extras: SantriApplicant[] = [];
    for (const item of incomingApplicants) {
      const key = item.id || item.registrationNumber;
      if (key && !seen.has(key)) {
        seen.add(key);
        extras.push(item);
        addedApplicants += 1;
      }
    }
    mergedApplicants = [...extras, ...existingApplicants];
  }
  setLocalApplicants(mergedApplicants);

  const incomingQueue: WhatsAppQueueItem[] = Array.isArray(rawData.waQueue) ? rawData.waQueue : [];
  if (mode === 'replace') {
    setLocalWaQueue(incomingQueue);
  }

  void syncFullStateToCloud(nextConfig);
  const bundle = getLocalWebVersionBundle();
  return {
    mode,
    addedApplicants,
    config: nextConfig,
    applicants: mergedApplicants,
    waQueue: getLocalWaQueue(),
    persistenceMeta: {
      schemaVersion: bundle.schemaVersion,
      lastSavedAt: new Date().toISOString(),
      backupCount: 1,
      supabaseRemoteConfigured: isCloudSupabaseConfigured(),
      totalApplicants: mergedApplicants.length,
      totalWaQueue: getLocalWaQueue().length,
      appliedMigrationsCount: 5,
      currentWebVersion: bundle.currentVersion,
      totalVersionLogs: bundle.versions.length
    }
  };
}

// ============================================================================
// VERSI WEB & LOG PEMBARUAN APLIKASI (ADMIN PANEL)
// ============================================================================
export interface WebVersionBundle {
  currentVersion: string;
  buildFingerprint: string;
  schemaVersion: number;
  versions: WebVersionEntry[];
}

const BASELINE_WEB_VERSIONS: WebVersionEntry[] = [
  {
    id: 'rel-2027-12',
    versionTag: 'v2027.9.2',
    title: 'Dukungan Serverless API Vercel + Supabase Cloud Lintas Perangkat',
    category: 'Keamanan & Data',
    summary:
      'Menambahkan fungsi serverless /api/* pada Vercel agar pembaruan Panel Admin dan pendaftaran santri langsung tersimpan ke Supabase Cloud dari perangkat mana pun.',
    changes: [
      'Menambahkan endpoint serverless Vercel (/api/*) yang terhubung langsung ke Supabase Storage & tabel psb_sync_state.',
      'Mendukung otomatis variabel lingkungan SUPABASE_URL, NEXT_PUBLIC_SUPABASE_URL, dan VITE_SUPABASE_URL beserta pembuatan bucket publik otomatis.',
      'Menambahkan sinkronisasi cloud untuk Riwayat Versi Web dan Antrean WhatsApp.'
    ],
    source: 'system_release',
    recordedAt: '2026-12-05T04:40:00.000Z',
    recordedBy: 'Sistem Aplikasi PSB'
  },
  {
    id: 'rel-2027-11',
    versionTag: 'v2027.9.1',
    title: 'Sinkronisasi Data Dinamis Lintas Perangkat & Pencatatan Real-Time Supabase',
    category: 'Keamanan & Data',
    summary:
      'Pembaruan sistem sinkronisasi cloud Supabase dan auto-refresh real-time sehingga seluruh perubahan Panel Admin serta input data pendaftaran santri selalu mutakhir di semua perangkat yang membuka aplikasi secara online.',
    changes: [
      'Menambahkan sinkronisasi snapshot konfigurasi & data pendaftar dua arah (push & pull) ke Supabase Storage + Realtime Broadcast serta tabel opsional psb_sync_state dengan cache-busting (cacheControl: 0 / no-store).',
      'Dashboard utama, Formulir Pendaftaran, Cek Status PSB, dan Panel Admin otomatis menyegarkan pembaruan terbaru dari perangkat mana pun saat online.',
      'Penomoran pendaftaran (PSB-TI-2027-XXXX) dan Nomor Urut Tes (TES-2027-XXX) kini menghitung nomor urut tertinggi lintas server & Supabase agar bebas bentrok antar perangkat.'
    ],
    source: 'system_release',
    recordedAt: '2026-12-05T04:15:00.000Z',
    recordedBy: 'Sistem Aplikasi PSB'
  },
  {
    id: 'rel-2027-10',
    versionTag: 'v2027.9.0',
    title: 'Berkas Surat Keterangan Sehat & Pernyataan Kesediaan Belajar Auto-PDF',
    category: 'Pembaruan Fitur',
    summary:
      'Penambahan syarat unggah Surat Keterangan Sehat (tidak berkebutuhan fisik) serta formulir digital ceklis pernyataan persetujuan kesediaan belajar di Pondok Pesantren Trubus Iman yang dikelola Admin dan otomatis mengunduh file PDF resmi setelah dikirim.',
    changes: [
      'Menambahkan kolom unggah "Surat Keterangan Sehat" (dari klinik, puskesmas, atau RS) pada Daftar Unggah Berkas Persyaratan.',
      'Menambahkan formulir digital ceklis pernyataan persetujuan kesediaan belajar yang teks pernyataannya dikelola dari Panel Admin.',
      'Otomatis mengunduh file PDF Surat Pernyataan Resmi Kesediaan Menyerahkan Pendidikan Santri kepada Pihak Pondok Pesantren ke perangkat pendaftar saat tombol kirim diklik.'
    ],
    source: 'system_release',
    recordedAt: '2026-12-05T03:30:00.000Z',
    recordedBy: 'Sistem Aplikasi PSB'
  },
  {
    id: 'rel-2027-09',
    versionTag: 'v2027.8.1',
    title: 'Perbaikan Otorisasi Admin "2011" & Dukungan Deploy Statis Vercel',
    category: 'Keamanan & Data',
    summary:
      'Penyesuaian kode akses Admin Panitia PSB agar mendukung PIN "2011" secara penuh baik pada server penuh maupun hosting statis (vercel.app) beserta fallback penyimpanan lokal.',
    changes: [
      'Menambahkan validasi PIN otorisasi Admin "2011" pada backend API maupun fallback frontend statis (Vercel).',
      'Menyempurnakan fallback localStorage untuk tab Versi Web, Cadangan Restore JSON, dan Antrean WhatsApp saat berjalan tanpa server Express.'
    ],
    source: 'system_release',
    recordedAt: '2026-12-05T03:00:00.000Z',
    recordedBy: 'Sistem Aplikasi PSB'
  },
  {
    id: 'rel-2027-08',
    versionTag: 'v2027.8.0',
    title: 'Fitur Versi Web & Log Pembaruan Aplikasi di Panel Admin',
    category: 'Pembaruan Sistem',
    summary:
      'Penambahan menu khusus "Versi Web" di Panel Admin untuk mencatat seluruh riwayat rilis, perubahan konfigurasi Admin otomatis, deteksi pembaruan build aplikasi, serta catatan update manual.',
    changes: [
      'Menambahkan tab "7. Versi Web" pada Panel Administrasi PSB.',
      'Pencatatan otomatis setiap kali kode/build aplikasi diperbarui atau Admin mengubah pengaturan web.',
      'Form pencatatan versi manual oleh Admin serta integrasi cadangan JSON.'
    ],
    source: 'system_release',
    recordedAt: '2026-12-05T02:28:00.000Z',
    recordedBy: 'Sistem Aplikasi PSB'
  },
  {
    id: 'rel-2027-07',
    versionTag: 'v2027.7.0',
    title: 'Petunjuk Audio-Visual Auto-Update & Ketahanan Data Tetap',
    category: 'Keamanan & Data',
    summary:
      'Sinkronisasi otomatis Petunjuk Penggunaan Audio-Visual Animatif saat aplikasi/pengaturan berubah serta penguatan penyimpanan permanen anti-kehilangan data.',
    changes: [
      'Mesin panduan dinamis mendeteksi pembaruan fitur & konfigurasi dengan penanda "Diperbarui".',
      'Penulisan atomik (.tmp + rename) dan migrasi skema aditif non-destruktif beserta Unduh/Pulihkan JSON.'
    ],
    source: 'system_release',
    recordedAt: '2026-12-05T02:10:00.000Z',
    recordedBy: 'Sistem Aplikasi PSB'
  },
  {
    id: 'rel-2027-05',
    versionTag: 'v2027.5.0',
    title: 'Pencarian, Filter, Paginasi, Ekspor Massal & Antrean WA API Resmi',
    category: 'Pembaruan Fitur',
    summary:
      'Peningkatan manajemen pendaftar di Panel Admin dengan tabel interaktif, ekspor massal Excel/PDF, dan sistem broadcast WhatsApp API resmi.',
    changes: [
      'Pencarian Cepat, Filter multi-kriteria, dan Paginasi Data Pendaftar.',
      'Ekspor Massal Microsoft Excel (.xls) dan Rekap PDF multi-halaman.',
      'Modul Antrean Pesan Massal & Integrasi WhatsApp API Resmi + penanda "✓ Sudah Dikirim".'
    ],
    source: 'system_release',
    recordedAt: '2026-12-05T01:10:00.000Z',
    recordedBy: 'Sistem Aplikasi PSB'
  },
  {
    id: 'rel-2027-04',
    versionTag: 'v2027.4.0',
    title: 'Petunjuk Penggunaan Aplikasi Audio-Visual Animatif',
    category: 'Pembaruan Fitur',
    summary:
      'Penambahan fitur panduan interaktif bersuara narasi Bahasa Indonesia dan animasi visual yang dapat diputar teratur maupun per topik pilihan.',
    changes: [
      'Modal Petunjuk Audio-Visual Animatif dengan narasi Web Speech API Bahasa Indonesia.',
      'Mode Putar Teratur dan Mode Pilihan Topik Saja dilengkapi tombol aksi langsung.'
    ],
    source: 'system_release',
    recordedAt: '2026-12-04T23:40:00.000Z',
    recordedBy: 'Sistem Aplikasi PSB'
  },
  {
    id: 'rel-2027-03',
    versionTag: 'v2027.3.0',
    title: 'Tahap 3 Upload adm. PSB 300, 2 File JPEG Otomatis & PDF Kelulusan',
    category: 'Pembaruan Fitur',
    summary:
      'Integrasi bukti transfer biaya pendaftaran BSI 7177124359, penerbitan Nomor Urut Tes otomatis, dan dokumen resmi JPEG & PDF.',
    changes: [
      'Tahap "3. Upload adm. PSB 300" dengan Nomor Urut Tes otomatis (TES-2027-XXX).',
      'Auto-download 2 File JPEG resmi & unduhan Surat Kelulusan PDF + Rekening BSI-VA.'
    ],
    source: 'system_release',
    recordedAt: '2026-12-04T21:15:00.000Z',
    recordedBy: 'Sistem Aplikasi PSB'
  },
  {
    id: 'rel-2027-02',
    versionTag: 'v2027.2.0',
    title: 'Hitung Mundur 3 Fase WITA, Galeri Dashboard & Media Sosial Resmi',
    category: 'Pembaruan Fitur',
    summary:
      'Pengaturan hitung mundur mulai/berakhir pendaftaran WITA, Galeri Pondok, serta tautan Media Sosial resmi Pesantren.',
    changes: [
      'Hitung mundur 3 fase WITA & Galeri foto dengan lightbox preview.',
      'Default Media Sosial resmi: Facebook, Instagram (@trubus.iman), YouTube, & TikTok.'
    ],
    source: 'system_release',
    recordedAt: '2026-12-04T19:00:00.000Z',
    recordedBy: 'Sistem Aplikasi PSB'
  }
];

function getLocalWebVersionBundle(): WebVersionBundle {
  const buildFp =
    typeof __PSB_BUILD_FINGERPRINT__ !== 'undefined' ? __PSB_BUILD_FINGERPRINT__ : 'local';
  try {
    const raw = localStorage.getItem(WEB_VERSIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WebVersionBundle;
      if (Array.isArray(parsed?.versions)) {
        const existingIds = new Set(parsed.versions.map((v) => v.id));
        const merged = [...parsed.versions];
        for (const base of BASELINE_WEB_VERSIONS) {
          if (!existingIds.has(base.id)) {
            merged.push(base);
          }
        }
        merged.sort(
          (a, b) => new Date(b.recordedAt || 0).getTime() - new Date(a.recordedAt || 0).getTime()
        );
        return {
          currentVersion: merged[0]?.versionTag || 'v2027.9.1',
          buildFingerprint: buildFp,
          schemaVersion: parsed.schemaVersion || 4,
          versions: merged
        };
      }
    }
  } catch {
    // ignore
  }
  return {
    currentVersion: BASELINE_WEB_VERSIONS[0]?.versionTag || 'v2027.9.1',
    buildFingerprint: buildFp,
    schemaVersion: 4,
    versions: [...BASELINE_WEB_VERSIONS]
  };
}

export async function fetchWebVersions(
  adminPassword = DEFAULT_ADMIN_PIN
): Promise<WebVersionBundle> {
  const bucketName = getLocalConfig().driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET;
  const [apiRes, cloudVers, fsVersions] = await Promise.all([
    safeApiFetch<WebVersionBundle>('/api/admin/versions', {
      headers: getStaffHeaders(adminPassword)
    }),
    isCloudSupabaseConfigured()
      ? fetchCloudVersionsSnapshot(bucketName).catch(() => null)
      : Promise.resolve(null),
    fetchFirestoreWebVersions().catch(() => null)
  ]);

  const baseFallback = getLocalWebVersionBundle();
  const byId = new Map<string, WebVersionEntry>();
  for (const list of [
    baseFallback.versions,
    apiRes.isJson && apiRes.ok && Array.isArray(apiRes.data?.versions) ? apiRes.data.versions : [],
    cloudVers && Array.isArray(cloudVers.versions) ? cloudVers.versions : [],
    Array.isArray(fsVersions) ? fsVersions : []
  ]) {
    for (const v of list) {
      if (v?.id) byId.set(v.id, v);
    }
  }
  const combined = Array.from(byId.values()).sort(
    (a, b) => new Date(b.recordedAt || 0).getTime() - new Date(a.recordedAt || 0).getTime()
  );

  const bundle: WebVersionBundle = {
    currentVersion: combined[0]?.versionTag || 'v2027.9.2',
    buildFingerprint:
      (apiRes.isJson && apiRes.ok && apiRes.data?.buildFingerprint) ||
      baseFallback.buildFingerprint,
    schemaVersion: 4,
    versions: combined
  };
  try {
    localStorage.setItem(WEB_VERSIONS_STORAGE_KEY, JSON.stringify(bundle));
  } catch {
    // ignore
  }
  return bundle;
}

export async function addWebVersionEntry(
  payload: {
    versionTag?: string;
    title: string;
    category: WebVersionCategory;
    summary: string;
    changes: string[];
  },
  adminPassword = DEFAULT_ADMIN_PIN
): Promise<{
  entry: WebVersionEntry;
  currentVersion: string;
  versions: WebVersionEntry[];
  persistenceMeta?: PersistenceMetaSummary;
}> {
  const bucketName = getLocalConfig().driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET;
  const apiRes = await safeApiFetch<{
    entry?: WebVersionEntry;
    currentVersion?: string;
    versions?: WebVersionEntry[];
    persistenceMeta?: PersistenceMetaSummary;
    error?: string;
  }>('/api/admin/versions', {
    method: 'POST',
    headers: getStaffHeaders(adminPassword),
    body: JSON.stringify(payload)
  });

  if (apiRes.isJson) {
    if (!apiRes.ok) {
      throw new Error(apiRes.data?.error || 'Gagal menyimpan catatan versi web.');
    }
    if (apiRes.data?.entry && Array.isArray(apiRes.data?.versions)) {
      updateKnownLiveRevision(apiRes.data.persistenceMeta?.liveRevision);
      if (isCloudSupabaseConfigured()) {
        await pushCloudVersionsSnapshot(apiRes.data.versions, bucketName);
      }
      await upsertFirestoreWebVersion(apiRes.data.entry).catch(() => null);
      void syncFullStateToCloud();
      notifyLocalRealtimeMutation('versions');
      return {
        entry: apiRes.data.entry,
        currentVersion: apiRes.data.currentVersion || apiRes.data.entry.versionTag,
        versions: apiRes.data.versions,
        persistenceMeta: apiRes.data.persistenceMeta
      };
    }
  }

  // Fallback for static deployments without Express /api backend
  const bundle = getLocalWebVersionBundle();
  const topTag = bundle.versions[0]?.versionTag || 'v2027.9.2';
  const match = topTag.match(/^v?(\d+)\.(\d+)\.(\d+)$/);
  const nextAutoTag = match ? `v${match[1]}.${match[2]}.${Number(match[3]) + 1}` : 'v2027.9.3';
  const cleanChanges = (payload.changes || []).map((c) => c.trim()).filter(Boolean);
  const entry: WebVersionEntry = {
    id: `ver-${Date.now()}`,
    versionTag: payload.versionTag?.trim() || nextAutoTag,
    title: payload.title.trim(),
    category: payload.category,
    summary: payload.summary.trim() || payload.title.trim(),
    changes: cleanChanges.length > 0 ? cleanChanges : [payload.title.trim()],
    source: 'manual_admin',
    buildFingerprint: bundle.buildFingerprint,
    recordedAt: new Date().toISOString(),
    recordedBy: 'Panitia PSB (Admin)'
  };
  const nextVersions = [entry, ...bundle.versions];
  const nextBundle: WebVersionBundle = {
    ...bundle,
    currentVersion: entry.versionTag,
    versions: nextVersions
  };
  try {
    localStorage.setItem(WEB_VERSIONS_STORAGE_KEY, JSON.stringify(nextBundle));
  } catch {
    // ignore
  }
  if (isCloudSupabaseConfigured()) {
    await pushCloudVersionsSnapshot(nextVersions, bucketName);
  }
  await upsertFirestoreWebVersion(entry).catch(() => null);
  void syncFullStateToCloud();
  void broadcastCloudLiveSync('versions');
  return {
    entry,
    currentVersion: entry.versionTag,
    versions: nextVersions
  };
}

export async function deleteWebVersionEntry(
  id: string,
  adminPassword = DEFAULT_ADMIN_PIN
): Promise<{ currentVersion: string; versions: WebVersionEntry[] }> {
  const bucketName = getLocalConfig().driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET;
  const apiRes = await safeApiFetch<{
    currentVersion?: string;
    versions?: WebVersionEntry[];
    error?: string;
  }>(`/api/admin/versions/${id}`, {
    method: 'DELETE',
    headers: getStaffHeaders(adminPassword)
  });
  if (apiRes.isJson && apiRes.ok && Array.isArray(apiRes.data?.versions)) {
    if (isCloudSupabaseConfigured()) {
      await pushCloudVersionsSnapshot(apiRes.data.versions, bucketName);
    }
    void syncFullStateToCloud();
    notifyLocalRealtimeMutation('versions');
    return {
      currentVersion: apiRes.data.currentVersion || 'v2027.9.2',
      versions: apiRes.data.versions
    };
  }
  if (apiRes.isJson && !apiRes.ok) {
    throw new Error(apiRes.data?.error || 'Gagal menghapus catatan versi web.');
  }

  // Fallback for static Vercel deployments
  const bundle = getLocalWebVersionBundle();
  if (bundle.versions.length <= 1) {
    throw new Error('Minimal satu catatan versi harus tetap dipertahankan.');
  }
  const nextVersions = bundle.versions.filter((v) => v.id !== id);
  const currentVersion = nextVersions[0]?.versionTag || 'v2027.9.2';
  try {
    localStorage.setItem(
      WEB_VERSIONS_STORAGE_KEY,
      JSON.stringify({ ...bundle, currentVersion, versions: nextVersions })
    );
  } catch {
    // ignore
  }
  if (isCloudSupabaseConfigured()) {
    await pushCloudVersionsSnapshot(nextVersions, bucketName);
  }
  void syncFullStateToCloud();
  void broadcastCloudLiveSync('versions');
  return { currentVersion, versions: nextVersions };
}

// ============================================================================
// DAFTAR ULANG, PEMBAGIAN RUANG & QR VERIFICATION, MULTI-ROLE STAF & AUDIT LOG
// ============================================================================
export async function submitPublicReRegistration(
  idOrRegNum: string,
  payload: {
    paidAmount?: number;
    proofUrl?: string;
    uniformSizes?: UniformSizes;
    notes?: string;
    nikVerification?: string;
    verifiedByBendahara?: boolean;
  },
  staffPassword?: string
): Promise<SantriApplicant> {
  const headers =
    staffPassword || adminSession.token
      ? getStaffHeaders(staffPassword)
      : { 'Content-Type': 'application/json' };
  const apiRes = await safeApiFetch<{ applicant?: SantriApplicant; error?: string }>(
    `/api/applicants/${encodeURIComponent(idOrRegNum)}/reregistration`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    }
  );
  if (apiRes.isJson) {
    if (!apiRes.ok) {
      throw new Error(apiRes.data?.error || 'Gagal menyimpan data daftar ulang & seragam.');
    }
    if (apiRes.data?.applicant) {
      const list = getLocalApplicants().map((a) =>
        a.id === apiRes.data!.applicant!.id ? apiRes.data!.applicant! : a
      );
      setLocalApplicants(list);
      void syncFullStateToCloud();
      notifyLocalRealtimeMutation('applicants', { applicantId: apiRes.data.applicant.id });
      return apiRes.data.applicant;
    }
  }

  const list = await syncApplicantsWithCloud();
  const idx = list.findIndex((a) => a.id === idOrRegNum || a.registrationNumber === idOrRegNum);
  if (idx === -1) throw new Error('Data pendaftar tidak ditemukan.');
  const existing = list[idx];
  const totalFee = existing.reRegistration?.totalFee || computeDefaultTotalFee(existing.level);
  const paidAmount =
    payload.paidAmount !== undefined
      ? Math.max(0, Number(payload.paidAmount) || 0)
      : existing.reRegistration?.paidAmount || 0;
  const status = paidAmount >= totalFee ? 'Lunas' : paidAmount > 0 ? 'Cicilan' : 'Belum Bayar';
  const now = new Date().toISOString();
  const updated: SantriApplicant = {
    ...existing,
    reRegistration: {
      ...(existing.reRegistration || {}),
      totalFee,
      paidAmount,
      status,
      proofUrl: payload.proofUrl ?? existing.reRegistration?.proofUrl,
      uniformSizes: payload.uniformSizes
        ? { ...(existing.reRegistration?.uniformSizes || {}), ...payload.uniformSizes }
        : existing.reRegistration?.uniformSizes,
      notes: payload.notes ?? existing.reRegistration?.notes,
      submittedAt: now
    },
    currentStage: Math.max(Number(existing.currentStage) || 1, 5) as 1 | 2 | 3 | 4 | 5 | 6,
    updatedAt: now
  };
  list[idx] = updated;
  setLocalApplicants(list);
  void syncFullStateToCloud();
  return updated;
}

export async function autoAssignInterviewRooms(
  options: {
    rooms: string[];
    sessions: string[];
    interviewDate: string;
    examiners: string[];
    maxPerSessionRoom: number;
    onlyPaidOrVerified: boolean;
    overwriteExisting: boolean;
  },
  adminPassword?: string
): Promise<{ assignedCount: number; applicants: SantriApplicant[] }> {
  const apiRes = await safeApiFetch<{
    assignedCount?: number;
    applicants?: SantriApplicant[];
    error?: string;
  }>('/api/admin/selection/auto-assign-rooms', {
    method: 'POST',
    headers: getStaffHeaders(adminPassword),
    body: JSON.stringify(options)
  });
  if (apiRes.isJson) {
    if (!apiRes.ok) {
      throw new Error(apiRes.data?.error || 'Gagal melakukan pembagian ruang otomatis.');
    }
    if (Array.isArray(apiRes.data?.applicants)) {
      setLocalApplicants(apiRes.data.applicants);
      void syncFullStateToCloud();
      notifyLocalRealtimeMutation('applicants');
      return {
        assignedCount: apiRes.data.assignedCount || 0,
        applicants: apiRes.data.applicants
      };
    }
  }
  throw new Error('Server belum merespons pembagian ruang wawancara.');
}

export async function verifyQrAndCheckIn(
  qrPayload: string,
  markAttended = false,
  adminPassword?: string
): Promise<{
  valid: boolean;
  docType?: 'TEST' | 'GRAD' | 'DIRECT';
  applicant?: SantriApplicant;
  message?: string;
  error?: string;
}> {
  const apiRes = await safeApiFetch<{
    valid?: boolean;
    docType?: 'TEST' | 'GRAD' | 'DIRECT';
    applicant?: SantriApplicant;
    message?: string;
    error?: string;
  }>('/api/admin/qr/verify', {
    method: 'POST',
    headers: getStaffHeaders(adminPassword),
    body: JSON.stringify({ qrPayload, markAttended })
  });
  if (apiRes.isJson && apiRes.data) {
    if (!apiRes.ok) {
      return { valid: false, error: apiRes.data.error || 'QR tidak valid.' };
    }
    if (apiRes.data.applicant && markAttended) {
      const updated = getLocalApplicants().map((a) =>
        a.id === apiRes.data!.applicant!.id ? apiRes.data!.applicant! : a
      );
      setLocalApplicants(updated);
      notifyLocalRealtimeMutation('applicants', { applicantId: apiRes.data.applicant.id });
    }
    return {
      valid: Boolean(apiRes.data.valid),
      docType: apiRes.data.docType,
      applicant: apiRes.data.applicant,
      message: apiRes.data.message
    };
  }
  // Fallback for static preview without backend
  const raw = String(qrPayload || '').trim();
  const key = raw.startsWith('PSBQR|') ? String(raw.split('|')[2] || '').trim() : raw;
  const docType = raw.startsWith('PSBQR|GRAD|') ? 'GRAD' : raw.startsWith('PSBQR|TEST|') ? 'TEST' : 'DIRECT';
  const list = getLocalApplicants();
  const found = list.find(
    (a) =>
      a.registrationNumber.toLowerCase() === key.toLowerCase() ||
      String(a.examQueueNumber || '').toLowerCase() === key.toLowerCase()
  );
  if (!found) return { valid: false, error: `Data dengan kode "${key}" tidak ditemukan.` };
  return {
    valid: true,
    docType,
    applicant: found,
    message: `Dokumen milik ${found.fullName} terverifikasi.`
  };
}

export async function fetchStaffAccounts(adminPassword?: string): Promise<StaffAccountPublic[]> {
  const apiRes = await safeApiFetch<{ staff?: StaffAccountPublic[]; error?: string }>(
    '/api/admin/staff',
    { headers: getStaffHeaders(adminPassword) }
  );
  if (apiRes.isJson) {
    if (!apiRes.ok) throw new Error(apiRes.data?.error || 'Gagal memuat daftar akun panitia.');
    return apiRes.data?.staff || [];
  }
  return [];
}

export async function saveStaffAccount(
  payload: { username: string; fullName: string; role: StaffRole; pin: string; isActive?: boolean },
  adminPassword?: string
): Promise<StaffAccountPublic[]> {
  const apiRes = await safeApiFetch<{ staff?: StaffAccountPublic[]; error?: string }>(
    '/api/admin/staff',
    {
      method: 'POST',
      headers: getStaffHeaders(adminPassword),
      body: JSON.stringify(payload)
    }
  );
  if (apiRes.isJson) {
    if (!apiRes.ok) throw new Error(apiRes.data?.error || 'Gagal menyimpan akun panitia.');
    notifyLocalRealtimeMutation('staff');
    return apiRes.data?.staff || [];
  }
  throw new Error('Server backend diperlukan untuk mengelola akun panitia.');
}

export async function deleteStaffAccount(
  id: string,
  adminPassword?: string
): Promise<StaffAccountPublic[]> {
  const apiRes = await safeApiFetch<{ staff?: StaffAccountPublic[]; error?: string }>(
    `/api/admin/staff/${id}`,
    {
      method: 'DELETE',
      headers: getStaffHeaders(adminPassword)
    }
  );
  if (apiRes.isJson) {
    if (!apiRes.ok) throw new Error(apiRes.data?.error || 'Gagal menghapus akun panitia.');
    notifyLocalRealtimeMutation('staff');
    return apiRes.data?.staff || [];
  }
  return [];
}

export async function fetchAuditLogs(adminPassword?: string): Promise<AuditLogEntry[]> {
  const apiRes = await safeApiFetch<{ logs?: AuditLogEntry[]; error?: string }>(
    '/api/admin/audit-logs',
    { headers: getStaffHeaders(adminPassword) }
  );
  if (apiRes.isJson && apiRes.ok) {
    return apiRes.data?.logs || [];
  }
  return [];
}




