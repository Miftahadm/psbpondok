import express from 'express';
import fs from 'fs';
import path from 'path';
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
      updatedAt: '2026-12-02T11:10:00.000Z'
    }
  ]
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

    if (!parsed.config?.socialLinks) {
      parsed.config.socialLinks = DEFAULT_STORE.config.socialLinks;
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

function verifyAdminHeader(req: express.Request): boolean {
  const pin = req.headers['x-admin-password'] || req.body?.adminPassword;
  return String(pin) === ADMIN_PASSWORD;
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
      return res.json({
        authenticated: true,
        message: 'Akses Administrator PSB Trubus Iman berhasil dibuka.'
      });
    }
    return res.status(401).json({
      authenticated: false,
      error: 'Kode otorisasi salah. Akses ditolak.'
    });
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
      createdAt: now,
      updatedAt: now
    };

    store.applicants.unshift(newApplicant);
    saveStore(store);

    res.status(201).json({
      applicant: newApplicant,
      message: `Pendaftaran berhasil! Nomor Pendaftaran Anda adalah ${registrationNumber}`
    });
  });

  // 7. Update existing Santri Applicant ("Edit Formulir", "adm. PSB 300" Upload in Cek Status PSB, or Admin Stage Update)
  app.put('/api/applicants/:id', (req, res) => {
    const store = loadStore();
    const { id } = req.params;
    const idx = store.applicants.findIndex((a: any) => a.id === id || a.registrationNumber === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Data pendaftar tidak ditemukan.' });
    }

    const existing = store.applicants[idx];
    const updates = req.body;
    const isAdmin = verifyAdminHeader(req);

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
