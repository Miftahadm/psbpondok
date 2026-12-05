import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'psb-store.json');
const SUPABASE_BUCKET_DIR = path.resolve(DATA_DIR, 'supabase-bucket');

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '2011';
const SUPABASE_ADMIN_EMAIL = process.env.SUPABASE_ADMIN_EMAIL || 'kaizura01@gmail.com';
const DEFAULT_SUPABASE_BUCKET = process.env.SUPABASE_BUCKET_NAME || 'psb-trubus-iman-2027-2028';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const DEFAULT_CLASSES = [
  'I-A SD Putra',
  'I-B SD Putri',
  'VII-A SMP Putra',
  'VII-B SMP Putri',
  'X-A SMA Putra',
  'X-B SMA Putri'
];

// Optional external Supabase Client if SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY / SUPABASE_ANON_KEY are set
let serverSupabase: SupabaseClient | null = null;
const sbUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const sbKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  '';

if (sbUrl && sbKey && sbUrl.startsWith('http') && !sbUrl.includes('your-project-id')) {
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
    heroHeading: 'Pendaftaran Santri - Santriwati Baru 2027–2028',
    heroSubheading:
      'Isi formulir secara online, pantau proses pendaftaran, dan terima kabar langsung melalui E-mail / WhatsApp.',
    registrationOpenDate: '2026-11-16T00:00:00+08:00',
    registrationCloseDate: '2026-12-16T23:59:59+08:00',
    isRegistrationOpen: true,
    gallery: [
      {
        id: 'galeri-1',
        imageUrl:
          'https://images.unsplash.com/photo-1584551246679-0daf3d275d0f?auto=format&fit=crop&w=1000&q=80',
        description:
          'Masjid & Pusat Kegiatan Ibadah Santri - Santriwati Pondok Pesantren Trubus Iman'
      },
      {
        id: 'galeri-2',
        imageUrl:
          'https://images.unsplash.com/photo-1577896851231-70ef18881754?auto=format&fit=crop&w=1000&q=80',
        description:
          'Kegiatan Pembelajaran Tahfizhul Qur’an & Akademik Modern Berbasis Karakter'
      },
      {
        id: 'galeri-3',
        imageUrl:
          'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=1000&q=80',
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
          'Rapor Terakhir'
        ],
        variant: 'opening'
      },
      {
        id: 'close-announcement',
        badgeText: 'PENUTUPAN PENDAFTARAN',
        dateText: '16 Desember 2026',
        title: 'PENUTUPAN',
        content:
          'Tanggal penutupan pendaftaran 16 Desember 2026. Pastikan seluruh formulir dan berkas persyaratan telah diunggah dan terverifikasi sebelum batas waktu berakhir.',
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
      formSubtitle: "Pondok Pesantren Trubus Iman · Berfikir Modern, Berakhlak Al-Qur'an",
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
  teachers: [] as any[],
  classes: [...DEFAULT_CLASSES],
  activeStudents: [] as any[],
  attendance: [] as any[],
  schedules: [
    {
      id: 'sch-1',
      day: 'Senin',
      timeSlot: '07:30 - 09:00',
      subject: 'Tahfidzul Qur’an (Ziyadah)',
      className: 'VII-B SMP Putri',
      teacherName: 'Ustadzah Pengampu Tahfizh',
      room: 'Masjid Utama Sayap Putri'
    },
    {
      id: 'sch-2',
      day: 'Selasa',
      timeSlot: '09:15 - 10:45',
      subject: 'Bahasa Arab & Nahwu Shorof',
      className: 'VII-A SMP Putra',
      teacherName: 'Ustadz Pengampu Bahasa',
      room: 'Ruang Kelas 7A'
    }
  ] as any[],
  grades: [] as any[],
  tahfizhLogs: [] as any[],
  whatsappConfig: {
    providerMode: 'manual_wa_me',
    apiUrl: process.env.WHATSAPP_API_URL || '',
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
    senderName: 'Panitia PSB Trubus Iman',
    apiToken: ''
  },
  waQueue: [] as any[]
};

function loadStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_PATH)) {
      fs.writeFileSync(STORE_PATH, JSON.stringify(DEFAULT_STORE, null, 2), 'utf-8');
      return structuredClone(DEFAULT_STORE);
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    let needsSave = false;

    if (!parsed.config?.driveConfig?.connectedAdminEmail) {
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
      needsSave = true;
    }
    if (
      parsed.config?.institutionSubtitle === "Li Tahfizhil Qur'an & Pendidikan Islam Modern" ||
      !parsed.config?.institutionSubtitle
    ) {
      parsed.config.institutionSubtitle = "Berfikir Modern, Berakhlak Al-Qur'an";
      needsSave = true;
    }

    // Automatically upgrade timeline to include "3. Upload adm. PSB 300" if missing
    const hasAdmStage =
      Array.isArray(parsed.config?.timeline) &&
      parsed.config.timeline.some(
        (st: any) =>
          st.title?.toLowerCase().includes('adm. psb 300') ||
          st.title?.toLowerCase().includes('upload adm')
      );
    if (!hasAdmStage && parsed.config) {
      parsed.config.timeline = DEFAULT_STORE.config.timeline;
      needsSave = true;
    }

    if (
      !parsed.config?.socialLinks ||
      !parsed.config.socialLinks.tiktokUrl ||
      parsed.config.socialLinks.facebookUrl === 'https://facebook.com/trubusiman' ||
      parsed.config.socialLinks.instagramUrl === 'https://instagram.com/trubusiman' ||
      parsed.config.socialLinks.youtubeUrl === 'https://youtube.com/@trubusiman'
    ) {
      const prevSocial = parsed.config?.socialLinks || {};
      parsed.config.socialLinks = {
        ...DEFAULT_STORE.config.socialLinks,
        ...prevSocial,
        facebookUrl:
          !prevSocial.facebookUrl || prevSocial.facebookUrl === 'https://facebook.com/trubusiman'
            ? DEFAULT_STORE.config.socialLinks.facebookUrl
            : prevSocial.facebookUrl,
        facebookLabel:
          prevSocial.facebookLabel || DEFAULT_STORE.config.socialLinks.facebookLabel,
        instagramUrl:
          !prevSocial.instagramUrl || prevSocial.instagramUrl === 'https://instagram.com/trubusiman'
            ? DEFAULT_STORE.config.socialLinks.instagramUrl
            : prevSocial.instagramUrl,
        instagramLabel:
          prevSocial.instagramLabel || DEFAULT_STORE.config.socialLinks.instagramLabel,
        youtubeUrl:
          !prevSocial.youtubeUrl || prevSocial.youtubeUrl === 'https://youtube.com/@trubusiman'
            ? DEFAULT_STORE.config.socialLinks.youtubeUrl
            : prevSocial.youtubeUrl,
        youtubeLabel:
          prevSocial.youtubeLabel || DEFAULT_STORE.config.socialLinks.youtubeLabel,
        tiktokUrl: prevSocial.tiktokUrl || DEFAULT_STORE.config.socialLinks.tiktokUrl,
        tiktokLabel: prevSocial.tiktokLabel || DEFAULT_STORE.config.socialLinks.tiktokLabel,
        showTiktok: prevSocial.showTiktok !== undefined ? prevSocial.showTiktok : true
      };
      needsSave = true;
    }
    if (!parsed.config?.formConfig) {
      parsed.config.formConfig = DEFAULT_STORE.config.formConfig;
      needsSave = true;
    }
    if (!Array.isArray(parsed.config?.infoLinks)) {
      parsed.config.infoLinks = [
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
      ];
      needsSave = true;
    }
    if (!Array.isArray(parsed.config?.gallery)) {
      parsed.config.gallery = DEFAULT_STORE.config.gallery;
      needsSave = true;
    }
    if (Array.isArray(parsed.applicants)) {
      parsed.applicants = parsed.applicants.map((a: any, idx: number) => {
        const nextApp = {
          ...a,
          bsiVaNumber: a.bsiVaNumber || `90012027${String(idx + 1).padStart(4, '0')}`
        };
        if (nextApp.registrationNumber === 'PSB-TI-2027-0002' && !nextApp.examQueueNumber) {
          nextApp.examQueueNumber = 'TES-2027-001';
          nextApp.paymentProofUrl =
            'https://trubusiman.sch.id/wp-content/uploads/2023/02/Desain-tanpa-judul.png';
          nextApp.isPaymentVerified = true;
          nextApp.currentStage = 4;
          if (!(nextApp.documents || []).some((d: any) => d.docType === 'bukti_transfer_adm')) {
            nextApp.documents = [
              ...(nextApp.documents || []),
              {
                docType: 'bukti_transfer_adm',
                label: 'Bukti Transfer Adm. PSB Rp 300.000 (BSI 7177124359)',
                fileName: 'Bukti_Transfer_BSI_300rb_Aisyah.jpg',
                fileSize: 195000,
                mimeType: 'image/jpeg',
                uploadedAt: '2026-11-29T10:05:00.000Z'
              }
            ];
          }
          needsSave = true;
        }
        return nextApp;
      });
    }
    if (!Array.isArray(parsed.supabaseFiles)) {
      parsed.supabaseFiles = [];
    }
    if (!Array.isArray(parsed.teachers)) {
      parsed.teachers = [];
      needsSave = true;
    }
    if (!Array.isArray(parsed.classes) || parsed.classes.length === 0) {
      parsed.classes = [...DEFAULT_CLASSES];
      needsSave = true;
    }
    if (!Array.isArray(parsed.activeStudents)) {
      parsed.activeStudents = [];
      needsSave = true;
    }
    if (!Array.isArray(parsed.attendance)) {
      parsed.attendance = [];
      needsSave = true;
    }
    if (!Array.isArray(parsed.schedules)) {
      parsed.schedules = DEFAULT_STORE.schedules;
      needsSave = true;
    }
    if (!Array.isArray(parsed.grades)) {
      parsed.grades = [];
      needsSave = true;
    }
    if (!Array.isArray(parsed.tahfizhLogs)) {
      parsed.tahfizhLogs = [];
      needsSave = true;
    }
    if (!parsed.whatsappConfig) {
      parsed.whatsappConfig = { ...DEFAULT_STORE.whatsappConfig };
      needsSave = true;
    }
    if (!Array.isArray(parsed.waQueue)) {
      parsed.waQueue = [];
      needsSave = true;
    }
    // Auto-sync any 'Lulus Seleksi' applicant into activeStudents on load
    if (Array.isArray(parsed.applicants)) {
      for (const applicant of parsed.applicants) {
        if (applicant.graduationStatus === 'Lulus Seleksi') {
          const synced = syncGraduatedApplicantToMaster(parsed, applicant);
          if (synced) needsSave = true;
        }
      }
    }
    if (needsSave) {
      saveStore(parsed);
    }
    return parsed;
  } catch (err) {
    console.error('Failed to read store, using default:', err);
    return structuredClone(DEFAULT_STORE);
  }
}

function saveStore(store: any) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to write store:', err);
  }
}

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

interface AuthSessionPayload {
  role: 'admin' | 'teacher';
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
    if (verified) return verified;
  }
  const pin = req.headers['x-admin-password'] || req.body?.adminPassword;
  if (pin !== undefined && String(pin) === ADMIN_PASSWORD) {
    return {
      role: 'admin',
      userId: 'admin',
      username: 'admin',
      fullName: 'Administrator PSB',
      exp: Date.now() + 3600_000
    };
  }
  return null;
}

function verifyAdminHeader(req: express.Request): boolean {
  const session = parseAuthSession(req);
  return session?.role === 'admin';
}

function verifyStaffSession(req: express.Request): AuthSessionPayload | null {
  const session = parseAuthSession(req);
  if (session && (session.role === 'admin' || session.role === 'teacher')) {
    return session;
  }
  return null;
}

function resolveDefaultClassForApplicant(applicant: any): string {
  const levelUpper = String(applicant?.level || '').toUpperCase();
  const gender = applicant?.gender === 'Putri' ? 'Putri' : 'Putra';
  if (levelUpper.includes('SD')) {
    return gender === 'Putri' ? 'I-B SD Putri' : 'I-A SD Putra';
  }
  if (levelUpper.includes('SMA') || levelUpper.includes('MA')) {
    return gender === 'Putri' ? 'X-B SMA Putri' : 'X-A SMA Putra';
  }
  return gender === 'Putri' ? 'VII-B SMP Putri' : 'VII-A SMP Putra';
}

function syncGraduatedApplicantToMaster(store: any, applicant: any): boolean {
  if (!applicant || applicant.graduationStatus !== 'Lulus Seleksi') return false;
  if (!Array.isArray(store.activeStudents)) {
    store.activeStudents = [];
  }
  const existingIdx = store.activeStudents.findIndex(
    (s: any) =>
      s.applicantId === applicant.id ||
      s.registrationNumber === applicant.registrationNumber
  );
  const fotoDoc = (applicant.documents || []).find((d: any) => d.docType === 'foto');
  const photoUrl = fotoDoc?.driveWebViewLink || fotoDoc?.localDataUrl || '';
  const now = new Date().toISOString();

  if (existingIdx !== -1) {
    const prev = store.activeStudents[existingIdx];
    const updated = {
      ...prev,
      fullName: applicant.fullName,
      gender: applicant.gender || prev.gender,
      level: applicant.level || prev.level,
      parentName: applicant.parentName || prev.parentName,
      whatsapp: applicant.whatsapp || prev.whatsapp,
      photoUrl: photoUrl || prev.photoUrl,
      updatedAt: now
    };
    const changed =
      prev.fullName !== updated.fullName ||
      prev.whatsapp !== updated.whatsapp ||
      prev.photoUrl !== updated.photoUrl;
    store.activeStudents[existingIdx] = updated;
    return changed;
  }

  const nextSeq = String(store.activeStudents.length + 1).padStart(3, '0');
  const className = resolveDefaultClassForApplicant(applicant);
  const gender = applicant.gender === 'Putri' ? 'Putri' : 'Putra';
  store.activeStudents.unshift({
    id: `induk-${applicant.id}`,
    applicantId: applicant.id,
    nis: `TI-2027-${nextSeq}`,
    registrationNumber: applicant.registrationNumber,
    fullName: applicant.fullName,
    gender,
    level: applicant.level || 'SMP / MTs',
    className,
    dormitoryRoom: gender === 'Putri' ? 'Asrama Khadijah 1' : 'Asrama Al-Fatih 1',
    halaqahName: gender === 'Putri' ? 'Halaqah Maryam' : 'Halaqah Zaid bin Tsabit',
    parentName: applicant.parentName || '-',
    whatsapp: applicant.whatsapp || '-',
    photoUrl,
    status: 'Aktif',
    enrolledAt: now,
    updatedAt: now
  });
  return true;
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
      `• Jadwal : 24 – 26 Desember 2026 (08.00 WITA)`,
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
    `Silakan konfirmasi daftar ulang melalui Panitia PSB (${config?.contact?.whatsapp || '085645375707'}).`,
    `Wassalamu'alaikum Warahmatullahi Wabarakatuh.`
  ].join('\n');
}

function getPublicRegistrationWindowError(config: any): string | null {
  if (!config?.isRegistrationOpen) {
    return 'Pendaftaran Berakhir. Penginputan data oleh publik ditutup (hanya Admin yang dapat mengelola data).';
  }
  const nowMs = Date.now();
  const openMs = config.registrationOpenDate
    ? new Date(config.registrationOpenDate).getTime()
    : NaN;
  const closeMs = config.registrationCloseDate
    ? new Date(config.registrationCloseDate).getTime()
    : NaN;

  if (!isNaN(openMs) && nowMs < openMs) {
    return 'Waktu mulai pendaftaran belum tiba. Aplikasi saat ini hanya dapat dilihat oleh publik dan belum dapat menerima input data (kecuali Admin).';
  }
  if (!isNaN(closeMs) && nowMs >= closeMs) {
    return 'Pendaftaran Berakhir. Waktu pendaftaran telah selesai sehingga publik tidak dapat lagi menginput atau mengubah data (kecuali Admin).';
  }
  return null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // 1. Get synchronized PSB configuration & server time
  app.get('/api/config', (_req, res) => {
    const store = loadStore();
    res.json({
      config: store.config,
      serverTime: new Date().toISOString(),
      totalApplicants: store.applicants.length
    });
  });

  // 2. Verify hidden Logo-Click Admin Password ('2011')
  app.post('/api/admin/verify', (req, res) => {
    const { password } = req.body;
    if (String(password) === ADMIN_PASSWORD) {
      const token = signSessionToken({
        role: 'admin',
        userId: 'admin',
        username: 'admin',
        fullName: 'Administrator Panitia PSB'
      });
      return res.json({
        authenticated: true,
        role: 'admin',
        token,
        message: 'Akses Administrator PSB Trubus Iman berhasil dibuka.'
      });
    }
    return res.status(401).json({
      authenticated: false,
      error: 'Kode otorisasi salah. Akses ditolak.'
    });
  });

  // ============================================================================
  // 2B. TEACHER AUTHENTICATION & ADMIN TEACHER ACCOUNT MANAGEMENT
  // ============================================================================
  app.get('/api/teacher/status', (_req, res) => {
    const store = loadStore();
    res.json({
      hasTeachers: Array.isArray(store.teachers) && store.teachers.length > 0
    });
  });

  app.post('/api/teacher/bootstrap', (req, res) => {
    const store = loadStore();
    if (Array.isArray(store.teachers) && store.teachers.length > 0) {
      return res.status(403).json({
        error: 'Akun guru sudah diaktivasi. Hubungi Admin Panitia PSB untuk mendaftarkan guru baru.'
      });
    }
    const { username, password, fullName, subjectSpecialty, homeroomClass } = req.body || {};
    const cleanUser = String(username || '').trim().toLowerCase();
    const cleanName = String(fullName || '').trim();
    if (!cleanUser || !password || String(password).length < 6 || !cleanName) {
      return res.status(400).json({
        error: 'Username, Nama Lengkap, dan Password (minimal 6 karakter) wajib diisi.'
      });
    }
    const newTeacher = {
      id: `teacher-${Date.now()}`,
      username: cleanUser,
      fullName: cleanName,
      subjectSpecialty: String(subjectSpecialty || 'Tahfizh & Akademik').trim(),
      homeroomClass: String(homeroomClass || '').trim(),
      passwordHash: hashPasswordScrypt(String(password)),
      createdAt: new Date().toISOString()
    };
    store.teachers = [newTeacher];
    saveStore(store);

    const token = signSessionToken({
      role: 'teacher',
      userId: newTeacher.id,
      username: newTeacher.username,
      fullName: newTeacher.fullName
    });
    const { passwordHash: _omit, ...publicTeacher } = newTeacher;
    return res.status(201).json({
      authenticated: true,
      role: 'teacher',
      token,
      teacher: publicTeacher
    });
  });

  app.post('/api/teacher/login', (req, res) => {
    const store = loadStore();
    const cleanUser = String(req.body?.username || '').trim().toLowerCase();
    const rawPass = String(req.body?.password || '');
    if (!cleanUser || !rawPass) {
      return res.status(400).json({ error: 'Username dan password guru wajib diisi.' });
    }
    const teacher = (store.teachers || []).find(
      (t: any) => String(t.username || '').toLowerCase() === cleanUser
    );
    if (!teacher || !verifyPasswordScrypt(rawPass, teacher.passwordHash)) {
      return res.status(401).json({ error: 'Username atau password guru tidak valid.' });
    }
    const token = signSessionToken({
      role: 'teacher',
      userId: teacher.id,
      username: teacher.username,
      fullName: teacher.fullName
    });
    const { passwordHash: _omit, ...publicTeacher } = teacher;
    return res.json({
      authenticated: true,
      role: 'teacher',
      token,
      teacher: publicTeacher
    });
  });

  app.get('/api/admin/teachers', (req, res) => {
    if (!verifyAdminHeader(req)) {
      return res.status(403).json({ error: 'Akses ditolak: Hanya Admin PSB yang dapat mengelola akun guru.' });
    }
    const store = loadStore();
    const safeTeachers = (store.teachers || []).map(({ passwordHash: _omit, ...rest }: any) => rest);
    res.json({ teachers: safeTeachers });
  });

  app.post('/api/admin/teachers', (req, res) => {
    if (!verifyAdminHeader(req)) {
      return res.status(403).json({ error: 'Akses ditolak: Hanya Admin PSB yang dapat menambah/ubah guru.' });
    }
    const store = loadStore();
    const { id, username, password, fullName, subjectSpecialty, homeroomClass } = req.body || {};
    const cleanUser = String(username || '').trim().toLowerCase();
    const cleanName = String(fullName || '').trim();
    if (!cleanUser || !cleanName) {
      return res.status(400).json({ error: 'Username dan Nama Lengkap Guru wajib diisi.' });
    }
    const existingIdx = (store.teachers || []).findIndex(
      (t: any) => t.id === id || t.username === cleanUser
    );
    if (existingIdx !== -1) {
      const existing = store.teachers[existingIdx];
      if (password && String(password).length < 6) {
        return res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
      }
      store.teachers[existingIdx] = {
        ...existing,
        username: cleanUser,
        fullName: cleanName,
        subjectSpecialty: String(subjectSpecialty || existing.subjectSpecialty || 'Tahfizh & Akademik').trim(),
        homeroomClass: String(homeroomClass ?? existing.homeroomClass ?? '').trim(),
        passwordHash: password ? hashPasswordScrypt(String(password)) : existing.passwordHash
      };
      saveStore(store);
      const { passwordHash: _omit, ...safeTeacher } = store.teachers[existingIdx];
      return res.json({ teacher: safeTeacher });
    }

    if (!password || String(password).length < 6) {
      return res.status(400).json({ error: 'Password awal guru minimal 6 karakter.' });
    }
    const created = {
      id: `teacher-${Date.now()}`,
      username: cleanUser,
      fullName: cleanName,
      subjectSpecialty: String(subjectSpecialty || 'Tahfizh & Akademik').trim(),
      homeroomClass: String(homeroomClass || '').trim(),
      passwordHash: hashPasswordScrypt(String(password)),
      createdAt: new Date().toISOString()
    };
    store.teachers = [created, ...(store.teachers || [])];
    saveStore(store);
    const { passwordHash: _omit, ...safeTeacher } = created;
    res.status(201).json({ teacher: safeTeacher });
  });

  app.delete('/api/admin/teachers/:id', (req, res) => {
    if (!verifyAdminHeader(req)) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const store = loadStore();
    store.teachers = (store.teachers || []).filter((t: any) => t.id !== req.params.id);
    saveStore(store);
    res.json({ success: true });
  });

  // 3. Update PSB Configuration (Protected by Password '2011')
  app.put('/api/admin/config', (req, res) => {
    if (!verifyAdminHeader(req)) {
      return res.status(403).json({ error: 'Akses ditolak: Password Admin (2011) tidak valid.' });
    }
    const store = loadStore();
    const { config } = req.body;
    if (!config) {
      return res.status(400).json({ error: 'Payload konfigurasi tidak ditemukan.' });
    }
    store.config = {
      ...store.config,
      ...config
    };
    saveStore(store);
    res.json({
      config: store.config,
      serverTime: new Date().toISOString()
    });
  });

  // 4. Get all applicants for Admin Panel (Protected by Password '2011')
  app.get('/api/admin/applicants', (req, res) => {
    if (!verifyAdminHeader(req)) {
      return res.status(403).json({ error: 'Akses ditolak: Password Admin (2011) tidak valid.' });
    }
    const store = loadStore();
    res.json({ applicants: store.applicants });
  });

  // 5. Public lookup for "Cek PSB" and "Edit Formulir"
  app.get('/api/applicants/lookup', (req, res) => {
    const query = String(req.query.q || '').trim().toLowerCase();
    if (!query) {
      return res.status(400).json({ error: 'Masukkan Nomor Pendaftaran, NIK, atau Nomor WhatsApp.' });
    }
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
  app.post('/api/applicants', (req, res) => {
    const store = loadStore();
    const isAdmin = verifyAdminHeader(req);
    if (!isAdmin) {
      const windowError = getPublicRegistrationWindowError(store.config);
      if (windowError) {
        return res.status(403).json({ error: windowError });
      }
    }
    const payload = req.body;
    if (!payload.fullName || !payload.nik || !payload.whatsapp) {
      return res.status(400).json({ error: 'Nama Lengkap, NIK, dan Nomor WhatsApp wajib diisi.' });
    }

    const nextIndex = store.applicants.length + 1;
    const padded = String(nextIndex).padStart(4, '0');
    const registrationNumber = `PSB-TI-2027-${padded}`;
    const now = new Date().toISOString();

    const hasTransferDoc =
      Boolean(payload.paymentProofUrl) ||
      (Array.isArray(payload.documents) &&
        payload.documents.some((d: any) => d.docType === 'bukti_transfer_adm'));
    const countWithQueue = store.applicants.filter(
      (a: any) =>
        Boolean(a.examQueueNumber) ||
        Boolean(a.paymentProofUrl) ||
        (a.documents || []).some((d: any) => d.docType === 'bukti_transfer_adm')
    ).length;
    const autoQueueNumber =
      payload.examQueueNumber ||
      (hasTransferDoc ? `TES-2027-${String(countWithQueue + 1).padStart(3, '0')}` : undefined);
    const transferDoc = (payload.documents || []).find(
      (d: any) => d.docType === 'bukti_transfer_adm'
    );

    const newApplicant = {
      id: `santri-${Date.now()}`,
      registrationNumber,
      fullName: payload.fullName,
      nik: payload.nik,
      nisn: payload.nisn || '-',
      gender: payload.gender || 'Putra',
      level: payload.level || 'SMP / MTs',
      birthPlace: payload.birthPlace || '',
      birthDate: payload.birthDate || '',
      parentName: payload.parentName || '',
      whatsapp: payload.whatsapp,
      email: payload.email || '',
      address: payload.address || '',
      previousSchool: payload.previousSchool || '',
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
      driveDossierFileId: payload.driveDossierFileId || '',
      driveDossierLink: payload.driveDossierLink || '',
      waSentStatus: 'Belum Dikirim',
      createdAt: now,
      updatedAt: now
    };

    store.applicants.unshift(newApplicant);
    if (newApplicant.graduationStatus === 'Lulus Seleksi') {
      syncGraduatedApplicantToMaster(store, newApplicant);
    }
    saveStore(store);

    res.status(201).json({
      applicant: newApplicant,
      message: `Pendaftaran berhasil! Nomor Pendaftaran Anda adalah ${registrationNumber}`
    });
  });

  // 7. Update existing Santri Applicant ("Edit Formulir", "adm. PSB 300" Upload in Cek Status PSB, or Admin Stage Update)
  app.put('/api/applicants/:id', (req, res) => {
    const store = loadStore();
    const isAdmin = verifyAdminHeader(req);
    if (!isAdmin) {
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
    const updates = req.body;

    const mergedDocs = Array.isArray(updates.documents) ? updates.documents : existing.documents;
    const transferDoc = (mergedDocs || []).find((d: any) => d.docType === 'bukti_transfer_adm');
    const hasTransfer =
      Boolean(updates.paymentProofUrl) ||
      Boolean(existing.paymentProofUrl) ||
      Boolean(transferDoc);

    const countWithQueue = store.applicants.filter(
      (a: any) =>
        Boolean(a.examQueueNumber) ||
        Boolean(a.paymentProofUrl) ||
        (a.documents || []).some((d: any) => d.docType === 'bukti_transfer_adm')
    ).length;

    const resolvedQueueNumber =
      updates.examQueueNumber ??
      existing.examQueueNumber ??
      (hasTransfer ? `TES-2027-${String(countWithQueue + 1).padStart(3, '0')}` : undefined);

    const prevStage = Number(existing.currentStage) || 1;
    const nextStage =
      isAdmin && updates.currentStage
        ? Number(updates.currentStage)
        : hasTransfer && prevStage < 3
        ? 3
        : prevStage;

    const nextIsPaymentVerified =
      isAdmin && updates.isPaymentVerified !== undefined
        ? Boolean(updates.isPaymentVerified)
        : isAdmin && updates.currentStage !== undefined
        ? Number(updates.currentStage) >= 4
        : Boolean(existing.isPaymentVerified);

    const updatedApplicant = {
      ...existing,
      fullName: updates.fullName ?? existing.fullName,
      nik: updates.nik ?? existing.nik,
      nisn: updates.nisn ?? existing.nisn,
      gender: updates.gender ?? existing.gender,
      level: updates.level ?? existing.level,
      birthPlace: updates.birthPlace ?? existing.birthPlace,
      birthDate: updates.birthDate ?? existing.birthDate,
      parentName: updates.parentName ?? existing.parentName,
      whatsapp: updates.whatsapp ?? existing.whatsapp,
      email: updates.email ?? existing.email,
      address: updates.address ?? existing.address,
      previousSchool: updates.previousSchool ?? existing.previousSchool,
      bsiVaNumber: updates.bsiVaNumber ?? existing.bsiVaNumber,
      examQueueNumber: resolvedQueueNumber,
      paymentProofUrl:
        updates.paymentProofUrl ??
        transferDoc?.driveWebViewLink ??
        transferDoc?.localDataUrl ??
        existing.paymentProofUrl,
      isPaymentVerified: nextIsPaymentVerified,
      waSentStatus:
        isAdmin && updates.waSentStatus !== undefined
          ? updates.waSentStatus
          : existing.waSentStatus || 'Belum Dikirim',
      waSentAt: isAdmin && updates.waSentAt !== undefined ? updates.waSentAt : existing.waSentAt,
      waLastTemplate:
        isAdmin && updates.waLastTemplate !== undefined
          ? updates.waLastTemplate
          : existing.waLastTemplate,
      waLastError:
        isAdmin && updates.waLastError !== undefined ? updates.waLastError : existing.waLastError,
      documents: mergedDocs,
      driveDossierFileId: updates.driveDossierFileId ?? existing.driveDossierFileId,
      driveDossierLink: updates.driveDossierLink ?? existing.driveDossierLink,
      currentStage: nextStage,
      verificationStatus:
        isAdmin && updates.verificationStatus
          ? updates.verificationStatus
          : existing.verificationStatus,
      examScore:
        isAdmin && updates.examScore !== undefined ? Number(updates.examScore) : existing.examScore,
      graduationStatus:
        isAdmin && updates.graduationStatus ? updates.graduationStatus : existing.graduationStatus,
      updatedAt: new Date().toISOString()
    };

    store.applicants[idx] = updatedApplicant;
    // Auto-sync into Data Induk Santri Aktif when status becomes "Lulus Seleksi"
    if (updatedApplicant.graduationStatus === 'Lulus Seleksi') {
      syncGraduatedApplicantToMaster(store, updatedApplicant);
    }
    saveStore(store);

    res.json({
      applicant: updatedApplicant,
      message: 'Data calon santri berhasil diperbarui.'
    });
  });

  // 8. Delete applicant (Admin only)
  app.delete('/api/admin/applicants/:id', (req, res) => {
    if (!verifyAdminHeader(req)) {
      return res.status(403).json({ error: 'Akses ditolak: Password Admin (2011) tidak valid.' });
    }
    const store = loadStore();
    const { id } = req.params;
    store.applicants = store.applicants.filter((a: any) => a.id !== id);
    saveStore(store);
    res.json({ success: true });
  });

  // ============================================================================
  // 8B. INTEGRASI DATA INDUK SANTRI & MODUL AKADEMIK KHUSUS GURU (ADMIN OR TEACHER)
  // ============================================================================
  app.get('/api/academic/overview', (req, res) => {
    const session = verifyStaffSession(req);
    if (!session) {
      return res.status(403).json({ error: 'Otorisasi Guru atau Admin diperlukan untuk mengakses modul akademik.' });
    }
    const store = loadStore();
    let changed = false;
    for (const appItem of store.applicants || []) {
      if (appItem.graduationStatus === 'Lulus Seleksi') {
        if (syncGraduatedApplicantToMaster(store, appItem)) changed = true;
      }
    }
    if (changed) saveStore(store);

    res.json({
      students: store.activeStudents || [],
      attendance: store.attendance || [],
      schedules: store.schedules || [],
      grades: store.grades || [],
      tahfizhLogs: store.tahfizhLogs || [],
      classes: store.classes || DEFAULT_CLASSES
    });
  });

  app.post('/api/academic/sync-graduates', (req, res) => {
    const session = verifyStaffSession(req);
    if (!session) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const store = loadStore();
    let syncedCount = 0;
    for (const appItem of store.applicants || []) {
      if (appItem.graduationStatus === 'Lulus Seleksi') {
        if (syncGraduatedApplicantToMaster(store, appItem)) {
          syncedCount++;
        }
      }
    }
    saveStore(store);
    res.json({
      syncedCount,
      students: store.activeStudents || []
    });
  });

  app.put('/api/academic/students/:id', (req, res) => {
    const session = verifyStaffSession(req);
    if (!session) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const store = loadStore();
    const idx = (store.activeStudents || []).findIndex((s: any) => s.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Data induk santri tidak ditemukan.' });
    }
    const prev = store.activeStudents[idx];
    const updates = req.body || {};
    const updated = {
      ...prev,
      className: updates.className ?? prev.className,
      dormitoryRoom: updates.dormitoryRoom ?? prev.dormitoryRoom,
      halaqahName: updates.halaqahName ?? prev.halaqahName,
      status: updates.status ?? prev.status,
      nis: updates.nis ?? prev.nis,
      updatedAt: new Date().toISOString()
    };
    if (updated.className && !store.classes.includes(updated.className)) {
      store.classes.push(updated.className);
    }
    store.activeStudents[idx] = updated;
    saveStore(store);
    res.json({ student: updated });
  });

  app.post('/api/academic/attendance', (req, res) => {
    const session = verifyStaffSession(req);
    if (!session) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const store = loadStore();
    const records = Array.isArray(req.body?.records) ? req.body.records : [];
    const now = new Date().toISOString();

    for (const rec of records) {
      if (!rec.date || !rec.sessionName || !rec.studentId || !rec.status) continue;
      const existingIdx = (store.attendance || []).findIndex(
        (a: any) =>
          a.date === rec.date &&
          a.sessionName === rec.sessionName &&
          a.studentId === rec.studentId
      );
      const nextRec = {
        id: existingIdx !== -1 ? store.attendance[existingIdx].id : `att-${Date.now()}-${rec.studentId}`,
        date: String(rec.date),
        sessionName: rec.sessionName,
        className: String(rec.className || ''),
        studentId: String(rec.studentId),
        studentName: String(rec.studentName || ''),
        status: rec.status,
        notes: String(rec.notes || ''),
        recordedBy: session.fullName,
        updatedAt: now
      };
      if (existingIdx !== -1) {
        store.attendance[existingIdx] = nextRec;
      } else {
        store.attendance.unshift(nextRec);
      }
    }
    saveStore(store);
    res.json({ attendance: store.attendance });
  });

  app.post('/api/academic/schedules', (req, res) => {
    const session = verifyStaffSession(req);
    if (!session) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const store = loadStore();
    const { id, day, timeSlot, subject, className, teacherName, room } = req.body || {};
    if (!day || !timeSlot || !subject || !className) {
      return res.status(400).json({ error: 'Hari, Jam, Mata Pelajaran, dan Kelas wajib diisi.' });
    }
    const item = {
      id: id || `sch-${Date.now()}`,
      day,
      timeSlot: String(timeSlot).trim(),
      subject: String(subject).trim(),
      className: String(className).trim(),
      teacherId: session.userId,
      teacherName: String(teacherName || session.fullName).trim(),
      room: String(room || 'Ruang Kelas').trim()
    };
    const existingIdx = (store.schedules || []).findIndex((s: any) => s.id === item.id);
    if (existingIdx !== -1) {
      store.schedules[existingIdx] = item;
    } else {
      store.schedules.unshift(item);
    }
    saveStore(store);
    res.json({ schedule: item, schedules: store.schedules });
  });

  app.delete('/api/academic/schedules/:id', (req, res) => {
    const session = verifyStaffSession(req);
    if (!session) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const store = loadStore();
    store.schedules = (store.schedules || []).filter((s: any) => s.id !== req.params.id);
    saveStore(store);
    res.json({ success: true });
  });

  app.post('/api/academic/grades', (req, res) => {
    const session = verifyStaffSession(req);
    if (!session) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const store = loadStore();
    const { semester, studentId, studentName, className, subject, taskScore, midtermScore, finalScore, teacherNotes } =
      req.body || {};
    if (!semester || !studentId || !subject) {
      return res.status(400).json({ error: 'Semester, Santri, dan Mata Pelajaran wajib diisi.' });
    }
    const t = Math.max(0, Math.min(100, Number(taskScore) || 0));
    const m = Math.max(0, Math.min(100, Number(midtermScore) || 0));
    const f = Math.max(0, Math.min(100, Number(finalScore) || 0));
    const avg = Number(((t * 0.3 + m * 0.3 + f * 0.4)).toFixed(1));
    const predicate = avg >= 90 ? 'A' : avg >= 80 ? 'B' : avg >= 70 ? 'C' : 'D';

    const existingIdx = (store.grades || []).findIndex(
      (g: any) =>
        g.semester === semester &&
        g.studentId === studentId &&
        g.subject.toLowerCase() === String(subject).trim().toLowerCase()
    );
    const record = {
      id: existingIdx !== -1 ? store.grades[existingIdx].id : `grd-${Date.now()}-${studentId}`,
      semester: String(semester),
      studentId: String(studentId),
      studentName: String(studentName || ''),
      className: String(className || ''),
      subject: String(subject).trim(),
      taskScore: t,
      midtermScore: m,
      finalScore: f,
      averageScore: avg,
      predicate,
      teacherNotes: String(teacherNotes || '').trim(),
      recordedBy: session.fullName,
      updatedAt: new Date().toISOString()
    };
    if (existingIdx !== -1) {
      store.grades[existingIdx] = record;
    } else {
      store.grades.unshift(record);
    }
    saveStore(store);
    res.json({ grade: record, grades: store.grades });
  });

  app.post('/api/academic/tahfizh', (req, res) => {
    const session = verifyStaffSession(req);
    if (!session) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const store = loadStore();
    const {
      date,
      studentId,
      studentName,
      halaqahName,
      category,
      juzNumber,
      surahAndVerses,
      fluencyGrade,
      tajwidScore,
      teacherNotes
    } = req.body || {};
    if (!studentId || !surahAndVerses) {
      return res.status(400).json({ error: 'Santri dan Surah/Ayat setoran wajib diisi.' });
    }
    const record = {
      id: `thf-${Date.now()}`,
      date: String(date || new Date().toISOString().slice(0, 10)),
      studentId: String(studentId),
      studentName: String(studentName || ''),
      halaqahName: String(halaqahName || ''),
      category: category === "Muraja'ah (Mengulang)" ? "Muraja'ah (Mengulang)" : 'Ziyadah (Hafalan Baru)',
      juzNumber: Math.max(1, Math.min(30, Number(juzNumber) || 30)),
      surahAndVerses: String(surahAndVerses).trim(),
      fluencyGrade: fluencyGrade || 'Jayyid Jiddan',
      tajwidScore: Math.max(0, Math.min(100, Number(tajwidScore) || 85)),
      teacherNotes: String(teacherNotes || '').trim(),
      recordedBy: session.fullName,
      createdAt: new Date().toISOString()
    };
    store.tahfizhLogs.unshift(record);
    saveStore(store);
    res.status(201).json({ log: record, tahfizhLogs: store.tahfizhLogs });
  });

  app.delete('/api/academic/tahfizh/:id', (req, res) => {
    const session = verifyStaffSession(req);
    if (!session) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const store = loadStore();
    store.tahfizhLogs = (store.tahfizhLogs || []).filter((t: any) => t.id !== req.params.id);
    saveStore(store);
    res.json({ success: true });
  });

  // ============================================================================
  // 8C. ANTREAN PESAN MASSAL & INTEGRASI WHATSAPP API RESMI (ADMIN ONLY)
  // ============================================================================
  app.get('/api/admin/whatsapp/config', (req, res) => {
    if (!verifyAdminHeader(req)) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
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
        hasApiToken: hasEnvToken || hasStoredToken
      }
    });
  });

  app.put('/api/admin/whatsapp/config', (req, res) => {
    if (!verifyAdminHeader(req)) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const store = loadStore();
    const prev = store.whatsappConfig || DEFAULT_STORE.whatsappConfig;
    const { providerMode, apiUrl, phoneNumberId, senderName, apiToken } = req.body || {};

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
      apiToken: apiToken && String(apiToken).trim() ? String(apiToken).trim() : prev.apiToken || ''
    };
    store.whatsappConfig = nextConfig;
    saveStore(store);

    res.json({
      config: {
        providerMode: nextConfig.providerMode,
        apiUrl: nextConfig.apiUrl,
        phoneNumberId: nextConfig.phoneNumberId,
        senderName: nextConfig.senderName,
        hasApiToken: Boolean(process.env.WHATSAPP_API_TOKEN || nextConfig.apiToken)
      }
    });
  });

  app.get('/api/admin/whatsapp/queue', (req, res) => {
    if (!verifyAdminHeader(req)) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const store = loadStore();
    res.json({ queue: store.waQueue || [] });
  });

  app.post('/api/admin/whatsapp/queue', (req, res) => {
    if (!verifyAdminHeader(req)) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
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
    saveStore(store);

    res.status(201).json({
      addedCount: addedItems.length,
      queue: store.waQueue,
      applicants: store.applicants
    });
  });

  app.post('/api/admin/whatsapp/send-queue', async (req, res) => {
    if (!verifyAdminHeader(req)) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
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

      const phone62 = formatWaPhone62(item.whatsapp);
      if (!phone62) {
        item.status = 'Gagal';
        item.error = 'Nomor WhatsApp penerima kosong/tidak valid.';
        failedCount++;
        const aIdx = (store.applicants || []).findIndex((a: any) => a.id === item.applicantId);
        if (aIdx !== -1) {
          store.applicants[aIdx].waSentStatus = 'Gagal';
          store.applicants[aIdx].waLastError = item.error;
        }
        continue;
      }

      let delivered = false;
      let errMsg = '';

      if (mode === 'meta_cloud_api') {
        const phoneId = String(cfg.phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '').replace(
          /[^a-zA-Z0-9_-]/g,
          ''
        );
        if (!phoneId) {
          errMsg = 'Phone Number ID Meta WhatsApp Cloud API belum diatur.';
        } else {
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
            if (resp.ok) {
              delivered = true;
            } else {
              const errBody = await resp.text();
              errMsg = `Meta API HTTP ${resp.status}: ${errBody.slice(0, 140)}`;
            }
          } catch (e: any) {
            errMsg = e?.message || 'Koneksi ke Meta Cloud API gagal.';
          }
        }
      } else if (mode === 'custom_gateway') {
        const gwUrl = String(cfg.apiUrl || process.env.WHATSAPP_API_URL || '').trim();
        if (!gwUrl || !isSafeExternalGatewayUrl(gwUrl)) {
          errMsg = 'URL Custom Gateway tidak valid atau tidak menggunakan HTTPS publik.';
        } else {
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
            if (resp.ok) {
              delivered = true;
            } else {
              const errBody = await resp.text();
              errMsg = `Gateway HTTP ${resp.status}: ${errBody.slice(0, 140)}`;
            }
          } catch (e: any) {
            errMsg = e?.message || 'Koneksi ke Gateway WhatsApp gagal.';
          }
        }
      } else if (markManualSent) {
        delivered = true;
      } else {
        errMsg = 'Mode Manual aktif: Klik kirim per baris atau tandai selesai secara manual.';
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
      } else if (mode !== 'manual_wa_me' || !markManualSent) {
        if (mode !== 'manual_wa_me') {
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
    }

    saveStore(store);
    res.json({
      sentCount,
      failedCount,
      queue: store.waQueue,
      applicants: store.applicants
    });
  });

  app.post('/api/admin/whatsapp/mark-sent/:applicantId', (req, res) => {
    if (!verifyAdminHeader(req)) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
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

    saveStore(store);
    res.json({
      applicant: store.applicants[aIdx],
      queue: store.waQueue
    });
  });

  app.delete('/api/admin/whatsapp/queue/:id', (req, res) => {
    if (!verifyAdminHeader(req)) {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }
    const store = loadStore();
    if (req.params.id === 'clear-completed') {
      store.waQueue = (store.waQueue || []).filter((q: any) => q.status === 'Antrean');
    } else {
      store.waQueue = (store.waQueue || []).filter((q: any) => q.id !== req.params.id);
    }
    saveStore(store);
    res.json({ queue: store.waQueue });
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
          const { error } = await serverSupabase.storage
            .from(cleanBucket)
            .upload(safeFileName, buffer, {
              contentType: mimeType,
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

  // 10. Gemini AI Smart Assistant endpoint
  app.post('/api/gemini/chat', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({
          error: 'GEMINI_API_KEY belum dikonfigurasi pada panel Settings > Secrets.'
        });
      }

      const { message } = req.body;
      if (!message || typeof message !== 'string') {
        return res.status(400).json({ error: 'Pertanyaan tidak boleh kosong.' });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build'
          }
        }
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: message
      });

      res.json({
        reply: response.text || 'Mohon maaf, saya belum dapat memproses jawaban saat ini.'
      });
    } catch (error: any) {
      res.status(500).json({
        error: error?.message || 'Gagal menghubungi layanan AI.'
      });
    }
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

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `PSB Pondok Pesantren Trubus Iman (Supabase Storage: ${SUPABASE_ADMIN_EMAIL}) running on http://0.0.0.0:${PORT}`
    );
  });
}

startServer();
