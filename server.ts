import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { WebSocketServer, WebSocket } from 'ws';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'psb-store.json');
const BACKUP_STORE_PATH = path.resolve(DATA_DIR, 'psb-store.backup.json');
const BACKUPS_DIR = path.resolve(DATA_DIR, 'backups');
const SUPABASE_BUCKET_DIR = path.resolve(DATA_DIR, 'supabase-bucket');
const REMOTE_STORE_SNAPSHOT_NAME = '_system/psb-full-store-snapshot.json';
const STORE_SCHEMA_VERSION = 4;

function computeServerBuildFingerprint(): string {
  try {
    const hash = crypto.createHash('sha1');
    const targets = [
      path.resolve(__dirname, 'package.json'),
      path.resolve(__dirname, 'server.ts'),
      path.resolve(__dirname, 'src')
    ];
    const walkAndHash = (targetPath: string) => {
      if (!fs.existsSync(targetPath)) return;
      const stat = fs.statSync(targetPath);
      if (stat.isDirectory()) {
        const entries = fs.readdirSync(targetPath).sort();
        for (const entry of entries) {
          if (entry === 'node_modules' || entry === 'dist') continue;
          walkAndHash(path.join(targetPath, entry));
        }
      } else if (stat.isFile()) {
        hash.update(path.relative(__dirname, targetPath));
        hash.update(String(stat.size));
        hash.update(String(Math.floor(stat.mtimeMs)));
      }
    };
    for (const t of targets) {
      walkAndHash(t);
    }
    return hash.digest('hex').slice(0, 10);
  } catch {
    return 'dev-server';
  }
}

const SERVER_BUILD_FINGERPRINT = computeServerBuildFingerprint();

type LiveSyncScope = 'config' | 'applicants' | 'versions' | 'wa' | 'staff' | 'all';
let liveRevision = 1;
let lastLiveSyncAt = new Date().toISOString();
let lastLiveSyncScope: LiveSyncScope = 'all';
const wsClients = new Set<WebSocket>();
const sseClients = new Set<express.Response>();

function broadcastLiveSync(scope: LiveSyncScope, details?: Record<string, any>) {
  liveRevision += 1;
  lastLiveSyncAt = new Date().toISOString();
  lastLiveSyncScope = scope;
  const payload = JSON.stringify({
    type: 'psb:sync',
    scope,
    revision: liveRevision,
    updatedAt: lastLiveSyncAt,
    buildFingerprint: SERVER_BUILD_FINGERPRINT,
    ...(details || {})
  });
  for (const client of wsClients) {
    try {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    } catch {
      wsClients.delete(client);
    }
  }
  for (const res of sseClients) {
    try {
      res.write(`event: psb_sync\ndata: ${payload}\n\n`);
    } catch {
      sseClients.delete(res);
    }
  }
}

const DEFAULT_ADMIN_PASSCODES = ['2011', '2022'];

type StaffRole = 'admin_utama' | 'verifikator' | 'bendahara' | 'penguji' | 'pimpinan';
const ALL_STAFF_ROLES: StaffRole[] = [
  'admin_utama',
  'verifikator',
  'bendahara',
  'penguji',
  'pimpinan'
];

function isValidAdminPassword(rawPin: unknown): boolean {
  const pin = String(rawPin ?? '').trim();
  if (!pin) return false;
  if (process.env.ADMIN_PASSWORD && pin === String(process.env.ADMIN_PASSWORD).trim()) {
    return true;
  }
  return DEFAULT_ADMIN_PASSCODES.includes(pin);
}

function hashStaffPin(pin: string, existingSalt?: string): { salt: string; pinHash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const pinHash = crypto.scryptSync(String(pin), salt, 32).toString('hex');
  return { salt, pinHash };
}

function verifyStaffPin(pin: string, salt: string, expectedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(String(pin), salt, 32);
    const expected = Buffer.from(expectedHash, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}
const SUPABASE_ADMIN_EMAIL = process.env.SUPABASE_ADMIN_EMAIL || 'kaizura01@gmail.com';
const rawBucketEnv = (
  process.env.SUPABASE_BUCKET_NAME ||
  process.env.VITE_SUPABASE_BUCKET_NAME ||
  ''
)
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9-_]/g, '-');
const DEFAULT_SUPABASE_BUCKET =
  rawBucketEnv.length >= 4 && !/^\d+$/.test(rawBucketEnv)
    ? rawBucketEnv
    : 'psb-trubus-iman-2027-2028';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

// Optional external Supabase Client if SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY / SUPABASE_ANON_KEY are set
let serverSupabase: SupabaseClient | null = null;
const sbUrl =
  process.env.SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  '';
const sbKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  '';

if (
  sbUrl &&
  sbKey &&
  sbUrl.startsWith('http') &&
  !sbUrl.includes('your-project-id') &&
  !sbKey.includes('your-supabase')
) {
  try {
    serverSupabase = createClient(sbUrl, sbKey);
  } catch (err) {
    console.warn('Supabase server client init warning:', err);
  }
}

const DEFAULT_STORE = {
  config: {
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
      formSubtitle: "Pondok Pesantren Trubus Iman · Berfikir Modern, Berakhlak Al-Qur'an",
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
      connectedAdminEmail: SUPABASE_ADMIN_EMAIL,
      lastSyncedAt: ''
    }
  },
  supabaseFiles: [] as any[],
  applicants: [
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
      paymentProofUrl:
        'https://trubusiman.sch.id/wp-content/uploads/2023/02/Desain-tanpa-judul.png',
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
      updatedAt: '2026-12-02T11:10:00.000Z',
      waSentStatus: 'Belum Dikirim'
    }
  ],
  whatsappConfig: {
    providerMode: 'manual_wa_me',
    apiUrl: process.env.WHATSAPP_API_URL || '',
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
    senderName: 'Panitia PSB Trubus Iman',
    apiToken: '',
    autoEvents: {
      onRegister: true,
      onDocRevision: true,
      onAdm300Verified: true,
      onGraduated: true,
      onReRegVerified: true
    }
  },
  waQueue: [] as any[],
  versionHistory: [] as any[],
  staffAccounts: [] as any[],
  auditLogs: [] as any[]
};

const APP_RELEASE_HISTORY = [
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
      'Menambahkan formulir digital ceklis pernyataan persetujuan kesediaan belajar yang teks pernyataannya dapat dikelola langsung dari Panel Admin (Tab Formulir & Berkas).',
      'Otomatis mengunduh file PDF Surat Pernyataan Resmi Kesediaan Menyerahkan Pendidikan Santri kepada Pihak Pondok Pesantren Trubus Iman ke perangkat pendaftar saat tombol kirim diklik.'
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
      'Pencatatan otomatis setiap kali kode/build aplikasi diperbarui atau Admin mengubah jadwal, galeri, formulir, tautan, maupun gateway WhatsApp.',
      'Form pencatatan versi manual oleh Admin serta integrasi penuh dengan sistem ketahanan data permanen & cadangan JSON.'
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
      'Penulisan atomik (.tmp + rename) ke psb-store.json, psb-store.backup.json, dan maksimal 15 snapshot bergulir.',
      'Migrasi skema aditif non-destruktif serta menu Unduh & Pulihkan Cadangan Database (.json) di Panel Admin.'
    ],
    source: 'system_release',
    recordedAt: '2026-12-05T02:10:00.000Z',
    recordedBy: 'Sistem Aplikasi PSB'
  },
  {
    id: 'rel-2027-06',
    versionTag: 'v2027.6.0',
    title: 'Fokus Portal PSB Santri Baru & Otorisasi Admin "2022"',
    category: 'Keamanan & Data',
    summary:
      'Penyederhanaan portal agar berfokus penuh pada proses Pendaftaran Santri Baru (PSB) beserta penguncian kode otorisasi Admin Panitia PSB.',
    changes: [
      'Menghapus modul Data Induk Santri dan Modul Khusus Login Guru (Presensi, Jadwal, Rapor, Mutabaah).',
      'Memastikan kode otorisasi Panel Admin Panitia PSB tetap menggunakan PIN "2022".'
    ],
    source: 'system_release',
    recordedAt: '2026-12-05T01:45:00.000Z',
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
      'Menambahkan Pencarian Cepat, Filter multi-kriteria (Jenjang, Kategori, Tahap, Kelulusan, Adm. 300, Status WA), dan Paginasi.',
      'Ekspor Massal Microsoft Excel (.xls) dan Rekap PDF multi-halaman untuk hasil filter atau pendaftar terpilih.',
      'Modul Antrean Pesan Massal & Integrasi WhatsApp API Resmi (Meta Cloud API, Custom HTTPS Gateway, Semi-Otomatis) + penanda "✓ Sudah Dikirim" per baris santri.'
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
      'Menambahkan modal Petunjuk Audio-Visual Animatif dengan narasi Web Speech API Bahasa Indonesia.',
      'Mode Putar Teratur (Semua Topik) dan Mode Pilihan Topik Saja dilengkapi tombol aksi langsung ke fitur terkait.'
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
      'Menambahkan tahap "3. Upload adm. PSB 300" (BSI 7177124359 Rp 300.000) dengan Nomor Urut Tes otomatis (TES-2027-XXX).',
      'Auto-download 2 File JPEG setelah pendaftaran: Formulir Resmi PSB berfoto & Kartu Tes Masuk berfoto.',
      'Menambahkan Rekening BSI Virtual Account dan unduhan Surat Kelulusan Resmi berformat PDF.'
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
      'Pengaturan hitung mundur mulai/berakhir pendaftaran WITA, Galeri Pondok di atas Pengumuman, serta tautan Media Sosial resmi Pesantren.',
    changes: [
      'Hitung mundur 3 fase WITA: Sebelum mulai (Publik hanya-baca), Sedang berlangsung, dan "Pendaftaran Berakhir".',
      'Penambahan Galeri foto & deskripsi opsional di atas bagian Pengumuman lengkap dengan lightbox preview.',
      'Default Media Sosial resmi: Facebook (Pesantren Trubus Iman Paser), Instagram (@trubus.iman), YouTube (Ponpes Trubus Iman - Official), & TikTok (@ponpestrubusiman).'
    ],
    source: 'system_release',
    recordedAt: '2026-12-04T19:00:00.000Z',
    recordedBy: 'Sistem Aplikasi PSB'
  },
  {
    id: 'rel-2027-01',
    versionTag: 'v2027.1.0',
    title: 'Rilis Awal Sistem Informasi PSB Pondok Pesantren Trubus Iman 2027–2028',
    category: 'Pembaruan Sistem',
    summary:
      'Peluncuran portal PSB daring lengkap dengan formulir pendaftaran, upload kamera/berkas + Studio Pas Foto, Cek Status PSB, Edit Formulir, dan Supabase Storage.',
    changes: [
      'Formulir Pendaftaran Santri - Santriwati Baru, Edit Formulir, dan Cek Status PSB.',
      'Studio Pas Foto dengan pilihan Background Merah (SD) dan Background Biru (SMP/SMA) + auto-resize kamera.',
      'Panel Admin tersembunyi melalui klik logo pesantren dengan penyimpanan persisten & sinkronisasi Supabase Storage.'
    ],
    source: 'system_release',
    recordedAt: '2026-12-04T16:00:00.000Z',
    recordedBy: 'Sistem Aplikasi PSB'
  }
];

function computeNextPatchVersionTag(history: any[]): string {
  for (const item of history || []) {
    const tag = String(item?.versionTag || '');
    const m = tag.match(/^v?(\d+)\.(\d+)\.(\d+)$/);
    if (m) {
      const major = Number(m[1]);
      const minor = Number(m[2]);
      const patch = Number(m[3]) + 1;
      return `v${major}.${minor}.${patch}`;
    }
  }
  return 'v2027.8.1';
}

function getCurrentWebVersion(history: any[]): string {
  if (Array.isArray(history) && history.length > 0 && history[0]?.versionTag) {
    return String(history[0].versionTag);
  }
  return 'v2027.8.0';
}

function describeConfigChanges(prevCfg: any, nextCfg: any): string[] {
  const diffs: string[] = [];
  if (!prevCfg || !nextCfg) return diffs;
  if (
    prevCfg.institutionName !== nextCfg.institutionName ||
    prevCfg.institutionSubtitle !== nextCfg.institutionSubtitle ||
    prevCfg.academicYear !== nextCfg.academicYear ||
    prevCfg.heroHeading !== nextCfg.heroHeading
  ) {
    diffs.push('Identitas Pondok Pesantren / Tahun Ajaran / Judul Hero diperbarui');
  }
  if (
    prevCfg.registrationOpenDate !== nextCfg.registrationOpenDate ||
    prevCfg.registrationCloseDate !== nextCfg.registrationCloseDate ||
    prevCfg.isRegistrationOpen !== nextCfg.isRegistrationOpen
  ) {
    diffs.push('Jadwal Hitung Mundur Pendaftaran (Mulai / Berakhir WITA / Status) diperbarui');
  }
  if (JSON.stringify(prevCfg.announcements || []) !== JSON.stringify(nextCfg.announcements || [])) {
    diffs.push(`Kartu Pengumuman diperbarui (${Array.isArray(nextCfg.announcements) ? nextCfg.announcements.length : 0} kartu)`);
  }
  if (JSON.stringify(prevCfg.timeline || []) !== JSON.stringify(nextCfg.timeline || [])) {
    diffs.push(`Alur Tahapan Pendaftaran diperbarui (${Array.isArray(nextCfg.timeline) ? nextCfg.timeline.length : 0} tahap)`);
  }
  if (JSON.stringify(prevCfg.formConfig || {}) !== JSON.stringify(nextCfg.formConfig || {})) {
    diffs.push('Pengaturan Formulir, Pilihan Jenjang & Berkas Persyaratan diperbarui');
  }
  if (
    JSON.stringify(prevCfg.contact || {}) !== JSON.stringify(nextCfg.contact || {}) ||
    JSON.stringify(prevCfg.socialLinks || {}) !== JSON.stringify(nextCfg.socialLinks || {})
  ) {
    diffs.push('Profil Kontak, Peta Google Maps & Media Sosial Resmi diperbarui');
  }
  return diffs;
}

function appendVersionEntry(store: any, entry: any) {
  if (!Array.isArray(store.versionHistory)) {
    store.versionHistory = [];
  }
  store.versionHistory.unshift(entry);
  if (store.versionHistory.length > 200) {
    store.versionHistory = store.versionHistory.slice(0, 200);
  }
}

function appendAuditLog(
  store: any,
  entry: {
    actorName: string;
    actorRole: StaffRole | 'public' | 'system';
    action: string;
    target?: string;
    details?: string;
  }
) {
  if (!Array.isArray(store.auditLogs)) {
    store.auditLogs = [];
  }
  store.auditLogs.unshift({
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actorName: entry.actorName,
    actorRole: entry.actorRole,
    action: entry.action,
    target: entry.target || '',
    details: entry.details || '',
    createdAt: new Date().toISOString()
  });
  if (store.auditLogs.length > 500) {
    store.auditLogs = store.auditLogs.slice(0, 500);
  }
}

function computeDefaultTotalFee(level: string): number {
  const lvl = String(level || '').toUpperCase();
  if (lvl.includes('MA')) return 9500000;
  if (lvl.includes('MTS')) return 9000000;
  return 8500000;
}

let lastRollingBackupAt = 0;

function sanitizeStoreForRemoteSnapshot(store: any) {
  const clone = structuredClone(store);
  if (clone.whatsappConfig && typeof clone.whatsappConfig === 'object') {
    clone.whatsappConfig = {
      ...clone.whatsappConfig,
      apiToken: '' // Never expose private gateway bearer token in public storage snapshot
    };
  }
  if ('staffAccounts' in clone) {
    delete clone.staffAccounts; // Never expose salted PIN hashes to remote public storage
  }
  if (clone.config && 'gallery' in clone.config) {
    delete clone.config.gallery;
  }
  return clone;
}

function writeAtomicJsonFile(filePath: string, data: any) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  const jsonText = JSON.stringify(data, null, 2);
  fs.writeFileSync(tmpPath, jsonText, 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

function createRollingSnapshotFile(store: any, force = false): string | null {
  try {
    const now = Date.now();
    if (!force && now - lastRollingBackupAt < 30_000) {
      return null;
    }
    if (!fs.existsSync(BACKUPS_DIR)) {
      fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    }
    const stamp = new Date(now).toISOString().replace(/[:.]/g, '-');
    const snapshotPath = path.resolve(BACKUPS_DIR, `psb-store-${stamp}.json`);
    writeAtomicJsonFile(snapshotPath, store);
    lastRollingBackupAt = now;

    // Retain the newest 15 rolling snapshots
    const files = fs
      .readdirSync(BACKUPS_DIR)
      .filter((f) => f.startsWith('psb-store-') && f.endsWith('.json'))
      .sort()
      .reverse();
    for (const stale of files.slice(15)) {
      try {
        fs.unlinkSync(path.resolve(BACKUPS_DIR, stale));
      } catch {
        // ignore cleanup error
      }
    }
    return snapshotPath;
  } catch (err) {
    console.warn('Rolling snapshot warning:', err);
    return null;
  }
}

function tryReadValidStoreFile(filePath: string): any | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf-8');
    if (!raw || !raw.trim()) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.config) return null;
    return parsed;
  } catch {
    return null;
  }
}

function recoverReadableStoreFromDisk(): { store: any | null; recoveredFrom?: string } {
  const primary = tryReadValidStoreFile(STORE_PATH);
  if (primary) {
    return { store: primary };
  }

  // Primary exists but was corrupted — preserve forensic copy
  if (fs.existsSync(STORE_PATH)) {
    try {
      const corruptStamp = new Date().toISOString().replace(/[:.]/g, '-');
      fs.copyFileSync(STORE_PATH, `${STORE_PATH}.corrupted.${corruptStamp}`);
    } catch {
      // ignore
    }
  }

  const backup = tryReadValidStoreFile(BACKUP_STORE_PATH);
  if (backup) {
    console.warn('Primary psb-store.json unreadable — recovered automatically from psb-store.backup.json');
    return { store: backup, recoveredFrom: BACKUP_STORE_PATH };
  }

  if (fs.existsSync(BACKUPS_DIR)) {
    const snapshots = fs
      .readdirSync(BACKUPS_DIR)
      .filter((f) => f.startsWith('psb-store-') && f.endsWith('.json'))
      .sort()
      .reverse();
    for (const snapName of snapshots) {
      const snapPath = path.resolve(BACKUPS_DIR, snapName);
      const parsed = tryReadValidStoreFile(snapPath);
      if (parsed) {
        console.warn(`Recovered automatically from rolling snapshot: ${snapName}`);
        return { store: parsed, recoveredFrom: snapPath };
      }
    }
  }

  return { store: null };
}

/**
 * Idempotent & non-destructive additive migration.
 * Preserves all existing Admin settings, applicants (even if intentionally empty), and WA queues across code updates.
 */
function migrateStoreAdditive(parsed: any): { store: any; changed: boolean } {
  let changed = false;

  if (!parsed._meta || typeof parsed._meta !== 'object') {
    parsed._meta = {
      schemaVersion: STORE_SCHEMA_VERSION,
      appliedMigrations: [],
      createdAt: new Date().toISOString(),
      lastSavedAt: new Date().toISOString()
    };
    changed = true;
  }
  if (!Array.isArray(parsed._meta.appliedMigrations)) {
    parsed._meta.appliedMigrations = [];
    changed = true;
  }
  const applied = new Set<string>(parsed._meta.appliedMigrations);

  // Migration 1: Ensure driveConfig & default subtitle
  if (!parsed.config) {
    parsed.config = structuredClone(DEFAULT_STORE.config);
    changed = true;
  }
  if (!parsed.config.driveConfig?.connectedAdminEmail) {
    parsed.config = {
      ...DEFAULT_STORE.config,
      ...parsed.config,
      driveConfig: {
        folderId: parsed.config?.driveConfig?.folderId || DEFAULT_SUPABASE_BUCKET,
        folderName:
          parsed.config?.driveConfig?.folderName === 'PSB_Trubus_Iman_2027_2028' ||
          !parsed.config?.driveConfig?.folderName
            ? DEFAULT_SUPABASE_BUCKET
            : parsed.config.driveConfig.folderName,
        connectedAdminEmail: SUPABASE_ADMIN_EMAIL,
        lastSyncedAt: parsed.config?.driveConfig?.lastSyncedAt || ''
      }
    };
    changed = true;
  }
  if (!applied.has('m1_subtitle_2027')) {
    if (
      parsed.config.institutionSubtitle === "Li Tahfizhil Qur'an & Pendidikan Islam Modern" ||
      !parsed.config.institutionSubtitle
    ) {
      parsed.config.institutionSubtitle = "Berfikir Modern, Berakhlak Al-Qur'an";
      changed = true;
    }
    applied.add('m1_subtitle_2027');
    changed = true;
  }

  // Migration 2: Ensure 6-stage timeline includes "3. Upload adm. PSB 300" (only if missing)
  if (!applied.has('m2_timeline_adm300')) {
    const hasAdmStage =
      Array.isArray(parsed.config.timeline) &&
      parsed.config.timeline.some(
        (st: any) =>
          st.title?.toLowerCase().includes('adm. psb 300') ||
          st.title?.toLowerCase().includes('upload adm')
      );
    if (!hasAdmStage) {
      parsed.config.timeline = structuredClone(DEFAULT_STORE.config.timeline);
      changed = true;
    }
    applied.add('m2_timeline_adm300');
    changed = true;
  }

  // Migration 3: Upgrade legacy placeholder social links once, without overwriting custom admin links later
  if (!applied.has('m3_social_defaults_2027')) {
    const prevSocial = parsed.config.socialLinks || {};
    parsed.config.socialLinks = {
      ...DEFAULT_STORE.config.socialLinks,
      ...prevSocial,
      facebookUrl:
        !prevSocial.facebookUrl || prevSocial.facebookUrl === 'https://facebook.com/trubusiman'
          ? DEFAULT_STORE.config.socialLinks.facebookUrl
          : prevSocial.facebookUrl,
      facebookLabel: prevSocial.facebookLabel || DEFAULT_STORE.config.socialLinks.facebookLabel,
      instagramUrl:
        !prevSocial.instagramUrl || prevSocial.instagramUrl === 'https://instagram.com/trubusiman'
          ? DEFAULT_STORE.config.socialLinks.instagramUrl
          : prevSocial.instagramUrl,
      instagramLabel: prevSocial.instagramLabel || DEFAULT_STORE.config.socialLinks.instagramLabel,
      youtubeUrl:
        !prevSocial.youtubeUrl || prevSocial.youtubeUrl === 'https://youtube.com/@trubusiman'
          ? DEFAULT_STORE.config.socialLinks.youtubeUrl
          : prevSocial.youtubeUrl,
      youtubeLabel: prevSocial.youtubeLabel || DEFAULT_STORE.config.socialLinks.youtubeLabel,
      tiktokUrl: prevSocial.tiktokUrl || DEFAULT_STORE.config.socialLinks.tiktokUrl,
      tiktokLabel: prevSocial.tiktokLabel || DEFAULT_STORE.config.socialLinks.tiktokLabel,
      showTiktok: prevSocial.showTiktok !== undefined ? prevSocial.showTiktok : true
    };
    applied.add('m3_social_defaults_2027');
    changed = true;
  }

  // Migration 4: Ensure optional sub-objects exist additively
  if (!parsed.config.formConfig) {
    parsed.config.formConfig = structuredClone(DEFAULT_STORE.config.formConfig);
    changed = true;
  }
  if ('infoLinks' in parsed.config) {
    delete parsed.config.infoLinks;
    changed = true;
  }
  if (!Array.isArray(parsed.applicants)) {
    parsed.applicants = [];
    changed = true;
  } else if (!applied.has('m4_applicants_va_and_wa_status')) {
    parsed.applicants = parsed.applicants.map((a: any, idx: number) => ({
      ...a,
      bsiVaNumber: a.bsiVaNumber || `90012027${String(idx + 1).padStart(4, '0')}`,
      waSentStatus: a.waSentStatus || 'Belum Dikirim'
    }));
    applied.add('m4_applicants_va_and_wa_status');
    changed = true;
  }
  if (!Array.isArray(parsed.supabaseFiles)) {
    parsed.supabaseFiles = [];
    changed = true;
  }
  if (!parsed.whatsappConfig) {
    parsed.whatsappConfig = { ...DEFAULT_STORE.whatsappConfig };
    changed = true;
  }
  if (!Array.isArray(parsed.waQueue)) {
    parsed.waQueue = [];
    changed = true;
  }

  // Migration 5: Initialize & merge baseline APP_RELEASE_HISTORY additively without wiping Admin logs
  if (!Array.isArray(parsed.versionHistory)) {
    parsed.versionHistory = [];
    changed = true;
  }
  const existingRelIds = new Set(parsed.versionHistory.map((v: any) => v?.id));
  for (const rel of APP_RELEASE_HISTORY) {
    if (!existingRelIds.has(rel.id)) {
      const seedEntry =
        rel.id === 'rel-2027-12'
          ? { ...rel, buildFingerprint: SERVER_BUILD_FINGERPRINT }
          : { ...rel };
      parsed.versionHistory.push(seedEntry);
      existingRelIds.add(rel.id);
      changed = true;
    }
  }
  // Keep reverse-chronological order for newly merged baseline entries
  parsed.versionHistory.sort(
    (a: any, b: any) =>
      new Date(b.recordedAt || 0).getTime() - new Date(a.recordedAt || 0).getTime()
  );

  // Detect actual code/build changes since previous server boot & record automatically
  const prevFingerprint = parsed._meta.lastBuildFingerprint || '';
  if (!prevFingerprint) {
    parsed._meta.lastBuildFingerprint = SERVER_BUILD_FINGERPRINT;
    changed = true;
  } else if (prevFingerprint !== SERVER_BUILD_FINGERPRINT) {
    const alreadyLoggedFp = parsed.versionHistory.some(
      (v: any) => v?.buildFingerprint === SERVER_BUILD_FINGERPRINT
    );
    if (!alreadyLoggedFp) {
      const nextTag = computeNextPatchVersionTag(parsed.versionHistory);
      appendVersionEntry(parsed, {
        id: `build-${Date.now()}`,
        versionTag: nextTag,
        title: `Pembaruan Kode / Build Aplikasi (${SERVER_BUILD_FINGERPRINT})`,
        category: 'Pembaruan Sistem',
        summary:
          'Sistem mendeteksi pembaruan kode sumber aplikasi dan menyinkronkan panduan audio-visual beserta struktur data secara otomatis tanpa menghapus data tersimpan.',
        changes: [
          `Build fingerprint diperbarui dari ${prevFingerprint} ke ${SERVER_BUILD_FINGERPRINT}.`,
          'Data pendaftar, antrean WhatsApp, galeri, dan konfigurasi Admin tetap aman & utuh.'
        ],
        source: 'auto_build',
        buildFingerprint: SERVER_BUILD_FINGERPRINT,
        recordedAt: new Date().toISOString(),
        recordedBy: 'Deteksi Build Otomatis'
      });
    }
    parsed._meta.lastBuildFingerprint = SERVER_BUILD_FINGERPRINT;
    changed = true;
  }

  // Migration 6: Add Surat Keterangan Sehat & Digital Agreement Form config additively
  if (!applied.has('m6_surat_sehat_and_agreement_2027')) {
    const reqDocs = Array.isArray(parsed.config.formConfig?.requiredDocuments)
      ? [...parsed.config.formConfig.requiredDocuments]
      : structuredClone(DEFAULT_STORE.config.formConfig.requiredDocuments);
    const hasSuratSehat = reqDocs.some(
      (d: any) =>
        d?.docType === 'surat_sehat' ||
        String(d?.label || '').toLowerCase().includes('surat keterangan sehat')
    );
    if (!hasSuratSehat) {
      const defaultSuratSehat = DEFAULT_STORE.config.formConfig.requiredDocuments.find(
        (d) => d.docType === 'surat_sehat'
      );
      if (defaultSuratSehat) {
        reqDocs.push(structuredClone(defaultSuratSehat));
      }
    }
    parsed.config.formConfig = {
      ...structuredClone(DEFAULT_STORE.config.formConfig),
      ...(parsed.config.formConfig || {}),
      requiredDocuments: reqDocs,
      agreementEnabled:
        parsed.config.formConfig?.agreementEnabled !== undefined
          ? parsed.config.formConfig.agreementEnabled
          : true,
      agreementTitle:
        parsed.config.formConfig?.agreementTitle ||
        DEFAULT_STORE.config.formConfig.agreementTitle,
      agreementCheckLabel:
        parsed.config.formConfig?.agreementCheckLabel ||
        DEFAULT_STORE.config.formConfig.agreementCheckLabel,
      agreementStatementText:
        parsed.config.formConfig?.agreementStatementText ||
        DEFAULT_STORE.config.formConfig.agreementStatementText
    };
    applied.add('m6_surat_sehat_and_agreement_2027');
    changed = true;
  }

  // Migration 7: Implementasi default brosur PSB 2027-2028 & akun Supabase kaizura01@gmail.com
  if (!applied.has('m7_brochure_2027_2028_defaults')) {
    const isLegacyNov =
      parsed.config.registrationOpenDate === '2026-11-16T00:00:00+08:00' &&
      parsed.config.registrationCloseDate === '2026-12-16T23:59:59+08:00';
    if (isLegacyNov) {
      parsed.config.registrationOpenDate = DEFAULT_STORE.config.registrationOpenDate;
      parsed.config.registrationCloseDate = DEFAULT_STORE.config.registrationCloseDate;
      parsed.config.heroHeading = DEFAULT_STORE.config.heroHeading;
      parsed.config.heroSubheading = DEFAULT_STORE.config.heroSubheading;
      parsed.config.announcements = structuredClone(DEFAULT_STORE.config.announcements);
      parsed.config.timeline = structuredClone(DEFAULT_STORE.config.timeline);
      changed = true;
    }

    applied.add('m7_brochure_2027_2028_defaults');
    changed = true;
  }

  // Migration 9: Hapus seluruh data Info Tautan & Informasi Resmi
  if (!applied.has('m9_remove_info_links_2027')) {
    if (parsed.config && 'infoLinks' in parsed.config) {
      delete parsed.config.infoLinks;
    }
    applied.add('m9_remove_info_links_2027');
    changed = true;
  }

  // Migration 10: Sembunyikan teks Supabase & email admin dari sub-judul hero dashboard
  if (!applied.has('m10_hide_supabase_hero_subheading_2027')) {
    if (typeof parsed.config?.heroSubheading === 'string') {
      const cleaned = parsed.config.heroSubheading
        .replace(/\s*Seluruh data pendaftar tersimpan otomatis di Supabase\s*\([^)]*\)\.?/gi, '')
        .trim();
      parsed.config.heroSubheading = cleaned || DEFAULT_STORE.config.heroSubheading;
    }
    applied.add('m10_hide_supabase_hero_subheading_2027');
    changed = true;
  }

  // Migration 11: Hapus seluruh fitur Galeri, Kuota/Gelombang & inisialisasi Auto-Event WA, Multi-Role Staf & Audit Log
  if (!applied.has('m11_remove_gallery_and_init_enterprise_features_2027')) {
    if (parsed.config && 'gallery' in parsed.config) {
      delete parsed.config.gallery;
    }
    if (parsed.config && 'quotaConfig' in parsed.config) {
      delete parsed.config.quotaConfig;
    }
    if (!parsed.whatsappConfig?.autoEvents) {
      parsed.whatsappConfig = {
        ...DEFAULT_STORE.whatsappConfig,
        ...(parsed.whatsappConfig || {}),
        autoEvents: structuredClone(DEFAULT_STORE.whatsappConfig.autoEvents)
      };
    }
    if (!Array.isArray(parsed.staffAccounts)) {
      parsed.staffAccounts = [];
    }
    if (!Array.isArray(parsed.auditLogs)) {
      parsed.auditLogs = [];
    }
    applied.add('m8_remove_legacy_gallery_2_3_4');
    applied.add('m11_remove_gallery_and_init_enterprise_features_2027');
    changed = true;
  }

  if (parsed.config && 'gallery' in parsed.config) {
    delete parsed.config.gallery;
    changed = true;
  }
  if (parsed.config && 'quotaConfig' in parsed.config) {
    delete parsed.config.quotaConfig;
    changed = true;
  }
  if (!Array.isArray(parsed.staffAccounts)) {
    parsed.staffAccounts = [];
    changed = true;
  }
  if (!Array.isArray(parsed.auditLogs)) {
    parsed.auditLogs = [];
    changed = true;
  }

  if (parsed._meta.schemaVersion !== STORE_SCHEMA_VERSION) {
    parsed._meta.schemaVersion = STORE_SCHEMA_VERSION;
    changed = true;
  }
  parsed._meta.appliedMigrations = Array.from(applied);

  return { store: parsed, changed };
}

const CLOUD_CONFIG_SNAPSHOT_NAME = 'PSB_Trubus_Iman_Config_Snapshot.json';
const CLOUD_APPLICANTS_SNAPSHOT_NAME = 'PSB_Trubus_Iman_Applicants_Snapshot.json';
const CLOUD_STORE_SNAPSHOT_NAME = 'PSB_Trubus_Iman_Store_Snapshot.json';
const CLOUD_VERSIONS_SNAPSHOT_NAME = 'PSB_Trubus_Iman_Versions_Snapshot.json';
const CLOUD_WA_SNAPSHOT_NAME = 'PSB_Trubus_Iman_WA_Snapshot.json';

function toTimestampMs(iso?: string): number {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function computeNextRegistrationNumber(applicants: any[]): { regNum: string; padded: string } {
  let maxSeq = 0;
  for (const a of applicants || []) {
    const m = String(a?.registrationNumber || '').match(/(\d+)$/);
    if (m) {
      const val = Number(m[1]);
      if (Number.isFinite(val) && val > maxSeq) maxSeq = val;
    }
  }
  const padded = String(maxSeq + 1).padStart(4, '0');
  return { regNum: `PSB-TI-2027-${padded}`, padded };
}

function computeNextExamQueueNumber(applicants: any[]): string {
  let maxSeq = 0;
  for (const a of applicants || []) {
    const m = String(a?.examQueueNumber || '').match(/(\d+)$/);
    if (m) {
      const val = Number(m[1]);
      if (Number.isFinite(val) && val > maxSeq) maxSeq = val;
    }
  }
  const nextFromCount = (applicants || []).filter(
    (a: any) =>
      Boolean(a?.examQueueNumber) ||
      Boolean(a?.paymentProofUrl) ||
      (a?.documents || []).some((d: any) => d?.docType === 'bukti_transfer_adm')
  ).length;
  const nextSeq = Math.max(maxSeq, nextFromCount) + 1;
  return `TES-2027-${String(nextSeq).padStart(3, '0')}`;
}

async function downloadServerRemoteJson(bucketName: string, fileName: string): Promise<any | null> {
  if (!serverSupabase) return null;
  const cleanBucket = String(bucketName || DEFAULT_SUPABASE_BUCKET)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');

  const storageTask = (async (): Promise<any | null> => {
    try {
      const { data: pubData } = serverSupabase!.storage.from(cleanBucket).getPublicUrl(fileName);
      if (pubData?.publicUrl) {
        const sep = pubData.publicUrl.includes('?') ? '&' : '?';
        const resp = await fetch(`${pubData.publicUrl}${sep}t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' }
        });
        if (resp.ok) {
          const parsed = await resp.json();
          if (parsed && typeof parsed === 'object') return parsed;
        }
      }
    } catch {
      // fall through to SDK download
    }
    try {
      const { data, error } = await serverSupabase!.storage.from(cleanBucket).download(fileName);
      if (!error && data) {
        const text = await data.text();
        return JSON.parse(text);
      }
    } catch {
      // ignore storage download error
    }
    return null;
  })();

  const tableTask = (async (): Promise<{ data: any; updatedAt?: string } | null> => {
    try {
      const { data, error } = await serverSupabase!
        .from('psb_sync_state')
        .select('payload, updated_at')
        .eq('id', fileName)
        .maybeSingle();
      if (!error && data?.payload && typeof data.payload === 'object') {
        return { data: data.payload, updatedAt: data.updated_at };
      }
    } catch {
      // optional table may not exist
    }
    return null;
  })();

  const [storagePayload, tableRow] = await Promise.all([storageTask, tableTask]);
  if (storagePayload && tableRow?.data) {
    const sTs = toTimestampMs(
      storagePayload?.updatedAt ||
        storagePayload?._meta?.configUpdatedAt ||
        storagePayload?._meta?.lastSavedAt ||
        storagePayload?.driveConfig?.lastSyncedAt
    );
    const tTs = toTimestampMs(
      tableRow.data?.updatedAt ||
        tableRow.data?._meta?.configUpdatedAt ||
        tableRow.data?._meta?.lastSavedAt ||
        tableRow.data?.driveConfig?.lastSyncedAt ||
        tableRow.updatedAt
    );
    return tTs > sTs ? tableRow.data : storagePayload;
  }
  return storagePayload || tableRow?.data || null;
}

async function uploadServerRemoteJson(
  bucketName: string,
  fileName: string,
  payload: unknown
): Promise<{ ok: boolean; error?: string }> {
  if (!serverSupabase) {
    return { ok: false, error: 'Supabase belum dikonfigurasi di server.' };
  }
  let storageOk = false;
  let tableOk = false;
  let storageErr: string | undefined;
  let tableErr: string | undefined;

  try {
    const buffer = Buffer.from(JSON.stringify(payload, null, 2), 'utf-8');
    const uploadOpts = {
      contentType: 'application/json',
      cacheControl: '0',
      upsert: true
    };
    let { error } = await serverSupabase.storage.from(bucketName).upload(fileName, buffer, uploadOpts);
    if (error && /bucket.*not.*found|not found/i.test(error.message || '')) {
      try {
        await serverSupabase.storage.createBucket(bucketName, { public: true });
        const retry = await serverSupabase.storage.from(bucketName).upload(fileName, buffer, uploadOpts);
        error = retry.error;
      } catch {
        // ignore createBucket error if anon key
      }
    }
    if (!error) {
      storageOk = true;
    } else {
      storageErr = error.message;
    }
  } catch (err: any) {
    storageErr = err?.message || 'Storage upload error';
  }

  try {
    const { error } = await serverSupabase.from('psb_sync_state').upsert(
      {
        id: fileName,
        payload,
        updated_at: new Date().toISOString()
      },
      { onConflict: 'id' }
    );
    if (!error) {
      tableOk = true;
    } else {
      tableErr = error.message;
    }
  } catch (err: any) {
    tableErr = err?.message || 'Table upsert error';
  }

  if (storageOk || tableOk) {
    return { ok: true };
  }
  return { ok: false, error: storageErr || tableErr || 'Gagal menulis ke Supabase.' };
}

async function syncStoreSnapshotToRemoteSupabase(
  store: any
): Promise<{ ok: boolean; error?: string }> {
  if (!serverSupabase) {
    return { ok: false, error: 'Supabase belum dikonfigurasi di server.' };
  }
  try {
    const bucketName = (store?.config?.driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-');
    const sanitized = sanitizeStoreForRemoteSnapshot(store);
    const nowIso = new Date().toISOString();
    const configPayload = {
      ...sanitized.config,
      updatedAt:
        sanitized.config?.updatedAt ||
        sanitized._meta?.configUpdatedAt ||
        sanitized._meta?.lastSavedAt ||
        nowIso
    };
    const applicantsPayload = {
      updatedAt: sanitized._meta?.lastSavedAt || nowIso,
      applicants: Array.isArray(sanitized.applicants) ? sanitized.applicants : [],
      deletedApplicantIds: sanitized._meta?.deletedApplicantIds || {}
    };
    const versionsPayload = {
      updatedAt: sanitized._meta?.lastSavedAt || nowIso,
      currentVersion: getCurrentWebVersion(sanitized.versionHistory),
      versions: Array.isArray(sanitized.versionHistory) ? sanitized.versionHistory : []
    };
    const waPayload = {
      updatedAt: sanitized._meta?.lastSavedAt || nowIso,
      waQueue: Array.isArray(sanitized.waQueue) ? sanitized.waQueue : [],
      whatsappConfig: {
        providerMode: sanitized.whatsappConfig?.providerMode || 'manual_wa_me',
        apiUrl: sanitized.whatsappConfig?.apiUrl || '',
        phoneNumberId: sanitized.whatsappConfig?.phoneNumberId || '',
        senderName: sanitized.whatsappConfig?.senderName || 'Panitia PSB Trubus Iman',
        hasApiToken: Boolean(process.env.WHATSAPP_API_TOKEN || sanitized.whatsappConfig?.apiToken)
      }
    };
    const results = await Promise.all([
      uploadServerRemoteJson(bucketName, REMOTE_STORE_SNAPSHOT_NAME, sanitized),
      uploadServerRemoteJson(bucketName, CLOUD_STORE_SNAPSHOT_NAME, sanitized),
      uploadServerRemoteJson(bucketName, CLOUD_CONFIG_SNAPSHOT_NAME, configPayload),
      uploadServerRemoteJson(bucketName, CLOUD_APPLICANTS_SNAPSHOT_NAME, applicantsPayload),
      uploadServerRemoteJson(bucketName, CLOUD_VERSIONS_SNAPSHOT_NAME, versionsPayload),
      uploadServerRemoteJson(bucketName, CLOUD_WA_SNAPSHOT_NAME, waPayload)
    ]);
    const anyOk = results.some((r) => r.ok);
    const firstErr = results.find((r) => !r.ok)?.error;
    return anyOk ? { ok: true } : { ok: false, error: firstErr };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Gagal sinkronisasi Supabase.' };
  }
}

async function saveApplicantDossierToSupabase(
  applicant: any,
  store: any
): Promise<{ fileId: string; webViewLink: string }> {
  const bucketName = (store?.config?.driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');
  const safePersonName = String(applicant?.fullName || 'Santri').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeFileName = `Formulir_${applicant.registrationNumber}_${safePersonName}.json`;
  const nowIso = new Date().toISOString();

  const dossierPayload = {
    ...applicant,
    supabaseAdminAccount: SUPABASE_ADMIN_EMAIL,
    supabaseBucket: bucketName,
    syncedAt: nowIso
  };

  let publicUrl = `/api/supabase/storage/public/${encodeURIComponent(bucketName)}/${encodeURIComponent(safeFileName)}`;
  const serialized = JSON.stringify(dossierPayload, null, 2);

  try {
    const bucketPath = path.resolve(SUPABASE_BUCKET_DIR, bucketName);
    if (!fs.existsSync(bucketPath)) {
      fs.mkdirSync(bucketPath, { recursive: true });
    }
    fs.writeFileSync(path.resolve(bucketPath, safeFileName), serialized, 'utf-8');
  } catch {
    // ignore local bucket dir error
  }

  if (serverSupabase) {
    try {
      const up = await uploadServerRemoteJson(bucketName, safeFileName, dossierPayload);
      if (up.ok) {
        const { data } = serverSupabase.storage.from(bucketName).getPublicUrl(safeFileName);
        if (data?.publicUrl) {
          publicUrl = data.publicUrl;
        }
      }
    } catch {
      // keep fallback publicUrl
    }
  }

  const fileItem = {
    id: `${bucketName}/${safeFileName}`,
    name: safeFileName,
    bucketName,
    adminEmail: SUPABASE_ADMIN_EMAIL,
    mimeType: 'application/json',
    webViewLink: publicUrl,
    createdTime: nowIso,
    size: String(Buffer.byteLength(serialized, 'utf-8'))
  };

  store.supabaseFiles = [
    fileItem,
    ...(store.supabaseFiles || []).filter(
      (f: any) => !(f.name === safeFileName && f.bucketName === bucketName)
    )
  ];

  return {
    fileId: fileItem.id,
    webViewLink: publicUrl
  };
}

let lastRemotePullAt = 0;

async function pullRemoteSupabaseIfNewer(force = false): Promise<void> {
  if (!serverSupabase) return;
  const now = Date.now();
  if (!force && now - lastRemotePullAt < 4000) return;
  lastRemotePullAt = now;

  try {
    const store = loadStore();
    const bucketName = (store?.config?.driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-');

    const [remoteCfg, remoteAppsSnap, remoteVersSnap, remoteWaSnap] = await Promise.all([
      downloadServerRemoteJson(bucketName, CLOUD_CONFIG_SNAPSHOT_NAME),
      downloadServerRemoteJson(bucketName, CLOUD_APPLICANTS_SNAPSHOT_NAME),
      downloadServerRemoteJson(bucketName, CLOUD_VERSIONS_SNAPSHOT_NAME),
      downloadServerRemoteJson(bucketName, CLOUD_WA_SNAPSHOT_NAME)
    ]);

    let dirty = false;

    if (remoteCfg && remoteCfg.institutionName) {
      const localCfgTs = toTimestampMs(store.config?.updatedAt || store._meta?.configUpdatedAt);
      const remoteCfgTs = toTimestampMs(remoteCfg.updatedAt || remoteCfg.driveConfig?.lastSyncedAt);
      if (remoteCfgTs > localCfgTs) {
        store.config = {
          ...store.config,
          ...remoteCfg
        };
        store._meta = {
          ...(store._meta || {}),
          configUpdatedAt: remoteCfg.updatedAt || remoteCfg.driveConfig?.lastSyncedAt
        };
        dirty = true;
      }
    }

    if (remoteAppsSnap && Array.isArray(remoteAppsSnap.applicants)) {
      const mergedDeletes: Record<string, string> = {
        ...(store._meta?.deletedApplicantIds || {}),
        ...(remoteAppsSnap.deletedApplicantIds || {})
      };
      const byId = new Map<string, any>();
      for (const a of store.applicants || []) {
        if (!a?.id) continue;
        const delTs = toTimestampMs(mergedDeletes[a.id]);
        const updTs = toTimestampMs(a.updatedAt || a.createdAt);
        if (delTs > updTs) continue;
        byId.set(a.id, a);
      }
      for (const remoteApp of remoteAppsSnap.applicants) {
        if (!remoteApp?.id) continue;
        const delTs = toTimestampMs(mergedDeletes[remoteApp.id]);
        const remoteTs = toTimestampMs(remoteApp.updatedAt || remoteApp.createdAt);
        if (delTs > remoteTs) continue;
        const existing = byId.get(remoteApp.id);
        if (!existing) {
          byId.set(remoteApp.id, remoteApp);
          dirty = true;
        } else {
          const existingTs = toTimestampMs(existing.updatedAt || existing.createdAt);
          if (remoteTs > existingTs) {
            byId.set(remoteApp.id, remoteApp);
            dirty = true;
          }
        }
      }
      const nextApplicants = Array.from(byId.values()).sort(
        (a, b) => toTimestampMs(b.createdAt || b.updatedAt) - toTimestampMs(a.createdAt || a.updatedAt)
      );
      if (
        dirty ||
        nextApplicants.length !== (store.applicants || []).length ||
        Object.keys(mergedDeletes).length !==
          Object.keys(store._meta?.deletedApplicantIds || {}).length
      ) {
        store.applicants = nextApplicants;
        store._meta = {
          ...(store._meta || {}),
          deletedApplicantIds: mergedDeletes
        };
        dirty = true;
      }
    }

    if (remoteVersSnap && Array.isArray(remoteVersSnap.versions) && remoteVersSnap.versions.length > 0) {
      const existingIds = new Set((store.versionHistory || []).map((v: any) => v?.id));
      let addedVer = false;
      for (const rv of remoteVersSnap.versions) {
        if (rv?.id && !existingIds.has(rv.id)) {
          store.versionHistory.push(rv);
          existingIds.add(rv.id);
          addedVer = true;
        }
      }
      if (addedVer) {
        store.versionHistory.sort(
          (a: any, b: any) =>
            new Date(b.recordedAt || 0).getTime() - new Date(a.recordedAt || 0).getTime()
        );
        dirty = true;
      }
    }

    if (remoteWaSnap && Array.isArray(remoteWaSnap.waQueue) && remoteWaSnap.waQueue.length > 0) {
      const existingWa = new Map<string, any>();
      for (const q of store.waQueue || []) {
        if (q?.id) existingWa.set(q.id, q);
      }
      let waChanged = false;
      for (const rq of remoteWaSnap.waQueue) {
        if (!rq?.id) continue;
        const cur = existingWa.get(rq.id);
        if (!cur || toTimestampMs(rq.sentAt || rq.createdAt) > toTimestampMs(cur.sentAt || cur.createdAt)) {
          existingWa.set(rq.id, rq);
          waChanged = true;
        }
      }
      if (waChanged) {
        store.waQueue = Array.from(existingWa.values());
        dirty = true;
      }
    }

    if (dirty) {
      const { store: migrated } = migrateStoreAdditive(store);
      writeAtomicJsonFile(STORE_PATH, migrated);
      writeAtomicJsonFile(BACKUP_STORE_PATH, migrated);
      broadcastLiveSync('all', { source: 'remote_supabase_pull' });
    }
  } catch {
    // Keep serving local store cleanly if remote pull fails
  }
}

async function initPersistentStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const { store: localStore, recoveredFrom } = recoverReadableStoreFromDisk();
  if (localStore) {
    const { store: migrated, changed } = migrateStoreAdditive(localStore);
    if (Number(migrated._meta?.liveRevision) > liveRevision) {
      liveRevision = Number(migrated._meta.liveRevision);
    }
    if (recoveredFrom || changed || !fs.existsSync(BACKUP_STORE_PATH)) {
      saveStore(migrated, { forceSnapshot: true });
    }
    return;
  }

  // No local store found (e.g., clean container rebuild) — attempt auto-restore from external Supabase
  if (serverSupabase) {
    try {
      const { data, error } = await serverSupabase.storage
        .from(DEFAULT_SUPABASE_BUCKET)
        .download(REMOTE_STORE_SNAPSHOT_NAME);
      if (!error && data) {
        const text = await data.text();
        const remoteParsed = JSON.parse(text);
        if (remoteParsed && remoteParsed.config) {
          const { store: migrated } = migrateStoreAdditive(remoteParsed);
          saveStore(migrated, { forceSnapshot: true });
          console.log('Store auto-restored from external Supabase snapshot after rebuild.');
          return;
        }
      }
    } catch (err) {
      console.warn('Remote Supabase auto-restore skipped:', err);
    }
  }

  // Brand-new installation with no existing local or remote state
  const { store: initial } = migrateStoreAdditive(structuredClone(DEFAULT_STORE));
  saveStore(initial, { forceSnapshot: true });
}

function getPersistenceMeta(store: any) {
  let backupCount = 0;
  try {
    if (fs.existsSync(BACKUPS_DIR)) {
      backupCount = fs
        .readdirSync(BACKUPS_DIR)
        .filter((f) => f.startsWith('psb-store-') && f.endsWith('.json')).length;
    }
  } catch {
    // ignore
  }
  return {
    schemaVersion: store?._meta?.schemaVersion || STORE_SCHEMA_VERSION,
    lastSavedAt: store?._meta?.lastSavedAt || new Date().toISOString(),
    backupCount,
    supabaseRemoteConfigured: Boolean(serverSupabase),
    totalApplicants: Array.isArray(store?.applicants) ? store.applicants.length : 0,
    totalWaQueue: Array.isArray(store?.waQueue) ? store.waQueue.length : 0,
    appliedMigrationsCount: Array.isArray(store?._meta?.appliedMigrations)
      ? store._meta.appliedMigrations.length
      : 0,
    currentWebVersion: getCurrentWebVersion(store?.versionHistory),
    totalVersionLogs: Array.isArray(store?.versionHistory) ? store.versionHistory.length : 0,
    liveRevision: Math.max(liveRevision, Number(store?._meta?.liveRevision || 1)),
    buildFingerprint: SERVER_BUILD_FINGERPRINT
  };
}

function loadStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const { store: recovered, recoveredFrom } = recoverReadableStoreFromDisk();
    if (!recovered) {
      const { store: initial } = migrateStoreAdditive(structuredClone(DEFAULT_STORE));
      saveStore(initial, { forceSnapshot: true });
      return initial;
    }

    const { store: migrated, changed } = migrateStoreAdditive(recovered);
    if (Number(migrated._meta?.liveRevision) > liveRevision) {
      liveRevision = Number(migrated._meta.liveRevision);
    }
    if (recoveredFrom || changed) {
      saveStore(migrated, { forceSnapshot: Boolean(recoveredFrom) });
    }
    return migrated;
  } catch (err) {
    console.error('Failed to read store:', err);
    const { store: fallback } = migrateStoreAdditive(structuredClone(DEFAULT_STORE));
    return fallback;
  }
}

function saveStore(store: any, options: { forceSnapshot?: boolean } = {}) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const nextRev = Math.max(liveRevision + 1, Number(store._meta?.liveRevision || 0) + 1);
    liveRevision = nextRev;
    store._meta = {
      ...(store._meta || {}),
      schemaVersion: STORE_SCHEMA_VERSION,
      appliedMigrations: Array.isArray(store._meta?.appliedMigrations)
        ? store._meta.appliedMigrations
        : [],
      createdAt: store._meta?.createdAt || new Date().toISOString(),
      lastSavedAt: new Date().toISOString(),
      liveRevision: nextRev
    };

    writeAtomicJsonFile(STORE_PATH, store);
    writeAtomicJsonFile(BACKUP_STORE_PATH, store);
    createRollingSnapshotFile(store, Boolean(options.forceSnapshot));
    void syncStoreSnapshotToRemoteSupabase(store);
  } catch (err) {
    console.error('Failed to write store atomically:', err);
  }
}

interface AuthSessionPayload {
  role: StaffRole;
  userId: string;
  username: string;
  fullName: string;
  exp: number;
}

function signSessionToken(payload: Omit<AuthSessionPayload, 'exp'>): string {
  const fullPayload: AuthSessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 12 // 12 hours
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): AuthSessionPayload | null {
  try {
    const [encoded, sig] = String(token || '').split('.');
    if (!encoded || !sig) return null;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as AuthSessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseAuthSession(req: express.Request): AuthSessionPayload | null {
  const authHeader = String(req.headers.authorization || '');
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const verified = verifySessionToken(token);
    if (verified && ALL_STAFF_ROLES.includes(verified.role)) return verified;
  }
  const pin = req.headers['x-admin-password'] || req.body?.adminPassword;
  if (pin !== undefined && isValidAdminPassword(pin)) {
    return {
      role: 'admin_utama',
      userId: 'admin_utama',
      username: 'admin',
      fullName: 'Administrator Utama PSB',
      exp: Date.now() + 3600_000
    };
  }
  return null;
}

function verifyAdminHeader(req: express.Request, allowedRoles: StaffRole[] = ALL_STAFF_ROLES): boolean {
  const session = parseAuthSession(req);
  return Boolean(session && allowedRoles.includes(session.role));
}

function requireStaffRole(
  req: express.Request,
  res: express.Response,
  allowedRoles: StaffRole[] = ALL_STAFF_ROLES
): AuthSessionPayload | null {
  const session = parseAuthSession(req);
  if (!session) {
    res.status(403).json({ error: 'Akses ditolak: Silakan login Panitia PSB terlebih dahulu.' });
    return null;
  }
  if (!allowedRoles.includes(session.role)) {
    res.status(403).json({
      error: `Akses ditolak: Peran "${session.role}" tidak memiliki izin untuk aksi ini.`
    });
    return null;
  }
  return session;
}

function isSafeExternalGatewayUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('169.254.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function formatWaPhone62(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  return `62${digits}`;
}

function renderWaTemplateMessage(applicant: any, config: any, templateName: string, customBody?: string): string {
  const instName = config?.institutionName || 'Pondok Pesantren Trubus Iman';
  const acadYear = config?.academicYear || '2027–2028';
  const bsiVa = applicant.bsiVaNumber || '900120270001';
  const scoreText = applicant.examScore !== undefined ? `${applicant.examScore} / 100` : 'Terverifikasi';

  if (templateName === 'Pengingat Adm. PSB 300') {
    return [
      `*PENGINGAT ADMINISTRASI PSB ${acadYear}*`,
      `*${instName.toUpperCase()}*`,
      ``,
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
      ``,
      `Assalamu'alaikum Wr. Wb. Bapak/Ibu *${applicant.parentName || 'Wali Santri'}*,`,
      `Berikut data kepesertaan ujian ananda *${applicant.fullName}*:`,
      `• No. Pendaftaran : *${applicant.registrationNumber}*`,
      `• No. Urut Tes : *${applicant.examQueueNumber || 'Menunggu Verifikasi Adm. 300'}*`,
      `• Jenjang : ${applicant.level} (${applicant.gender})`,
      `• Jadwal : Sabtu, 27 Maret 2027 (Sosialisasi Wali & Wawancara Santri)`,
      `Mohon membawa Kartu Tes Masuk & berkas asli saat hadir di pesantren.`
    ].join('\n');
  }

  if (templateName === 'Konfirmasi Pendaftaran PSB') {
    return [
      `*KONFIRMASI PENDAFTARAN PSB ${acadYear}*`,
      `*${instName.toUpperCase()}*`,
      ``,
      `Assalamu'alaikum Wr. Wb. Bapak/Ibu *${applicant.parentName || 'Wali Santri'}*,`,
      `Data pendaftaran ananda *${applicant.fullName}* telah kami terima dengan rincian:`,
      `• No. Pendaftaran : *${applicant.registrationNumber}*`,
      `• Jenjang & Kategori : ${applicant.level} (${applicant.gender})`,
      `• Rekening BSI-VA : *${bsiVa}*`,
      ``,
      `Silakan melakukan transfer biaya pendaftaran Rp 300.000 ke BSI 7177124359 a.n. Pondok Pesantren Trubus Iman jika belum diunggah, lalu cek status berkas melalui tombol *Cek PSB*.`,
      `Wassalamu'alaikum Wr. Wb.`
    ].join('\n');
  }

  if (templateName === 'Perbaikan Berkas PSB') {
    return [
      `*PEMBERITAHUAN PERBAIKAN BERKAS PSB ${acadYear}*`,
      `*${instName.toUpperCase()}*`,
      ``,
      `Assalamu'alaikum Wr. Wb. Bapak/Ibu *${applicant.parentName || 'Wali Santri'}*,`,
      `Tim Verifikator PSB menandai berkas ananda *${applicant.fullName}* (${applicant.registrationNumber}) berstatus *PERLU PERBAIKAN*.`,
      `Silakan gunakan menu *Edit Formulir* pada portal PSB untuk melengkapi atau mengunggah ulang berkas persyaratan yang masih kurang.`
    ].join('\n');
  }

  if (templateName === 'Verifikasi Adm. 300 & Nomor Tes') {
    return [
      `*VERIFIKASI ADM. PSB 300 & KARTU TES MASUK*`,
      `*${instName.toUpperCase()}* _(${acadYear})_`,
      ``,
      `Assalamu'alaikum Wr. Wb. Bapak/Ibu *${applicant.parentName || 'Wali Santri'}*,`,
      `Pembayaran biaya pendaftaran Rp 300.000 atas nama *${applicant.fullName}* (${applicant.registrationNumber}) telah *TERVERIFIKASI*.`,
      `• Nomor Urut Tes : *${applicant.examQueueNumber || '-'}*`,
      applicant.interview?.room
        ? `• Ruang & Sesi Wawancara : *${applicant.interview.room}* (${applicant.interview.sessionTime || '08.00 WITA'})`
        : `• Jadwal Sosialisasi & Wawancara : Sabtu, 27 Maret 2027`,
      `Mohon unduh & bawa Kartu Tes Masuk (JPEG ber-QR) saat hadir seleksi.`
    ].join('\n');
  }

  if (templateName === 'Konfirmasi Daftar Ulang') {
    const paid = Number(applicant.reRegistration?.paidAmount || 0).toLocaleString('id-ID');
    const total = Number(
      applicant.reRegistration?.totalFee || computeDefaultTotalFee(applicant.level)
    ).toLocaleString('id-ID');
    return [
      `*KONFIRMASI DAFTAR ULANG & PENEMPATAN ASRAMA*`,
      `*${instName.toUpperCase()}* _(${acadYear})_`,
      ``,
      `Assalamu'alaikum Wr. Wb. Bapak/Ibu *${applicant.parentName || 'Wali Santri'}*,`,
      `Pembayaran daftar ulang ananda *${applicant.fullName}* (${applicant.registrationNumber}) telah diverifikasi Bendahara:`,
      `• Status Pelunasan : *${applicant.reRegistration?.status || 'Cicilan'}*`,
      `• Total Terbayar : Rp ${paid} / Rp ${total}`,
      applicant.reRegistration?.asramaRoom
        ? `• Penempatan Asrama/Kamar : *${applicant.reRegistration.asramaRoom}*`
        : `• Penempatan Kamar Asrama : Akan diinformasikan panitia kesantrian`,
      `• Awal Masuk Ajaran Baru : Ahad, 11 Juli 2027`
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

  // Default: Pengumuman Kelulusan & BSI-VA
  return [
    `*PENGUMUMAN RESMI HASIL SELEKSI PSB*`,
    `*${instName.toUpperCase()}* _(${acadYear})_`,
    ``,
    `Assalamu'alaikum Warahmatullahi Wabarakatuh,`,
    `Yth. Bapak/Ibu *${applicant.parentName || 'Wali Santri'}*,`,
    `Berikut hasil seleksi ananda:`,
    `• No. Pendaftaran : *${applicant.registrationNumber}*`,
    `• Nama Lengkap : *${applicant.fullName}*`,
    `• Jenjang : ${applicant.level} (${applicant.gender})`,
    `• Nilai Ujian : ${scoreText}`,
    `• Status Kelulusan : *${String(applicant.graduationStatus || 'Belum Ditentukan').toUpperCase()}*`,
    `• Rekening BSI-VA : *${bsiVa}*`,
    ``,
    `Silakan konfirmasi daftar ulang melalui menu *Cek PSB* (27 Maret – 10 April 2027) atau hubungi Panitia PSB (${config?.contact?.whatsapp || '081532920683'}).`,
    `Wassalamu'alaikum Warahmatullahi Wabarakatuh.`
  ].join('\n');
}

async function dispatchSingleWaItem(item: any, cfg: any): Promise<{ ok: boolean; error?: string }> {
  const token = process.env.WHATSAPP_API_TOKEN || cfg?.apiToken || '';
  const mode = cfg?.providerMode || 'manual_wa_me';
  const phone62 = formatWaPhone62(item.whatsapp);
  if (!phone62) {
    return { ok: false, error: 'Nomor WhatsApp penerima kosong/tidak valid.' };
  }
  if (mode === 'manual_wa_me' || !token) {
    return { ok: false, error: 'MANUAL_QUEUE_ONLY' };
  }

  if (mode === 'meta_cloud_api') {
    const phoneId = String(cfg.phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '').replace(
      /[^a-zA-Z0-9_-]/g,
      ''
    );
    if (!phoneId) {
      return { ok: false, error: 'Phone Number ID Meta WhatsApp Cloud API belum diatur.' };
    }
    try {
      const resp = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: phone62,
          type: 'text',
          text: { preview_url: false, body: item.message }
        })
      });
      if (resp.ok) return { ok: true };
      const errBody = await resp.text();
      return { ok: false, error: `Meta API HTTP ${resp.status}: ${errBody.slice(0, 140)}` };
    } catch (e: any) {
      return { ok: false, error: e?.message || 'Koneksi ke Meta Cloud API gagal.' };
    }
  }

  if (mode === 'custom_gateway') {
    const gwUrl = String(cfg.apiUrl || process.env.WHATSAPP_API_URL || '').trim();
    if (!gwUrl || !isSafeExternalGatewayUrl(gwUrl)) {
      return { ok: false, error: 'URL Custom Gateway tidak valid atau tidak menggunakan HTTPS publik.' };
    }
    try {
      const resp = await fetch(gwUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          target: phone62,
          phone: phone62,
          message: item.message,
          sender: cfg.senderName || 'Panitia PSB Trubus Iman'
        })
      });
      if (resp.ok) return { ok: true };
      const errBody = await resp.text();
      return { ok: false, error: `Gateway HTTP ${resp.status}: ${errBody.slice(0, 140)}` };
    } catch (e: any) {
      return { ok: false, error: e?.message || 'Koneksi ke Gateway WhatsApp gagal.' };
    }
  }

  return { ok: false, error: 'MANUAL_QUEUE_ONLY' };
}

async function triggerAutoWaEvent(
  store: any,
  applicant: any,
  eventKey: 'onRegister' | 'onDocRevision' | 'onAdm300Verified' | 'onGraduated' | 'onReRegVerified',
  templateName: string
) {
  const cfg = store.whatsappConfig || DEFAULT_STORE.whatsappConfig;
  const autoEvents = cfg.autoEvents || DEFAULT_STORE.whatsappConfig.autoEvents;
  if (!autoEvents || autoEvents[eventKey] === false) return;
  if (!applicant?.whatsapp) return;

  const now = new Date();
  const nowMs = now.getTime();
  const duplicateRecent = (store.waQueue || []).some(
    (q: any) =>
      q.applicantId === applicant.id &&
      q.templateName === templateName &&
      Math.abs(nowMs - new Date(q.queuedAt || 0).getTime()) < 60_000
  );
  if (duplicateRecent) return;

  const msg = renderWaTemplateMessage(applicant, store.config, templateName);
  const qItem: any = {
    id: `waq-auto-${nowMs}-${applicant.id}`,
    applicantId: applicant.id,
    registrationNumber: applicant.registrationNumber,
    recipientName: applicant.fullName,
    whatsapp: applicant.whatsapp,
    templateName,
    message: msg,
    status: 'Antrean',
    queuedAt: now.toISOString()
  };

  const dispatchResult = await dispatchSingleWaItem(qItem, cfg);
  if (dispatchResult.ok) {
    qItem.status = 'Sudah Dikirim';
    qItem.sentAt = now.toISOString();
    applicant.waSentStatus = 'Sudah Dikirim';
    applicant.waSentAt = qItem.sentAt;
    applicant.waLastTemplate = templateName;
    applicant.waLastError = undefined;
  } else if (dispatchResult.error !== 'MANUAL_QUEUE_ONLY') {
    qItem.status = 'Gagal';
    qItem.error = dispatchResult.error;
    applicant.waSentStatus = 'Gagal';
    applicant.waLastTemplate = templateName;
    applicant.waLastError = dispatchResult.error;
  } else {
    applicant.waSentStatus = 'Antrean';
    applicant.waLastTemplate = templateName;
  }

  store.waQueue = [qItem, ...(store.waQueue || [])];
}

function formatServerWitaDateTime(isoStr?: string): string {
  if (!isoStr) return '-';
  const date = new Date(isoStr);
  if (isNaN(date.getTime())) return '-';
  const datePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  }).format(date);
  const timePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  })
    .format(date)
    .replace(/\./g, ':');
  return `${datePart}, ${timePart} WITA`;
}

function getPublicRegistrationWindowError(config: any): string | null {
  if (!config?.isRegistrationOpen) {
    return 'Pendaftaran Berakhir. Penginputan dan perubahan data oleh publik saat ini ditutup oleh Panitia (kecuali Admin).';
  }
  const nowMs = Date.now();
  const openMs = config.registrationOpenDate
    ? new Date(config.registrationOpenDate).getTime()
    : NaN;
  const closeMs = config.registrationCloseDate
    ? new Date(config.registrationCloseDate).getTime()
    : NaN;

  if (!isNaN(openMs) && nowMs < openMs) {
    const openWita = formatServerWitaDateTime(config.registrationOpenDate);
    return `Waktu mulai pendaftaran belum tiba (dibuka mulai ${openWita}). Aplikasi saat ini hanya dapat dilihat oleh publik dan belum dapat menerima input data (kecuali Admin).`;
  }
  if (!isNaN(closeMs) && nowMs >= closeMs) {
    const closeWita = formatServerWitaDateTime(config.registrationCloseDate);
    return `Pendaftaran Berakhir pada ${closeWita}. Waktu pendaftaran telah selesai sehingga publik tidak dapat lagi menginput atau mengubah data (kecuali Admin).`;
  }
  return null;
}

async function startServer() {
  await initPersistentStore();
  await pullRemoteSupabaseIfNewer(true);
  const app = express();
  app.use(express.json({ limit: '25mb' }));
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  // 1. Get synchronized PSB configuration, server time & persistence meta
  app.get('/api/config', async (_req, res) => {
    await pullRemoteSupabaseIfNewer();
    const store = loadStore();
    const { gallery: _omitGallery, ...cleanCfg } = (store.config || {}) as any;
    res.json({
      config: cleanCfg,
      serverTime: new Date().toISOString(),
      totalApplicants: store.applicants.length,
      liveRevision: Math.max(liveRevision, Number(store?._meta?.liveRevision || 1)),
      buildFingerprint: SERVER_BUILD_FINGERPRINT,
      persistenceMeta: getPersistenceMeta(store)
    });
  });

  // 1B. Live cross-device synchronization status & Server-Sent Events stream
  app.get('/api/live/status', async (_req, res) => {
    await pullRemoteSupabaseIfNewer();
    const store = loadStore();
    const rev = Math.max(liveRevision, Number(store?._meta?.liveRevision || 1));
    res.json({
      ok: true,
      revision: rev,
      lastSyncAt: lastLiveSyncAt,
      lastSyncScope: lastLiveSyncScope,
      configUpdatedAt: store?._meta?.configUpdatedAt || store?.config?.updatedAt || '',
      lastSavedAt: store?._meta?.lastSavedAt || '',
      currentWebVersion: getCurrentWebVersion(store?.versionHistory),
      buildFingerprint: SERVER_BUILD_FINGERPRINT,
      totalApplicants: Array.isArray(store?.applicants) ? store.applicants.length : 0,
      connectedClients: wsClients.size + sseClients.size
    });
  });

  app.get('/api/live/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    sseClients.add(res);
    const helloPayload = JSON.stringify({
      type: 'psb:hello',
      revision: liveRevision,
      updatedAt: lastLiveSyncAt,
      buildFingerprint: SERVER_BUILD_FINGERPRINT
    });
    res.write(`event: psb_hello\ndata: ${helloPayload}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(`: keepalive ${Date.now()}\n\n`);
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // 1C. Public Duplicate NIK Pre-Check
  app.get('/api/applicants/check-nik', async (req, res) => {
    const rawNik = String(req.query.nik || '').replace(/\D/g, '');
    if (rawNik.length < 16) {
      return res.json({ exists: false });
    }
    await pullRemoteSupabaseIfNewer();
    const store = loadStore();
    const found = (store.applicants || []).find(
      (a: any) => String(a?.nik || '').replace(/\D/g, '') === rawNik
    );
    if (!found) {
      return res.json({ exists: false });
    }
    const maskedName = String(found.fullName || '')
      .split(/\s+/)
      .map((part: string) =>
        part.length <= 2 ? `${part[0] || ''}*` : `${part.slice(0, 2)}${'*'.repeat(Math.min(part.length - 2, 4))}`
      )
      .join(' ');
    res.json({
      exists: true,
      applicantSummary: {
        registrationNumber: found.registrationNumber,
        fullNameMasked: maskedName,
        level: found.level,
        gender: found.gender,
        createdAt: found.createdAt
      }
    });
  });

  // 2. Verify hidden Logo-Click Admin / Multi-Role Staff Login
  app.post('/api/admin/verify', (req, res) => {
    const { password, username } = req.body || {};
    const cleanPin = String(password ?? '').trim();
    const cleanUser = String(username ?? '').trim().toLowerCase();
    const store = loadStore();

    // A. Explicit staff username login (other than master 'admin')
    if (cleanUser && cleanUser !== 'admin' && cleanUser !== 'admin_utama') {
      const account = (store.staffAccounts || []).find(
        (s: any) => s.isActive !== false && String(s.username || '').toLowerCase() === cleanUser
      );
      if (account && verifyStaffPin(cleanPin, account.salt, account.pinHash)) {
        account.lastLoginAt = new Date().toISOString();
        appendAuditLog(store, {
          actorName: account.fullName,
          actorRole: account.role,
          action: 'LOGIN_PANITIA',
          target: account.username,
          details: `Login berhasil dengan peran ${account.role}`
        });
        saveStore(store);

        const token = signSessionToken({
          role: account.role,
          userId: account.id,
          username: account.username,
          fullName: account.fullName
        });
        return res.json({
          authenticated: true,
          role: account.role,
          userId: account.id,
          username: account.username,
          fullName: account.fullName,
          token,
          message: `Akses ${account.fullName} (${account.role}) berhasil dibuka.`
        });
      }
      return res.status(401).json({
        authenticated: false,
        error: 'Username staf atau PIN salah / akun nonaktif.'
      });
    }

    // B. Master Admin PIN ('2011', '2022', or ADMIN_PASSWORD env)
    if (isValidAdminPassword(cleanPin)) {
      appendAuditLog(store, {
        actorName: 'Administrator Utama PSB',
        actorRole: 'admin_utama',
        action: 'LOGIN_PANITIA',
        target: 'admin_utama',
        details: 'Login Administrator Utama menggunakan PIN Otorisasi'
      });
      saveStore(store);

      const token = signSessionToken({
        role: 'admin_utama',
        userId: 'admin_utama',
        username: 'admin',
        fullName: 'Administrator Utama PSB'
      });
      return res.json({
        authenticated: true,
        role: 'admin_utama',
        userId: 'admin_utama',
        username: 'admin',
        fullName: 'Administrator Utama PSB',
        token,
        message: 'Akses Administrator Utama PSB Trubus Iman berhasil dibuka.'
      });
    }

    return res.status(401).json({
      authenticated: false,
      error: 'Kode otorisasi atau kredensial staf salah. Akses ditolak.'
    });
  });

  // 3. Update PSB Configuration (Protected: Admin Utama only)
  app.put('/api/admin/config', async (req, res) => {
    const actor = requireStaffRole(req, res, ['admin_utama']);
    if (!actor) return;
    await pullRemoteSupabaseIfNewer(true);
    const store = loadStore();
    const { config } = req.body;
    if (!config) {
      return res.status(400).json({ error: 'Payload konfigurasi tidak ditemukan.' });
    }
    const prevConfig = structuredClone(store.config);
    const nowIso = new Date().toISOString();
    const {
      infoLinks: _ignoredInfoLinks,
      gallery: _ignoredGallery,
      quotaConfig: _ignoredQuotaConfig,
      ...cleanIncomingConfig
    } = config as any;
    const {
      infoLinks: _ignoredExistingInfoLinks,
      gallery: _ignoredExistingGallery,
      quotaConfig: _ignoredExistingQuotaConfig,
      ...cleanExistingConfig
    } = (store.config || {}) as any;
    const nextConfig = {
      ...cleanExistingConfig,
      ...cleanIncomingConfig,
      updatedAt: nowIso
    };
    const detectedDiffs = describeConfigChanges(prevConfig, nextConfig);
    store.config = nextConfig;
    store._meta = {
      ...(store._meta || {}),
      configUpdatedAt: nowIso
    };

    if (detectedDiffs.length > 0) {
      appendVersionEntry(store, {
        id: `cfg-${Date.now()}`,
        versionTag: computeNextPatchVersionTag(store.versionHistory),
        title: 'Pembaruan Pengaturan & Konten Web oleh Admin',
        category: 'Konfigurasi Admin',
        summary: `${actor.fullName} memperbarui ${detectedDiffs.length} bagian pengaturan web aplikasi.`,
        changes: detectedDiffs,
        source: 'auto_config',
        buildFingerprint: SERVER_BUILD_FINGERPRINT,
        recordedAt: nowIso,
        recordedBy: actor.fullName
      });
      appendAuditLog(store, {
        actorName: actor.fullName,
        actorRole: actor.role,
        action: 'UPDATE_CONFIG',
        target: 'PSBConfig',
        details: detectedDiffs.join('; ')
      });
    }

    saveStore(store);
    const sbSync = await syncStoreSnapshotToRemoteSupabase(store);
    broadcastLiveSync('config', {
      updatedBy: actor.fullName,
      changesCount: detectedDiffs.length,
      configUpdatedAt: nowIso
    });
    if (detectedDiffs.length > 0) {
      broadcastLiveSync('versions');
    }
    res.json({
      config: store.config,
      serverTime: nowIso,
      liveRevision,
      persistenceMeta: getPersistenceMeta(store),
      supabaseConfigured: Boolean(serverSupabase),
      supabaseSaved: sbSync.ok,
      supabaseError: sbSync.ok ? undefined : sbSync.error
    });
  });

  // 4. Get all applicants for Admin/Staff Panel (All authenticated panitia roles)
  app.get('/api/admin/applicants', async (req, res) => {
    const actor = requireStaffRole(req, res, ALL_STAFF_ROLES);
    if (!actor) return;
    await pullRemoteSupabaseIfNewer();
    const store = loadStore();
    res.json({ applicants: store.applicants });
  });

  // 5. Public lookup for "Cek PSB" and "Edit Formulir"
  app.get('/api/applicants/lookup', async (req, res) => {
    const query = String(req.query.q || '').trim().toLowerCase();
    if (!query) {
      return res.status(400).json({ error: 'Masukkan Nomor Pendaftaran, NIK, atau Nomor WhatsApp.' });
    }
    await pullRemoteSupabaseIfNewer();
    const store = loadStore();
    const found = store.applicants.find(
      (a: any) =>
        a.registrationNumber.toLowerCase() === query ||
        a.nik.toLowerCase() === query ||
        a.nisn.toLowerCase() === query ||
        (a.whatsapp.replace(/\D/g, '') === query.replace(/\D/g, '') &&
          query.replace(/\D/g, '').length >= 8) ||
        a.fullName.toLowerCase().includes(query)
    );
    if (!found) {
      return res.status(404).json({
        error:
          'Data calon santri tidak ditemukan. Pastikan Nomor Pendaftaran (contoh: PSB-TI-2027-0001) atau NIK sudah benar.'
      });
    }
    res.json({ applicant: found });
  });

  // 6. Register new Santri Applicant ("Pendaftaran PSB")
  app.post('/api/applicants', async (req, res) => {
    await pullRemoteSupabaseIfNewer(true);
    const store = loadStore();
    const staffActor = parseAuthSession(req);
    const canBypassLock = Boolean(
      staffActor && (staffActor.role === 'admin_utama' || staffActor.role === 'verifikator')
    );
    if (!canBypassLock) {
      const windowError = getPublicRegistrationWindowError(store.config);
      if (windowError) {
        return res.status(403).json({ error: windowError });
      }
    }

    const payload = req.body || {};
    if (!payload.fullName || !payload.nik || !payload.whatsapp) {
      return res.status(400).json({ error: 'Nama Lengkap, NIK, dan Nomor WhatsApp wajib diisi.' });
    }

    const cleanNik = String(payload.nik).replace(/\D/g, '');
    if (cleanNik.length >= 16) {
      const dupApplicant = (store.applicants || []).find(
        (a: any) => String(a?.nik || '').replace(/\D/g, '') === cleanNik
      );
      if (dupApplicant) {
        return res.status(409).json({
          error: `NIK ${payload.nik} sudah terdaftar dengan Nomor Pendaftaran ${dupApplicant.registrationNumber}. Gunakan menu "Edit Formulir" atau "Cek PSB".`,
          duplicateRegistrationNumber: dupApplicant.registrationNumber
        });
      }
    }

    const targetLevel = payload.level || 'MTs';
    const targetGender = payload.gender || 'Putra';

    const { regNum: registrationNumber, padded } = computeNextRegistrationNumber(store.applicants);
    const now = new Date().toISOString();

    const hasTransferDoc =
      Boolean(payload.paymentProofUrl) ||
      (Array.isArray(payload.documents) &&
        payload.documents.some((d: any) => d.docType === 'bukti_transfer_adm'));
    const autoQueueNumber =
      payload.examQueueNumber ||
      (hasTransferDoc ? computeNextExamQueueNumber(store.applicants) : undefined);
    const transferDoc = (payload.documents || []).find(
      (d: any) => d.docType === 'bukti_transfer_adm'
    );

    const newApplicant: any = {
      id: `santri-${Date.now()}`,
      registrationNumber,
      fullName: payload.fullName,
      nik: payload.nik,
      nisn: payload.nisn || '-',
      gender: targetGender,
      level: targetLevel,
      targetClass: payload.targetClass || '',
      birthPlace: payload.birthPlace || '',
      birthDate: payload.birthDate || '',
      parentName: payload.parentName || payload.fatherName || '',
      whatsapp: payload.whatsapp,
      email: payload.email || '',
      address: payload.address || '',
      city: payload.city || '',
      province: payload.province || '',
      previousSchool: payload.previousSchool || '',
      previousSchoolNpsn: payload.previousSchoolNpsn || '',
      previousSchoolAddress: payload.previousSchoolAddress || '',
      fatherName: payload.fatherName || '',
      fatherBirthPlace: payload.fatherBirthPlace || '',
      fatherBirthDate: payload.fatherBirthDate || '',
      fatherProfession: payload.fatherProfession || '',
      fatherEducation: payload.fatherEducation || '',
      fatherIncome: payload.fatherIncome || '',
      motherName: payload.motherName || '',
      motherBirthPlace: payload.motherBirthPlace || '',
      motherBirthDate: payload.motherBirthDate || '',
      motherProfession: payload.motherProfession || '',
      motherEducation: payload.motherEducation || '',
      motherIncome: payload.motherIncome || '',
      organization: payload.organization || 'Tidak Ada',
      angketTujuan: payload.angketTujuan || '',
      angketKemauan: payload.angketKemauan || '',
      angketPernahPondok: payload.angketPernahPondok || '',
      angketPernahUjian: payload.angketPernahUjian || '',
      angketSaudara: payload.angketSaudara || '',
      angketPenanggungJawab: payload.angketPenanggungJawab || '',
      angketPenyakitDahulu: payload.angketPenyakitDahulu || '',
      angketPenyakitMenular: payload.angketPenyakitMenular || '',
      angketBelumDiterima: payload.angketBelumDiterima || '',
      healthPenyakitTertentu: payload.healthPenyakitTertentu || 'Tidak',
      healthRawatInap: payload.healthRawatInap || 'Tidak',
      healthRawatInapKapan: payload.healthRawatInapKapan || '',
      healthDiagnosa: payload.healthDiagnosa || '',
      healthOperasi: payload.healthOperasi || 'Tidak',
      healthAlergi: payload.healthAlergi || 'Tidak',
      healthKulit: payload.healthKulit || 'Tidak',
      healthEpilepsi: payload.healthEpilepsi || 'Tidak',
      healthPengobatan: payload.healthPengobatan || 'Tidak',
      healthObatRutin: payload.healthObatRutin || 'Tidak',
      healthRiwayatMenular: payload.healthRiwayatMenular || 'Tidak',
      healthPenyakitBawaan: payload.healthPenyakitBawaan || 'Tidak',
      healthGigi: payload.healthGigi || 'Tidak',
      bsiVaNumber: payload.bsiVaNumber || `90012027${padded}`,
      examQueueNumber: autoQueueNumber,
      paymentProofUrl:
        payload.paymentProofUrl ||
        transferDoc?.driveWebViewLink ||
        transferDoc?.localDataUrl ||
        '',
      isPaymentVerified: Boolean(payload.isPaymentVerified),
      currentStage: hasTransferDoc ? 3 : 1,
      verificationStatus: 'Menunggu Verifikasi',
      graduationStatus: 'Belum Ditentukan',
      documents: Array.isArray(payload.documents) ? payload.documents : [],
      agreementAccepted: Boolean(payload.agreementAccepted),
      agreementAcceptedAt: payload.agreementAccepted
        ? payload.agreementAcceptedAt || now
        : undefined,
      agreementStatementSnapshot: payload.agreementStatementSnapshot || '',
      driveDossierFileId: payload.driveDossierFileId || '',
      driveDossierLink: payload.driveDossierLink || '',
      waSentStatus: 'Belum Dikirim',
      createdAt: now,
      updatedAt: now
    };

    const dossierSaved = await saveApplicantDossierToSupabase(newApplicant, store);
    if (!newApplicant.driveDossierFileId) newApplicant.driveDossierFileId = dossierSaved.fileId;
    if (!newApplicant.driveDossierLink) newApplicant.driveDossierLink = dossierSaved.webViewLink;

    await triggerAutoWaEvent(store, newApplicant, 'onRegister', 'Konfirmasi Pendaftaran PSB');

    appendAuditLog(store, {
      actorName: staffActor?.fullName || payload.parentName || payload.fullName,
      actorRole: staffActor?.role || 'public',
      action: 'REGISTER_APPLICANT',
      target: registrationNumber,
      details: `Pendaftaran ${newApplicant.fullName} (${newApplicant.level} ${newApplicant.gender})`
    });

    store.applicants.unshift(newApplicant);
    saveStore(store);
    await syncStoreSnapshotToRemoteSupabase(store);
    broadcastLiveSync('applicants', {
      action: 'created',
      applicantId: newApplicant.id,
      registrationNumber
    });

    res.status(201).json({
      applicant: newApplicant,
      liveRevision,
      supabaseAdminAccount: SUPABASE_ADMIN_EMAIL,
      message: `Pendaftaran berhasil! Nomor Pendaftaran Anda adalah ${registrationNumber}`
    });
  });

  // 7. Update existing Santri Applicant (Public Edit/Adm300 OR Role-Scoped Staff Update)
  app.put('/api/applicants/:id', async (req, res) => {
    await pullRemoteSupabaseIfNewer();
    const store = loadStore();
    const staffActor = parseAuthSession(req);
    if (staffActor && staffActor.role === 'pimpinan') {
      return res.status(403).json({
        error: 'Akses ditolak: Akun Pimpinan bersifat hanya-baca (monitoring eksekutif).'
      });
    }
    if (!staffActor) {
      const windowError = getPublicRegistrationWindowError(store.config);
      if (windowError) {
        return res.status(403).json({ error: windowError });
      }
    }
    const { id } = req.params;
    const idx = store.applicants.findIndex((a: any) => a.id === id || a.registrationNumber === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Data pendaftar tidak ditemukan.' });
    }

    const existing = store.applicants[idx];
    const updates = req.body || {};
    const role = staffActor?.role;

    const canEditBiodata = !staffActor || role === 'admin_utama' || role === 'verifikator';
    const canEditPayment = role === 'admin_utama' || role === 'bendahara';
    const canEditVerification = role === 'admin_utama' || role === 'verifikator' || role === 'bendahara';
    const canEditExam = role === 'admin_utama' || role === 'penguji';
    const canEditWaStatus = role === 'admin_utama' || role === 'verifikator' || role === 'bendahara';

    const mergedDocs =
      canEditBiodata || !staffActor
        ? Array.isArray(updates.documents)
          ? updates.documents
          : existing.documents
        : existing.documents;
    const transferDoc = (mergedDocs || []).find((d: any) => d.docType === 'bukti_transfer_adm');
    const hasTransfer =
      Boolean(updates.paymentProofUrl) ||
      Boolean(existing.paymentProofUrl) ||
      Boolean(transferDoc);

    const resolvedQueueNumber =
      updates.examQueueNumber ??
      existing.examQueueNumber ??
      (hasTransfer ? computeNextExamQueueNumber(store.applicants) : undefined);

    const prevStage = Number(existing.currentStage) || 1;
    const nextStage =
      staffActor && updates.currentStage
        ? Number(updates.currentStage)
        : hasTransfer && prevStage < 3
        ? 3
        : prevStage;

    const nextIsPaymentVerified =
      canEditPayment && updates.isPaymentVerified !== undefined
        ? Boolean(updates.isPaymentVerified)
        : canEditPayment && updates.currentStage !== undefined
        ? Number(updates.currentStage) >= 4
        : Boolean(existing.isPaymentVerified);

    // Structured 4-component score handling
    let nextExamScores = existing.examScores;
    let nextExamScore =
      canEditExam && updates.examScore !== undefined
        ? updates.examScore === null
          ? undefined
          : Number(updates.examScore)
        : existing.examScore;

    if (canEditExam && updates.examScores && typeof updates.examScores === 'object') {
      const q = Number(
        updates.examScores.quran ??
          updates.examScores.quranTahfizh ??
          existing.examScores?.quran ??
          existing.examScores?.quranTahfizh ??
          0
      );
      const ak = Number(
        updates.examScores.academic ??
          updates.examScores.akademik ??
          existing.examScores?.academic ??
          existing.examScores?.akademik ??
          0
      );
      const ws = Number(
        updates.examScores.studentInterview ??
          updates.examScores.wawancaraSantri ??
          existing.examScores?.studentInterview ??
          existing.examScores?.wawancaraSantri ??
          0
      );
      const ww = Number(
        updates.examScores.parentInterview ??
          updates.examScores.wawancaraWali ??
          existing.examScores?.parentInterview ??
          existing.examScores?.wawancaraWali ??
          0
      );
      const hasAny =
        updates.examScores.quran !== undefined ||
        updates.examScores.quranTahfizh !== undefined ||
        updates.examScores.academic !== undefined ||
        updates.examScores.akademik !== undefined ||
        updates.examScores.studentInterview !== undefined ||
        updates.examScores.wawancaraSantri !== undefined ||
        updates.examScores.parentInterview !== undefined ||
        updates.examScores.wawancaraWali !== undefined;
      const finalScore = hasAny
        ? Math.round((q * 0.35 + ak * 0.25 + ws * 0.25 + ww * 0.15) * 10) / 10
        : updates.examScores.finalScore;
      const autoRec =
        finalScore === undefined
          ? 'Belum Ditentukan'
          : finalScore >= 75
          ? 'Lulus Seleksi'
          : finalScore >= 60
          ? 'Cadangan'
          : 'Tidak Lulus';
      nextExamScores = {
        ...(existing.examScores || {}),
        ...updates.examScores,
        quran: q,
        quranTahfizh: q,
        academic: ak,
        akademik: ak,
        studentInterview: ws,
        wawancaraSantri: ws,
        parentInterview: ww,
        wawancaraWali: ww,
        finalScore,
        recommendation: updates.examScores.recommendation || autoRec,
        gradedBy: staffActor?.fullName || existing.examScores?.gradedBy,
        gradedAt: new Date().toISOString()
      };
      if (finalScore !== undefined && updates.examScore === undefined) {
        nextExamScore = Math.round(finalScore);
      }
    }

    const nextInterview =
      (canEditExam || role === 'verifikator') && updates.interview
        ? { ...(existing.interview || {}), ...updates.interview }
        : existing.interview;

    let nextReReg = existing.reRegistration;
    if (canEditPayment && updates.reRegistration && typeof updates.reRegistration === 'object') {
      const totalFee = Number(
        updates.reRegistration.totalFee ??
          existing.reRegistration?.totalFee ??
          computeDefaultTotalFee(existing.level)
      );
      const paidAmount = Number(
        updates.reRegistration.paidAmount ?? existing.reRegistration?.paidAmount ?? 0
      );
      const computedStatus =
        updates.reRegistration.status ||
        (paidAmount >= totalFee ? 'Lunas' : paidAmount > 0 ? 'Cicilan' : 'Belum Bayar');
      nextReReg = {
        ...(existing.reRegistration || {}),
        ...updates.reRegistration,
        totalFee,
        paidAmount,
        status: computedStatus,
        verifiedByName:
          updates.reRegistration.verifiedByBendahara && !existing.reRegistration?.verifiedByName
            ? staffActor?.fullName
            : updates.reRegistration.verifiedByName ?? existing.reRegistration?.verifiedByName,
        verifiedAt:
          updates.reRegistration.verifiedByBendahara && !existing.reRegistration?.verifiedAt
            ? new Date().toISOString()
            : updates.reRegistration.verifiedAt ?? existing.reRegistration?.verifiedAt
      };
    }

    const nextVerificationStatus =
      canEditVerification && updates.verificationStatus
        ? updates.verificationStatus
        : existing.verificationStatus;
    const nextGraduationStatus =
      canEditExam && updates.graduationStatus ? updates.graduationStatus : existing.graduationStatus;

    const updatedApplicant: any = {
      ...existing,
      fullName: canEditBiodata ? (updates.fullName ?? existing.fullName) : existing.fullName,
      nik: canEditBiodata ? (updates.nik ?? existing.nik) : existing.nik,
      nisn: canEditBiodata ? (updates.nisn ?? existing.nisn) : existing.nisn,
      gender: canEditBiodata ? (updates.gender ?? existing.gender) : existing.gender,
      level: canEditBiodata ? (updates.level ?? existing.level) : existing.level,
      targetClass: canEditBiodata ? (updates.targetClass ?? existing.targetClass) : existing.targetClass,
      birthPlace: canEditBiodata ? (updates.birthPlace ?? existing.birthPlace) : existing.birthPlace,
      birthDate: canEditBiodata ? (updates.birthDate ?? existing.birthDate) : existing.birthDate,
      parentName: canEditBiodata ? (updates.parentName ?? existing.parentName) : existing.parentName,
      whatsapp: canEditBiodata ? (updates.whatsapp ?? existing.whatsapp) : existing.whatsapp,
      email: canEditBiodata ? (updates.email ?? existing.email) : existing.email,
      address: canEditBiodata ? (updates.address ?? existing.address) : existing.address,
      city: canEditBiodata ? (updates.city ?? existing.city) : existing.city,
      province: canEditBiodata ? (updates.province ?? existing.province) : existing.province,
      previousSchool: canEditBiodata
        ? (updates.previousSchool ?? existing.previousSchool)
        : existing.previousSchool,
      previousSchoolNpsn: canEditBiodata
        ? (updates.previousSchoolNpsn ?? existing.previousSchoolNpsn)
        : existing.previousSchoolNpsn,
      previousSchoolAddress: canEditBiodata
        ? (updates.previousSchoolAddress ?? existing.previousSchoolAddress)
        : existing.previousSchoolAddress,
      fatherName: canEditBiodata ? (updates.fatherName ?? existing.fatherName) : existing.fatherName,
      fatherBirthPlace: canEditBiodata
        ? (updates.fatherBirthPlace ?? existing.fatherBirthPlace)
        : existing.fatherBirthPlace,
      fatherBirthDate: canEditBiodata
        ? (updates.fatherBirthDate ?? existing.fatherBirthDate)
        : existing.fatherBirthDate,
      fatherProfession: canEditBiodata
        ? (updates.fatherProfession ?? existing.fatherProfession)
        : existing.fatherProfession,
      fatherEducation: canEditBiodata
        ? (updates.fatherEducation ?? existing.fatherEducation)
        : existing.fatherEducation,
      fatherIncome: canEditBiodata
        ? (updates.fatherIncome ?? existing.fatherIncome)
        : existing.fatherIncome,
      motherName: canEditBiodata ? (updates.motherName ?? existing.motherName) : existing.motherName,
      motherBirthPlace: canEditBiodata
        ? (updates.motherBirthPlace ?? existing.motherBirthPlace)
        : existing.motherBirthPlace,
      motherBirthDate: canEditBiodata
        ? (updates.motherBirthDate ?? existing.motherBirthDate)
        : existing.motherBirthDate,
      motherProfession: canEditBiodata
        ? (updates.motherProfession ?? existing.motherProfession)
        : existing.motherProfession,
      motherEducation: canEditBiodata
        ? (updates.motherEducation ?? existing.motherEducation)
        : existing.motherEducation,
      motherIncome: canEditBiodata
        ? (updates.motherIncome ?? existing.motherIncome)
        : existing.motherIncome,
      organization: canEditBiodata
        ? (updates.organization ?? existing.organization)
        : existing.organization,
      angketTujuan: canEditBiodata
        ? (updates.angketTujuan ?? existing.angketTujuan)
        : existing.angketTujuan,
      angketKemauan: canEditBiodata
        ? (updates.angketKemauan ?? existing.angketKemauan)
        : existing.angketKemauan,
      angketPernahPondok: canEditBiodata
        ? (updates.angketPernahPondok ?? existing.angketPernahPondok)
        : existing.angketPernahPondok,
      angketPernahUjian: canEditBiodata
        ? (updates.angketPernahUjian ?? existing.angketPernahUjian)
        : existing.angketPernahUjian,
      angketSaudara: canEditBiodata
        ? (updates.angketSaudara ?? existing.angketSaudara)
        : existing.angketSaudara,
      angketPenanggungJawab: canEditBiodata
        ? (updates.angketPenanggungJawab ?? existing.angketPenanggungJawab)
        : existing.angketPenanggungJawab,
      angketPenyakitDahulu: canEditBiodata
        ? (updates.angketPenyakitDahulu ?? existing.angketPenyakitDahulu)
        : existing.angketPenyakitDahulu,
      angketPenyakitMenular: canEditBiodata
        ? (updates.angketPenyakitMenular ?? existing.angketPenyakitMenular)
        : existing.angketPenyakitMenular,
      angketBelumDiterima: canEditBiodata
        ? (updates.angketBelumDiterima ?? existing.angketBelumDiterima)
        : existing.angketBelumDiterima,
      healthPenyakitTertentu: canEditBiodata
        ? (updates.healthPenyakitTertentu ?? existing.healthPenyakitTertentu)
        : existing.healthPenyakitTertentu,
      healthRawatInap: canEditBiodata
        ? (updates.healthRawatInap ?? existing.healthRawatInap)
        : existing.healthRawatInap,
      healthRawatInapKapan: canEditBiodata
        ? (updates.healthRawatInapKapan ?? existing.healthRawatInapKapan)
        : existing.healthRawatInapKapan,
      healthDiagnosa: canEditBiodata
        ? (updates.healthDiagnosa ?? existing.healthDiagnosa)
        : existing.healthDiagnosa,
      healthOperasi: canEditBiodata
        ? (updates.healthOperasi ?? existing.healthOperasi)
        : existing.healthOperasi,
      healthAlergi: canEditBiodata
        ? (updates.healthAlergi ?? existing.healthAlergi)
        : existing.healthAlergi,
      healthKulit: canEditBiodata ? (updates.healthKulit ?? existing.healthKulit) : existing.healthKulit,
      healthEpilepsi: canEditBiodata
        ? (updates.healthEpilepsi ?? existing.healthEpilepsi)
        : existing.healthEpilepsi,
      healthPengobatan: canEditBiodata
        ? (updates.healthPengobatan ?? existing.healthPengobatan)
        : existing.healthPengobatan,
      healthObatRutin: canEditBiodata
        ? (updates.healthObatRutin ?? existing.healthObatRutin)
        : existing.healthObatRutin,
      healthRiwayatMenular: canEditBiodata
        ? (updates.healthRiwayatMenular ?? existing.healthRiwayatMenular)
        : existing.healthRiwayatMenular,
      healthPenyakitBawaan: canEditBiodata
        ? (updates.healthPenyakitBawaan ?? existing.healthPenyakitBawaan)
        : existing.healthPenyakitBawaan,
      healthGigi: canEditBiodata ? (updates.healthGigi ?? existing.healthGigi) : existing.healthGigi,
      bsiVaNumber:
        canEditBiodata || canEditPayment
          ? (updates.bsiVaNumber ?? existing.bsiVaNumber)
          : existing.bsiVaNumber,
      examQueueNumber: resolvedQueueNumber,
      paymentProofUrl:
        updates.paymentProofUrl ??
        transferDoc?.driveWebViewLink ??
        transferDoc?.localDataUrl ??
        existing.paymentProofUrl,
      isPaymentVerified: nextIsPaymentVerified,
      waSentStatus:
        canEditWaStatus && updates.waSentStatus !== undefined
          ? updates.waSentStatus
          : existing.waSentStatus || 'Belum Dikirim',
      waSentAt: canEditWaStatus && updates.waSentAt !== undefined ? updates.waSentAt : existing.waSentAt,
      waLastTemplate:
        canEditWaStatus && updates.waLastTemplate !== undefined
          ? updates.waLastTemplate
          : existing.waLastTemplate,
      waLastError:
        canEditWaStatus && updates.waLastError !== undefined
          ? updates.waLastError
          : existing.waLastError,
      documents: mergedDocs,
      agreementAccepted:
        updates.agreementAccepted !== undefined
          ? Boolean(updates.agreementAccepted)
          : Boolean(existing.agreementAccepted),
      agreementAcceptedAt:
        updates.agreementAcceptedAt ?? existing.agreementAcceptedAt,
      agreementStatementSnapshot:
        updates.agreementStatementSnapshot ?? existing.agreementStatementSnapshot,
      driveDossierFileId: updates.driveDossierFileId ?? existing.driveDossierFileId,
      driveDossierLink: updates.driveDossierLink ?? existing.driveDossierLink,
      currentStage: nextStage,
      verificationStatus: nextVerificationStatus,
      examScore: nextExamScore,
      examScores: nextExamScores,
      interview: nextInterview,
      reRegistration: nextReReg,
      graduationStatus: nextGraduationStatus,
      updatedAt: new Date().toISOString()
    };

    const dossierSaved = await saveApplicantDossierToSupabase(updatedApplicant, store);
    if (!updatedApplicant.driveDossierFileId) updatedApplicant.driveDossierFileId = dossierSaved.fileId;
    if (!updatedApplicant.driveDossierLink) updatedApplicant.driveDossierLink = dossierSaved.webViewLink;

    // Trigger event-based automatic WhatsApp notifications
    if (
      existing.verificationStatus !== 'Perlu Perbaikan' &&
      updatedApplicant.verificationStatus === 'Perlu Perbaikan'
    ) {
      await triggerAutoWaEvent(store, updatedApplicant, 'onDocRevision', 'Perbaikan Berkas PSB');
    }
    if (!existing.isPaymentVerified && updatedApplicant.isPaymentVerified) {
      await triggerAutoWaEvent(
        store,
        updatedApplicant,
        'onAdm300Verified',
        'Verifikasi Adm. 300 & Nomor Tes'
      );
    }
    if (
      existing.graduationStatus !== updatedApplicant.graduationStatus &&
      updatedApplicant.graduationStatus !== 'Belum Ditentukan'
    ) {
      await triggerAutoWaEvent(
        store,
        updatedApplicant,
        'onGraduated',
        'Pengumuman Kelulusan & BSI-VA'
      );
    }
    if (!existing.reRegistration?.verifiedByBendahara && updatedApplicant.reRegistration?.verifiedByBendahara) {
      await triggerAutoWaEvent(
        store,
        updatedApplicant,
        'onReRegVerified',
        'Konfirmasi Daftar Ulang'
      );
    }

    if (staffActor) {
      appendAuditLog(store, {
        actorName: staffActor.fullName,
        actorRole: staffActor.role,
        action: 'UPDATE_APPLICANT',
        target: updatedApplicant.registrationNumber,
        details: `Pembaruan data ${updatedApplicant.fullName} (Tahap ${updatedApplicant.currentStage}, Verif: ${updatedApplicant.verificationStatus}, Lulus: ${updatedApplicant.graduationStatus})`
      });
    }

    store.applicants[idx] = updatedApplicant;
    saveStore(store);
    await syncStoreSnapshotToRemoteSupabase(store);
    broadcastLiveSync('applicants', {
      action: 'updated',
      applicantId: updatedApplicant.id,
      registrationNumber: updatedApplicant.registrationNumber
    });

    res.json({
      applicant: updatedApplicant,
      liveRevision,
      supabaseAdminAccount: SUPABASE_ADMIN_EMAIL,
      message: `Data calon santri berhasil diperbarui dan disinkronkan.`
    });
  });

  // 7B. Public / Bendahara Re-Registration Submission (Works for graduated applicants even after intake closes)
  app.post('/api/applicants/:id/reregistration', async (req, res) => {
    await pullRemoteSupabaseIfNewer();
    const store = loadStore();
    const staffActor = parseAuthSession(req);
    const { id } = req.params;
    const idx = store.applicants.findIndex((a: any) => a.id === id || a.registrationNumber === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Data calon santri tidak ditemukan.' });
    }
    const existing = store.applicants[idx];
    if (existing.graduationStatus !== 'Lulus Seleksi' && !staffActor) {
      return res.status(403).json({
        error: 'Daftar ulang & ukuran seragam hanya tersedia bagi calon santri berstatus Lulus Seleksi.'
      });
    }

    const body = req.body || {};
    if (!staffActor) {
      const providedNikLast4 = String(body.nikVerification || '').replace(/\D/g, '');
      const actualNik = String(existing.nik || '').replace(/\D/g, '');
      if (
        providedNikLast4 &&
        actualNik &&
        !actualNik.endsWith(providedNikLast4) &&
        actualNik !== providedNikLast4
      ) {
        return res.status(403).json({
          error: 'Verifikasi NIK tidak cocok dengan data pendaftar.'
        });
      }
    }

    const totalFee = existing.reRegistration?.totalFee || computeDefaultTotalFee(existing.level);
    const paidAmount =
      body.paidAmount !== undefined
        ? Math.max(0, Number(body.paidAmount) || 0)
        : existing.reRegistration?.paidAmount || 0;
    const status = paidAmount >= totalFee ? 'Lunas' : paidAmount > 0 ? 'Cicilan' : 'Belum Bayar';
    const now = new Date().toISOString();

    const nextReReg = {
      ...(existing.reRegistration || {}),
      totalFee,
      paidAmount,
      status,
      proofUrl: body.proofUrl ?? existing.reRegistration?.proofUrl,
      uniformSizes: body.uniformSizes
        ? { ...(existing.reRegistration?.uniformSizes || {}), ...body.uniformSizes }
        : existing.reRegistration?.uniformSizes,
      notes: body.notes ?? existing.reRegistration?.notes,
      submittedAt: now,
      verifiedByBendahara:
        staffActor && (staffActor.role === 'admin_utama' || staffActor.role === 'bendahara')
          ? Boolean(body.verifiedByBendahara ?? existing.reRegistration?.verifiedByBendahara)
          : Boolean(existing.reRegistration?.verifiedByBendahara)
    };

    const updatedApplicant = {
      ...existing,
      reRegistration: nextReReg,
      currentStage: Math.max(Number(existing.currentStage) || 1, 5),
      updatedAt: now
    };

    appendAuditLog(store, {
      actorName: staffActor?.fullName || existing.parentName || existing.fullName,
      actorRole: staffActor?.role || 'public',
      action: 'SUBMIT_REREGISTRATION',
      target: existing.registrationNumber,
      details: `Daftar ulang ${existing.fullName}: Rp ${paidAmount.toLocaleString('id-ID')} (${status})`
    });

    store.applicants[idx] = updatedApplicant;
    saveStore(store);
    await syncStoreSnapshotToRemoteSupabase(store);
    broadcastLiveSync('applicants', {
      action: 'reregistration',
      applicantId: updatedApplicant.id,
      registrationNumber: updatedApplicant.registrationNumber
    });

    res.json({
      applicant: updatedApplicant,
      liveRevision,
      message: 'Data daftar ulang, bukti pembayaran, dan ukuran seragam berhasil disimpan.'
    });
  });

  // 7C. Auto-Assign Interview Rooms & Sessions (Admin Utama, Penguji, Verifikator)
  app.post('/api/admin/selection/auto-assign-rooms', async (req, res) => {
    const actor = requireStaffRole(req, res, ['admin_utama', 'penguji', 'verifikator']);
    if (!actor) return;
    await pullRemoteSupabaseIfNewer();
    const store = loadStore();
    const {
      rooms = ['Ruang Al-Fatihah 1', 'Ruang Al-Fatihah 2', 'Ruang Tahfizh 1', 'Ruang Tahfizh 2'],
      sessions = ['Sesi 1 (08.00 – 10.00 WITA)', 'Sesi 2 (10.15 – 12.15 WITA)'],
      interviewDate = '2027-03-27',
      examiners = ['Ustadz Miftah', 'Ustadz Mujib', 'Ustadzah Nisa', 'Dewan Penguji PSB'],
      maxPerSessionRoom = 15,
      onlyPaidOrVerified = true,
      overwriteExisting = false
    } = req.body || {};

    const roomList = Array.isArray(rooms) && rooms.length > 0 ? rooms : ['Ruang Al-Fatihah 1'];
    const sessionList = Array.isArray(sessions) && sessions.length > 0 ? sessions : ['Sesi 1 (08.00 – 10.00 WITA)'];
    const examinerList = Array.isArray(examiners) && examiners.length > 0 ? examiners : ['Tim Penguji PSB'];
    const capPerSlot = Math.max(1, Number(maxPerSessionRoom) || 15);

    let assignedCount = 0;
    let slotIdx = 0;
    let countInSlot = 0;
    const totalSlots = roomList.length * sessionList.length;

    store.applicants = (store.applicants || []).map((a: any) => {
      const eligible =
        !onlyPaidOrVerified ||
        a.isPaymentVerified ||
        Boolean(a.examQueueNumber) ||
        a.verificationStatus === 'Terverifikasi';
      if (!eligible) return a;
      if (!overwriteExisting && a.interview?.room) return a;

      const sIdx = Math.floor(slotIdx / roomList.length) % sessionList.length;
      const rIdx = slotIdx % roomList.length;
      const nextA = {
        ...a,
        interview: {
          ...(a.interview || {}),
          room: roomList[rIdx],
          sessionTime: sessionList[sIdx],
          interviewDate,
          examinerName: examinerList[rIdx % examinerList.length]
        },
        updatedAt: new Date().toISOString()
      };
      assignedCount++;
      countInSlot++;
      if (countInSlot >= capPerSlot) {
        countInSlot = 0;
        slotIdx = (slotIdx + 1) % totalSlots;
      }
      return nextA;
    });

    appendAuditLog(store, {
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'AUTO_ASSIGN_ROOMS',
      target: `${assignedCount} peserta`,
      details: `Pembagian otomatis ${roomList.length} ruang x ${sessionList.length} sesi (${interviewDate})`
    });

    saveStore(store);
    await syncStoreSnapshotToRemoteSupabase(store);
    broadcastLiveSync('applicants', { action: 'auto_assign_rooms', assignedCount });
    res.json({ assignedCount, applicants: store.applicants, liveRevision });
  });

  // 7D. QR Code Verification & Exam Attendance Check-In
  app.post('/api/admin/qr/verify', async (req, res) => {
    const actor = requireStaffRole(req, res, ALL_STAFF_ROLES);
    if (!actor) return;
    await pullRemoteSupabaseIfNewer();
    const store = loadStore();
    const { qrPayload, markAttended = false } = req.body || {};
    const raw = String(qrPayload || '').trim();
    if (!raw) {
      return res.status(400).json({ valid: false, error: 'Kode QR atau Nomor Pendaftaran wajib diisi.' });
    }

    let lookupKey = raw;
    let docType: 'TEST' | 'GRAD' | 'DIRECT' = 'DIRECT';
    if (raw.startsWith('PSBQR|')) {
      const parts = raw.split('|');
      docType = parts[1] === 'GRAD' ? 'GRAD' : 'TEST';
      lookupKey = String(parts[2] || '').trim();
    }

    const idx = (store.applicants || []).findIndex(
      (a: any) =>
        String(a.registrationNumber || '').toLowerCase() === lookupKey.toLowerCase() ||
        String(a.examQueueNumber || '').toLowerCase() === lookupKey.toLowerCase()
    );
    if (idx === -1) {
      return res.status(404).json({
        valid: false,
        error: `Data santri dengan kode "${lookupKey}" tidak ditemukan dalam sistem.`
      });
    }

    let applicant = store.applicants[idx];
    if (markAttended) {
      if (!['admin_utama', 'penguji', 'verifikator'].includes(actor.role)) {
        return res.status(403).json({
          valid: false,
          error: `Peran "${actor.role}" hanya dapat memverifikasi dokumen, bukan mencatat kehadiran.`
        });
      }
      const now = new Date().toISOString();
      applicant = {
        ...applicant,
        interview: {
          ...(applicant.interview || {}),
          attended: true,
          attendedAt: now,
          attendedBy: actor.fullName
        },
        currentStage: Math.max(Number(applicant.currentStage) || 1, 4),
        updatedAt: now
      };
      store.applicants[idx] = applicant;
      appendAuditLog(store, {
        actorName: actor.fullName,
        actorRole: actor.role,
        action: 'QR_CHECKIN_ATTENDANCE',
        target: applicant.registrationNumber,
        details: `Absensi QR hadir ujian/wawancara: ${applicant.fullName} (${applicant.interview?.room || 'Tanpa Ruang'})`
      });
      saveStore(store);
      await syncStoreSnapshotToRemoteSupabase(store);
      broadcastLiveSync('applicants', {
        action: 'qr_checkin',
        applicantId: applicant.id,
        registrationNumber: applicant.registrationNumber
      });
    }

    res.json({
      valid: true,
      docType,
      applicant,
      liveRevision,
      message: markAttended
        ? `Kehadiran ${applicant.fullName} (${applicant.registrationNumber}) berhasil dicatat.`
        : `Dokumen ${docType === 'GRAD' ? 'Surat Kelulusan' : 'Kartu Tes'} milik ${applicant.fullName} VALID.`
    });
  });

  // 7E. Multi-Role Staff Management & Audit Logs (Admin Utama & Pimpinan read)
  app.get('/api/admin/staff', (req, res) => {
    const actor = requireStaffRole(req, res, ['admin_utama']);
    if (!actor) return;
    const store = loadStore();
    const safeList = (store.staffAccounts || []).map((s: any) => ({
      id: s.id,
      username: s.username,
      fullName: s.fullName,
      role: s.role,
      isActive: s.isActive !== false,
      createdAt: s.createdAt,
      lastLoginAt: s.lastLoginAt
    }));
    res.json({ staff: safeList });
  });

  app.post('/api/admin/staff', (req, res) => {
    const actor = requireStaffRole(req, res, ['admin_utama']);
    if (!actor) return;
    const { username, fullName, role, pin, isActive = true } = req.body || {};
    const cleanUsername = String(username || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    const cleanFullName = String(fullName || '').trim();
    const cleanRole = String(role || 'verifikator') as StaffRole;
    const cleanPin = String(pin || '').trim();

    if (!cleanUsername || !cleanFullName || cleanUsername === 'admin') {
      return res.status(400).json({ error: 'Username (selain "admin") dan Nama Lengkap wajib diisi.' });
    }
    if (!ALL_STAFF_ROLES.includes(cleanRole) || cleanRole === 'admin_utama') {
      return res.status(400).json({ error: 'Pilih peran panitia: verifikator, bendahara, penguji, atau pimpinan.' });
    }
    if (cleanPin.length < 4) {
      return res.status(400).json({ error: 'PIN / Password minimal 4 karakter.' });
    }

    const store = loadStore();
    if (!Array.isArray(store.staffAccounts)) store.staffAccounts = [];
    const existingIdx = store.staffAccounts.findIndex(
      (s: any) => String(s.username || '').toLowerCase() === cleanUsername
    );
    const { salt, pinHash } = hashStaffPin(cleanPin);
    const now = new Date().toISOString();

    if (existingIdx !== -1) {
      store.staffAccounts[existingIdx] = {
        ...store.staffAccounts[existingIdx],
        fullName: cleanFullName,
        role: cleanRole,
        isActive: Boolean(isActive),
        salt,
        pinHash,
        updatedAt: now
      };
    } else {
      store.staffAccounts.unshift({
        id: `staff-${Date.now()}`,
        username: cleanUsername,
        fullName: cleanFullName,
        role: cleanRole,
        isActive: Boolean(isActive),
        salt,
        pinHash,
        createdAt: now
      });
    }

    appendAuditLog(store, {
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'UPSERT_STAFF_ACCOUNT',
      target: cleanUsername,
      details: `Akun staf ${cleanFullName} (${cleanRole})`
    });
    saveStore(store);
    broadcastLiveSync('staff');

    const safeList = store.staffAccounts.map((s: any) => ({
      id: s.id,
      username: s.username,
      fullName: s.fullName,
      role: s.role,
      isActive: s.isActive !== false,
      createdAt: s.createdAt,
      lastLoginAt: s.lastLoginAt
    }));
    res.status(201).json({ staff: safeList });
  });

  app.delete('/api/admin/staff/:id', (req, res) => {
    const actor = requireStaffRole(req, res, ['admin_utama']);
    if (!actor) return;
    const store = loadStore();
    const target = (store.staffAccounts || []).find((s: any) => s.id === req.params.id);
    store.staffAccounts = (store.staffAccounts || []).filter((s: any) => s.id !== req.params.id);
    if (target) {
      appendAuditLog(store, {
        actorName: actor.fullName,
        actorRole: actor.role,
        action: 'DELETE_STAFF_ACCOUNT',
        target: target.username,
        details: `Menghapus akun staf ${target.fullName}`
      });
    }
    saveStore(store);
    broadcastLiveSync('staff');
    const safeList = store.staffAccounts.map((s: any) => ({
      id: s.id,
      username: s.username,
      fullName: s.fullName,
      role: s.role,
      isActive: s.isActive !== false,
      createdAt: s.createdAt,
      lastLoginAt: s.lastLoginAt
    }));
    res.json({ staff: safeList });
  });

  app.get('/api/admin/audit-logs', (req, res) => {
    const actor = requireStaffRole(req, res, ['admin_utama', 'pimpinan']);
    if (!actor) return;
    const store = loadStore();
    res.json({ logs: Array.isArray(store.auditLogs) ? store.auditLogs : [] });
  });

  // 8. Delete applicant (Admin Utama only)
  app.delete('/api/admin/applicants/:id', async (req, res) => {
    const actor = requireStaffRole(req, res, ['admin_utama']);
    if (!actor) return;
    await pullRemoteSupabaseIfNewer();
    const store = loadStore();
    const { id } = req.params;
    const target = store.applicants.find((a: any) => a.id === id);
    store.applicants = store.applicants.filter((a: any) => a.id !== id);
    store._meta = {
      ...(store._meta || {}),
      deletedApplicantIds: {
        ...(store._meta?.deletedApplicantIds || {}),
        [id]: new Date().toISOString()
      }
    };
    if (target) {
      appendAuditLog(store, {
        actorName: actor.fullName,
        actorRole: actor.role,
        action: 'DELETE_APPLICANT',
        target: target.registrationNumber,
        details: `Menghapus data ${target.fullName}`
      });
    }
    saveStore(store);
    await syncStoreSnapshotToRemoteSupabase(store);
    broadcastLiveSync('applicants', { action: 'deleted', applicantId: id });
    res.json({ success: true, liveRevision });
  });

  // ============================================================================
  // 8C. ANTREAN PESAN MASSAL & INTEGRASI WHATSAPP API RESMI (PANITIA ONLY)
  // ============================================================================
  app.get('/api/admin/whatsapp/config', (req, res) => {
    if (!requireStaffRole(req, res, ['admin_utama', 'verifikator', 'bendahara'])) return;
    const store = loadStore();
    const cfg = store.whatsappConfig || DEFAULT_STORE.whatsappConfig;
    const hasEnvToken = Boolean(process.env.WHATSAPP_API_TOKEN);
    const hasStoredToken = Boolean(cfg.apiToken);
    res.json({
      config: {
        providerMode: cfg.providerMode || 'manual_wa_me',
        apiUrl: cfg.apiUrl || process.env.WHATSAPP_API_URL || '',
        phoneNumberId: cfg.phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '',
        senderName: cfg.senderName || 'Panitia PSB Trubus Iman',
        hasApiToken: hasEnvToken || hasStoredToken,
        autoEvents: cfg.autoEvents || DEFAULT_STORE.whatsappConfig.autoEvents
      }
    });
  });

  app.put('/api/admin/whatsapp/config', (req, res) => {
    const actor = requireStaffRole(req, res, ['admin_utama']);
    if (!actor) return;
    const store = loadStore();
    const prev = store.whatsappConfig || DEFAULT_STORE.whatsappConfig;
    const { providerMode, apiUrl, phoneNumberId, senderName, apiToken, autoEvents } = req.body || {};

    if (providerMode === 'custom_gateway' && apiUrl && !isSafeExternalGatewayUrl(String(apiUrl).trim())) {
      return res.status(400).json({
        error: 'URL Gateway kustom wajib menggunakan HTTPS publik yang valid (bukan localhost/IP privat).'
      });
    }

    const nextConfig = {
      providerMode: providerMode || prev.providerMode || 'manual_wa_me',
      apiUrl: String(apiUrl ?? prev.apiUrl ?? '').trim(),
      phoneNumberId: String(phoneNumberId ?? prev.phoneNumberId ?? '').trim(),
      senderName: String(senderName ?? prev.senderName ?? 'Panitia PSB Trubus Iman').trim(),
      apiToken: apiToken && String(apiToken).trim() ? String(apiToken).trim() : prev.apiToken || '',
      autoEvents: {
        ...DEFAULT_STORE.whatsappConfig.autoEvents,
        ...(prev.autoEvents || {}),
        ...(autoEvents || {})
      }
    };
    store.whatsappConfig = nextConfig;
    appendVersionEntry(store, {
      id: `wacfg-${Date.now()}`,
      versionTag: computeNextPatchVersionTag(store.versionHistory),
      title: 'Pembaruan Pengaturan Gateway & Auto-Event WhatsApp API',
      category: 'Konfigurasi Admin',
      summary: `Mode pengiriman WhatsApp Admin diperbarui ke "${nextConfig.providerMode}".`,
      changes: [
        `Mode Gateway: ${nextConfig.providerMode}`,
        `Nama Pengirim: ${nextConfig.senderName}`
      ],
      source: 'auto_config',
      buildFingerprint: SERVER_BUILD_FINGERPRINT,
      recordedAt: new Date().toISOString(),
      recordedBy: actor.fullName
    });
    appendAuditLog(store, {
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'UPDATE_WHATSAPP_CONFIG',
      target: nextConfig.providerMode,
      details: `Auto-events: ${JSON.stringify(nextConfig.autoEvents)}`
    });
    saveStore(store);
    broadcastLiveSync('wa');
    broadcastLiveSync('versions');

    res.json({
      config: {
        providerMode: nextConfig.providerMode,
        apiUrl: nextConfig.apiUrl,
        phoneNumberId: nextConfig.phoneNumberId,
        senderName: nextConfig.senderName,
        hasApiToken: Boolean(process.env.WHATSAPP_API_TOKEN || nextConfig.apiToken),
        autoEvents: nextConfig.autoEvents
      }
    });
  });

  app.get('/api/admin/whatsapp/queue', (req, res) => {
    if (!requireStaffRole(req, res, ['admin_utama', 'verifikator', 'bendahara'])) return;
    const store = loadStore();
    res.json({ queue: store.waQueue || [] });
  });

  app.post('/api/admin/whatsapp/queue', (req, res) => {
    const actor = requireStaffRole(req, res, ['admin_utama', 'verifikator', 'bendahara']);
    if (!actor) return;
    const store = loadStore();
    const { applicantIds, templateName = 'Pengumuman Kelulusan & BSI-VA', customMessage } = req.body || {};
    if (!Array.isArray(applicantIds) || applicantIds.length === 0) {
      return res.status(400).json({ error: 'Pilih minimal satu calon santri untuk dimasukkan ke antrean.' });
    }

    const now = new Date().toISOString();
    const addedItems: any[] = [];

    for (const appId of applicantIds) {
      const idx = (store.applicants || []).findIndex((a: any) => a.id === appId);
      if (idx === -1) continue;
      const applicant = store.applicants[idx];
      const msg = renderWaTemplateMessage(applicant, store.config, templateName, customMessage);
      const qItem = {
        id: `waq-${Date.now()}-${applicant.id}`,
        applicantId: applicant.id,
        registrationNumber: applicant.registrationNumber,
        recipientName: applicant.fullName,
        whatsapp: applicant.whatsapp,
        templateName,
        message: msg,
        status: 'Antrean',
        queuedAt: now
      };
      addedItems.push(qItem);
      store.applicants[idx] = {
        ...applicant,
        waSentStatus: 'Antrean',
        waLastTemplate: templateName,
        waLastError: undefined,
        updatedAt: now
      };
    }

    store.waQueue = [...addedItems, ...(store.waQueue || [])];
    appendAuditLog(store, {
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'WA_ENQUEUE',
      target: `${addedItems.length} penerima`,
      details: `Antrean template "${templateName}"`
    });
    saveStore(store);
    broadcastLiveSync('wa');
    broadcastLiveSync('applicants');

    res.status(201).json({
      addedCount: addedItems.length,
      queue: store.waQueue,
      applicants: store.applicants
    });
  });

  app.post('/api/admin/whatsapp/send-queue', async (req, res) => {
    const actor = requireStaffRole(req, res, ['admin_utama', 'verifikator', 'bendahara']);
    if (!actor) return;
    const store = loadStore();
    const cfg = store.whatsappConfig || DEFAULT_STORE.whatsappConfig;
    const token = process.env.WHATSAPP_API_TOKEN || cfg.apiToken || '';
    const mode = cfg.providerMode || 'manual_wa_me';
    const markManualSent = Boolean(req.body?.markManualSent);
    const targetIds: string[] | null = Array.isArray(req.body?.queueIds) ? req.body.queueIds : null;

    if (mode !== 'manual_wa_me' && !token) {
      return res.status(400).json({
        error: 'Bearer Token WhatsApp API Resmi belum diisi pada Pengaturan Gateway WhatsApp.'
      });
    }

    let sentCount = 0;
    let failedCount = 0;
    const now = new Date().toISOString();

    for (let i = 0; i < (store.waQueue || []).length; i++) {
      const item = store.waQueue[i];
      if (item.status !== 'Antrean') continue;
      if (targetIds && !targetIds.includes(item.id)) continue;

      let delivered = false;
      let errMsg = '';

      if (mode === 'manual_wa_me') {
        if (markManualSent) {
          delivered = true;
        } else {
          errMsg = 'Mode Manual aktif: Klik kirim per baris atau tandai selesai secara manual.';
        }
      } else {
        const resDispatch = await dispatchSingleWaItem(item, cfg);
        delivered = resDispatch.ok;
        errMsg = resDispatch.error || '';
      }

      if (delivered) {
        item.status = 'Sudah Dikirim';
        item.sentAt = now;
        item.error = undefined;
        sentCount++;
        const aIdx = (store.applicants || []).findIndex((a: any) => a.id === item.applicantId);
        if (aIdx !== -1) {
          store.applicants[aIdx].waSentStatus = 'Sudah Dikirim';
          store.applicants[aIdx].waSentAt = now;
          store.applicants[aIdx].waLastTemplate = item.templateName;
          store.applicants[aIdx].waLastError = undefined;
        }
      } else if (mode !== 'manual_wa_me') {
        item.status = 'Gagal';
        item.error = errMsg;
        failedCount++;
        const aIdx = (store.applicants || []).findIndex((a: any) => a.id === item.applicantId);
        if (aIdx !== -1) {
          store.applicants[aIdx].waSentStatus = 'Gagal';
          store.applicants[aIdx].waLastError = errMsg;
        }
      }
    }

    appendAuditLog(store, {
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'WA_PROCESS_QUEUE',
      target: `${sentCount} terkirim`,
      details: `Mode: ${mode}, Gagal: ${failedCount}`
    });
    saveStore(store);
    broadcastLiveSync('wa');
    broadcastLiveSync('applicants');
    res.json({
      sentCount,
      failedCount,
      queue: store.waQueue,
      applicants: store.applicants
    });
  });

  app.post('/api/admin/whatsapp/mark-sent/:applicantId', (req, res) => {
    const actor = requireStaffRole(req, res, ['admin_utama', 'verifikator', 'bendahara']);
    if (!actor) return;
    const store = loadStore();
    const { applicantId } = req.params;
    const nextStatus = req.body?.status || 'Sudah Dikirim';
    const templateName = req.body?.templateName || 'Pengumuman Kelulusan & BSI-VA';
    const queueItemId = req.body?.queueItemId;
    const now = new Date().toISOString();

    const aIdx = (store.applicants || []).findIndex((a: any) => a.id === applicantId);
    if (aIdx === -1) {
      return res.status(404).json({ error: 'Data santri tidak ditemukan.' });
    }
    store.applicants[aIdx] = {
      ...store.applicants[aIdx],
      waSentStatus: nextStatus,
      waSentAt: nextStatus === 'Sudah Dikirim' ? now : undefined,
      waLastTemplate: nextStatus === 'Sudah Dikirim' ? templateName : store.applicants[aIdx].waLastTemplate,
      waLastError: undefined,
      updatedAt: now
    };

    if (queueItemId) {
      store.waQueue = (store.waQueue || []).map((q: any) =>
        q.id === queueItemId
          ? { ...q, status: nextStatus === 'Sudah Dikirim' ? 'Sudah Dikirim' : 'Antrean', sentAt: now }
          : q
      );
    }

    appendAuditLog(store, {
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'WA_MARK_STATUS',
      target: store.applicants[aIdx].registrationNumber,
      details: `Status WA: ${nextStatus} (${templateName})`
    });
    saveStore(store);
    broadcastLiveSync('wa');
    broadcastLiveSync('applicants', { applicantId });
    res.json({
      applicant: store.applicants[aIdx],
      queue: store.waQueue
    });
  });

  app.delete('/api/admin/whatsapp/queue/:id', (req, res) => {
    if (!requireStaffRole(req, res, ['admin_utama', 'verifikator', 'bendahara'])) return;
    const store = loadStore();
    if (req.params.id === 'clear-completed') {
      store.waQueue = (store.waQueue || []).filter((q: any) => q.status === 'Antrean');
    } else {
      store.waQueue = (store.waQueue || []).filter((q: any) => q.id !== req.params.id);
    }
    saveStore(store);
    broadcastLiveSync('wa');
    res.json({ queue: store.waQueue });
  });

  // ============================================================================
  // 8D. KETAHANAN DATA & CADANGAN DATABASE (EXPORT / RESTORE ADMIN ONLY)
  // ============================================================================
  app.get('/api/admin/backup/meta', (req, res) => {
    if (!requireStaffRole(req, res, ['admin_utama', 'pimpinan'])) return;
    const store = loadStore();
    res.json({ persistenceMeta: getPersistenceMeta(store) });
  });

  app.get('/api/admin/backup/export', (req, res) => {
    if (!requireStaffRole(req, res, ['admin_utama', 'pimpinan'])) return;
    const store = loadStore();
    // Create an immediate rolling snapshot on disk before exporting
    createRollingSnapshotFile(store, true);
    const safeBackup = sanitizeStoreForRemoteSnapshot(store);
    const payload = {
      exportedAt: new Date().toISOString(),
      schemaVersion: STORE_SCHEMA_VERSION,
      institutionName: store.config?.institutionName || 'Pondok Pesantren Trubus Iman',
      data: safeBackup
    };
    const dateStamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="PSB_TrubusIman_Backup_${dateStamp}.json"`
    );
    res.json(payload);
  });

  app.post('/api/admin/backup/restore', (req, res) => {
    const actor = requireStaffRole(req, res, ['admin_utama']);
    if (!actor) return;
    const currentStore = loadStore();
    const mode = req.body?.mode === 'replace' ? 'replace' : 'merge';
    const rawBackup = req.body?.backup?.data || req.body?.backup;

    if (!rawBackup || typeof rawBackup !== 'object' || !rawBackup.config) {
      return res.status(400).json({
        error: 'Format file cadangan (.json) tidak valid atau tidak memuat data PSB.'
      });
    }

    // Always create a forensic pre-restore rolling backup on disk
    createRollingSnapshotFile(currentStore, true);

    let nextStore: any;
    let addedApplicants = 0;

    if (mode === 'replace') {
      const preservedToken = currentStore.whatsappConfig?.apiToken || '';
      const preservedStaff = currentStore.staffAccounts || [];
      nextStore = structuredClone(rawBackup);
      nextStore.staffAccounts = preservedStaff;
      nextStore.whatsappConfig = {
        ...DEFAULT_STORE.whatsappConfig,
        ...(rawBackup.whatsappConfig || {}),
        apiToken: rawBackup.whatsappConfig?.apiToken || preservedToken
      };
      addedApplicants = Array.isArray(nextStore.applicants) ? nextStore.applicants.length : 0;
    } else {
      nextStore = structuredClone(currentStore);
      const existingApplicants = Array.isArray(nextStore.applicants) ? nextStore.applicants : [];
      const existingIds = new Set(existingApplicants.map((a: any) => a.id));
      const existingRegNums = new Set(existingApplicants.map((a: any) => a.registrationNumber));

      const incomingApplicants = Array.isArray(rawBackup.applicants) ? rawBackup.applicants : [];
      for (const item of incomingApplicants) {
        if (!item?.id) continue;
        if (!existingIds.has(item.id) && !existingRegNums.has(item.registrationNumber)) {
          existingApplicants.push(item);
          existingIds.add(item.id);
          if (item.registrationNumber) existingRegNums.add(item.registrationNumber);
          addedApplicants++;
        }
      }
      nextStore.applicants = existingApplicants;

      const existingQueueIds = new Set((nextStore.waQueue || []).map((q: any) => q.id));
      const incomingQueue = Array.isArray(rawBackup.waQueue) ? rawBackup.waQueue : [];
      for (const q of incomingQueue) {
        if (q?.id && !existingQueueIds.has(q.id)) {
          nextStore.waQueue.push(q);
          existingQueueIds.add(q.id);
        }
      }

      const existingFileIds = new Set((nextStore.supabaseFiles || []).map((f: any) => f.id));
      const incomingFiles = Array.isArray(rawBackup.supabaseFiles) ? rawBackup.supabaseFiles : [];
      for (const f of incomingFiles) {
        if (f?.id && !existingFileIds.has(f.id)) {
          nextStore.supabaseFiles.push(f);
          existingFileIds.add(f.id);
        }
      }

      const existingVerIds = new Set((nextStore.versionHistory || []).map((v: any) => v.id));
      const incomingVers = Array.isArray(rawBackup.versionHistory) ? rawBackup.versionHistory : [];
      for (const v of incomingVers) {
        if (v?.id && !existingVerIds.has(v.id)) {
          nextStore.versionHistory.push(v);
          existingVerIds.add(v.id);
        }
      }
    }

    const { store: migrated } = migrateStoreAdditive(nextStore);
    appendVersionEntry(migrated, {
      id: `restore-${Date.now()}`,
      versionTag: computeNextPatchVersionTag(migrated.versionHistory),
      title: `Pemulihan Database Cadangan (${mode === 'replace' ? 'Penuh' : 'Gabung'})`,
      category: 'Keamanan & Data',
      summary:
        mode === 'replace'
          ? `Database dipulihkan penuh dari file backup JSON (${migrated.applicants?.length || 0} pendaftar).`
          : `Penggabungan database cadangan berhasil (${addedApplicants} pendaftar baru ditambahkan).`,
      changes: [
        `Mode Pemulihan: ${mode === 'replace' ? 'Pulihkan Penuh' : 'Gabungkan Data Baru'}`,
        `Total data santri setelah pemulihan: ${migrated.applicants?.length || 0}`
      ],
      source: 'auto_config',
      buildFingerprint: SERVER_BUILD_FINGERPRINT,
      recordedAt: new Date().toISOString(),
      recordedBy: actor.fullName
    });
    appendAuditLog(migrated, {
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'RESTORE_BACKUP',
      target: mode,
      details: `Pemulihan backup mode=${mode} (${migrated.applicants?.length || 0} pendaftar)`
    });
    saveStore(migrated, { forceSnapshot: true });
    broadcastLiveSync('all', { action: 'restore_backup', mode });

    res.json({
      success: true,
      mode,
      addedApplicants,
      config: migrated.config,
      applicants: migrated.applicants,
      waQueue: migrated.waQueue,
      persistenceMeta: getPersistenceMeta(migrated)
    });
  });

  // ============================================================================
  // 8E. VERSI WEB & LOG PEMBARUAN APLIKASI (ADMIN ONLY)
  // ============================================================================
  app.get('/api/admin/versions', (req, res) => {
    if (!requireStaffRole(req, res, ['admin_utama', 'pimpinan'])) return;
    const store = loadStore();
    const versions = Array.isArray(store.versionHistory) ? store.versionHistory : [];
    res.json({
      currentVersion: getCurrentWebVersion(versions),
      buildFingerprint: SERVER_BUILD_FINGERPRINT,
      schemaVersion: STORE_SCHEMA_VERSION,
      versions
    });
  });

  app.post('/api/admin/versions', (req, res) => {
    const actor = requireStaffRole(req, res, ['admin_utama']);
    if (!actor) return;
    const store = loadStore();
    const {
      versionTag,
      title,
      category = 'Pembaruan Fitur',
      summary,
      changes
    } = req.body || {};

    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'Judul catatan pembaruan wajib diisi.' });
    }

    const cleanChanges = Array.isArray(changes)
      ? changes.map((c: any) => String(c || '').trim()).filter(Boolean)
      : [];

    const entry = {
      id: `ver-${Date.now()}`,
      versionTag:
        versionTag && String(versionTag).trim()
          ? String(versionTag).trim()
          : computeNextPatchVersionTag(store.versionHistory),
      title: String(title).trim(),
      category: String(category || 'Pembaruan Fitur'),
      summary:
        summary && String(summary).trim()
          ? String(summary).trim()
          : String(title).trim(),
      changes: cleanChanges.length > 0 ? cleanChanges : [String(title).trim()],
      source: 'manual_admin',
      buildFingerprint: SERVER_BUILD_FINGERPRINT,
      recordedAt: new Date().toISOString(),
      recordedBy: actor.fullName
    };

    appendVersionEntry(store, entry);
    appendAuditLog(store, {
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'ADD_VERSION_LOG',
      target: entry.versionTag,
      details: entry.title
    });
    saveStore(store);
    broadcastLiveSync('versions');

    res.status(201).json({
      entry,
      currentVersion: getCurrentWebVersion(store.versionHistory),
      versions: store.versionHistory,
      persistenceMeta: getPersistenceMeta(store)
    });
  });

  app.delete('/api/admin/versions/:id', (req, res) => {
    const actor = requireStaffRole(req, res, ['admin_utama']);
    if (!actor) return;
    const store = loadStore();
    const list = Array.isArray(store.versionHistory) ? store.versionHistory : [];
    if (list.length <= 1) {
      return res.status(400).json({
        error: 'Minimal satu catatan versi harus tetap dipertahankan.'
      });
    }
    store.versionHistory = list.filter((v: any) => v.id !== req.params.id);
    appendAuditLog(store, {
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'DELETE_VERSION_LOG',
      target: req.params.id,
      details: 'Menghapus catatan versi web'
    });
    saveStore(store);
    broadcastLiveSync('versions');
    res.json({
      currentVersion: getCurrentWebVersion(store.versionHistory),
      versions: store.versionHistory
    });
  });

  // ============================================================================
  // 9. SUPABASE STORAGE & REPOSITORY ROUTES (Akun Admin: kaizura01@gmail.com)
  // ============================================================================
  app.post('/api/supabase/connect', async (req, res) => {
    const store = loadStore();
    const adminEmail = req.body?.adminEmail || SUPABASE_ADMIN_EMAIL;
    const bucketName = (req.body?.bucketName || DEFAULT_SUPABASE_BUCKET)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-');

    const bucketPath = path.resolve(SUPABASE_BUCKET_DIR, bucketName);
    if (!fs.existsSync(bucketPath)) {
      fs.mkdirSync(bucketPath, { recursive: true });
    }

    if (serverSupabase) {
      try {
        await serverSupabase.storage.createBucket(bucketName, { public: true });
      } catch {
        // Bucket may already exist
      }
    }

    store.config.driveConfig = {
      folderId: bucketName,
      folderName: bucketName,
      connectedAdminEmail: adminEmail,
      lastSyncedAt: new Date().toISOString()
    };
    saveStore(store);
    broadcastLiveSync('config');

    res.json({
      connected: true,
      adminEmail,
      bucketName
    });
  });

  app.post('/api/supabase/storage/upload', async (req, res) => {
    try {
      const store = loadStore();
      const {
        bucketName = DEFAULT_SUPABASE_BUCKET,
        fileName,
        mimeType = 'application/octet-stream',
        fileSize = 0,
        dataUrl
      } = req.body;

      if (!fileName || !dataUrl) {
        return res.status(400).json({ error: 'Nama berkas dan konten dataUrl wajib dikirim.' });
      }

      const cleanBucket = String(bucketName)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-_]/g, '-');
      const safeFileName = String(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');

      const bucketPath = path.resolve(SUPABASE_BUCKET_DIR, cleanBucket);
      if (!fs.existsSync(bucketPath)) {
        fs.mkdirSync(bucketPath, { recursive: true });
      }

      // Extract binary buffer from base64 dataUrl
      const parts = String(dataUrl).split(',');
      const base64Payload = parts.length > 1 ? parts[1] : parts[0];
      const buffer = Buffer.from(base64Payload, 'base64');

      const filePath = path.resolve(bucketPath, safeFileName);
      fs.writeFileSync(filePath, buffer);

      let publicUrl = `/api/supabase/storage/public/${encodeURIComponent(cleanBucket)}/${encodeURIComponent(safeFileName)}`;

      // Also upload to external Supabase project if configured via SUPABASE_URL
      if (serverSupabase) {
        try {
          const isJsonSnap =
            safeFileName.endsWith('.json') || mimeType.includes('application/json');
          const { error } = await serverSupabase.storage
            .from(cleanBucket)
            .upload(safeFileName, buffer, {
              contentType: mimeType,
              cacheControl: isJsonSnap ? '0' : '3600',
              upsert: true
            });
          if (!error) {
            const { data } = serverSupabase.storage.from(cleanBucket).getPublicUrl(safeFileName);
            if (data?.publicUrl) {
              publicUrl = data.publicUrl;
            }
          }
        } catch (sbErr) {
          console.warn('Supabase remote storage sync fallback to local bucket:', sbErr);
        }
      }

      const fileItem = {
        id: `${cleanBucket}/${safeFileName}`,
        name: safeFileName,
        bucketName: cleanBucket,
        adminEmail: SUPABASE_ADMIN_EMAIL,
        mimeType,
        webViewLink: publicUrl,
        createdTime: new Date().toISOString(),
        size: String(buffer.length || fileSize)
      };

      store.supabaseFiles = [
        fileItem,
        ...(store.supabaseFiles || []).filter(
          (f: any) => !(f.name === safeFileName && f.bucketName === cleanBucket)
        )
      ];
      saveStore(store);

      res.json(fileItem);
    } catch (err: any) {
      console.error('Supabase storage upload error:', err);
      res.status(500).json({ error: err.message || 'Gagal menyimpan berkas ke Supabase Storage.' });
    }
  });

  app.get('/api/supabase/storage/public/:bucket/:fileName', (req, res) => {
    const cleanBucket = String(req.params.bucket || DEFAULT_SUPABASE_BUCKET)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-');
    const safeFileName = String(req.params.fileName || '').replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = path.resolve(SUPABASE_BUCKET_DIR, cleanBucket, safeFileName);

    if (!fs.existsSync(filePath)) {
      return res.status(404).send('Berkas tidak ditemukan pada Bucket Supabase.');
    }

    const store = loadStore();
    const meta = (store.supabaseFiles || []).find(
      (f: any) => f.name === safeFileName && f.bucketName === cleanBucket
    );
    if (meta?.mimeType) {
      res.setHeader('Content-Type', meta.mimeType);
    }
    res.sendFile(filePath);
  });

  app.get('/api/supabase/storage/files', (req, res) => {
    const store = loadStore();
    const cleanBucket = String(req.query.bucket || DEFAULT_SUPABASE_BUCKET)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-');

    const files = (store.supabaseFiles || []).filter(
      (f: any) => !cleanBucket || f.bucketName === cleanBucket
    );
    res.json({
      adminEmail: SUPABASE_ADMIN_EMAIL,
      bucketName: cleanBucket,
      files
    });
  });

  app.get('/api/supabase/diagnose', async (req, res) => {
    if (!requireStaffRole(req, res, ['admin_utama'])) return;
    const bucketName = String(req.query.bucket || DEFAULT_SUPABASE_BUCKET)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-');

    const urlTrimmed = sbUrl.trim();
    const keyTrimmed = sbKey.trim();
    const hasUrl = Boolean(urlTrimmed);
    const urlValidFormat = Boolean(
      urlTrimmed && urlTrimmed.startsWith('https://') && !urlTrimmed.includes('your-project-id')
    );
    const hasKey = Boolean(keyTrimmed);
    const keyLooksValid = Boolean(
      keyTrimmed &&
        !keyTrimmed.includes('your-supabase') &&
        (keyTrimmed.startsWith('eyJ') || keyTrimmed.startsWith('sb_') || keyTrimmed.length > 30)
    );

    if (!serverSupabase || !urlValidFormat || !keyLooksValid) {
      const missingHints: string[] = [];
      if (!hasUrl || !urlValidFormat) {
        missingHints.push('SUPABASE_URL harus diisi URL proyek Supabase (https://xxxx.supabase.co)');
      }
      if (!hasKey || !keyLooksValid) {
        missingHints.push(
          'SUPABASE_SERVICE_ROLE_KEY atau VITE_SUPABASE_ANON_KEY belum diisi API Key Supabase yang valid (diawali eyJ... atau sb_...)'
        );
      }
      const errMsg =
        missingHints.join('; ') ||
        'Environment Variable SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY (atau SUPABASE_ANON_KEY) belum diatur di server/hosting.';
      return res.json({
        serverEnvConfigured: false,
        hasUrl,
        urlValidFormat,
        hasKey,
        keyLooksValid,
        hasServiceRoleKey: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
        bucketName,
        storageOk: false,
        tableOk: false,
        storageError: errMsg,
        tableError: errMsg
      });
    }

    const probePayload = { ok: true, checkedAt: new Date().toISOString() };
    let storageOk = false;
    let storageError: string | undefined;
    let tableOk = false;
    let tableError: string | undefined;

    try {
      const buffer = Buffer.from(JSON.stringify(probePayload), 'utf-8');
      let { error } = await serverSupabase.storage.from(bucketName).upload('_health.json', buffer, {
        contentType: 'application/json',
        cacheControl: '0',
        upsert: true
      });
      if (error && /bucket.*not.*found|not found/i.test(error.message || '')) {
        try {
          await serverSupabase.storage.createBucket(bucketName, { public: true });
          const retry = await serverSupabase.storage
            .from(bucketName)
            .upload('_health.json', buffer, {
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
      storageError = err?.message || 'Storage error';
    }

    try {
      const { error } = await serverSupabase.from('psb_sync_state').upsert(
        {
          id: '_health_probe',
          payload: probePayload,
          updated_at: probePayload.checkedAt
        },
        { onConflict: 'id' }
      );
      if (!error) tableOk = true;
      else tableError = error.message;
    } catch (err: any) {
      tableError = err?.message || 'Table error';
    }

    return res.json({
      serverEnvConfigured: true,
      hasUrl,
      urlValidFormat,
      hasKey,
      keyLooksValid,
      hasServiceRoleKey: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
      bucketName,
      storageOk,
      tableOk,
      storageError,
      tableError
    });
  });

  app.delete('/api/supabase/storage/files/:fileName', async (req, res) => {
    const store = loadStore();
    const cleanBucket = String(req.query.bucket || DEFAULT_SUPABASE_BUCKET)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-');
    const rawIdOrName = String(req.params.fileName || '');
    const safeFileName = rawIdOrName.split('/').pop()?.replace(/[^a-zA-Z0-9._-]/g, '_') || '';

    const filePath = path.resolve(SUPABASE_BUCKET_DIR, cleanBucket, safeFileName);
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // ignore
      }
    }

    if (serverSupabase && safeFileName) {
      try {
        await serverSupabase.storage.from(cleanBucket).remove([safeFileName]);
      } catch {
        // ignore
      }
    }

    store.supabaseFiles = (store.supabaseFiles || []).filter(
      (f: any) => f.id !== rawIdOrName && f.name !== safeFileName
    );
    saveStore(store);

    res.json({ success: true });
  });

  // Vite middleware in development, static files in production
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (ws) => {
    wsClients.add(ws);
    (ws as any).isAlive = true;

    ws.on('pong', () => {
      (ws as any).isAlive = true;
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw || '{}'));
        if (msg?.type === 'ping') {
          ws.send(
            JSON.stringify({
              type: 'pong',
              revision: liveRevision,
              serverTime: new Date().toISOString()
            })
          );
        }
      } catch {
        // ignore malformed frames
      }
    });

    ws.on('close', () => {
      wsClients.delete(ws);
    });
    ws.on('error', () => {
      wsClients.delete(ws);
    });

    try {
      ws.send(
        JSON.stringify({
          type: 'psb:hello',
          revision: liveRevision,
          updatedAt: lastLiveSyncAt,
          buildFingerprint: SERVER_BUILD_FINGERPRINT
        })
      );
    } catch {
      wsClients.delete(ws);
    }
  });

  const wsHeartbeatTimer = setInterval(() => {
    for (const client of wsClients) {
      if ((client as any).isAlive === false) {
        wsClients.delete(client);
        try {
          client.terminate();
        } catch {
          // ignore
        }
        continue;
      }
      (client as any).isAlive = false;
      try {
        client.ping();
      } catch {
        wsClients.delete(client);
      }
    }
  }, 25_000);
  wsHeartbeatTimer.unref?.();

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (reqUrl.pathname === '/ws/psb-live') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  const PORT = Number(process.env.PORT) || 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      `PSB Pondok Pesantren Trubus Iman (Live WS + Supabase: ${SUPABASE_ADMIN_EMAIL}) running on http://0.0.0.0:${PORT}`
    );
  });
}

startServer();
