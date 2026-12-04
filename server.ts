import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'psb-store.json');

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '2011';

const DEFAULT_STORE = {
  config: {
    institutionName: "Pondok Pesantren Trubus Iman",
    institutionSubtitle: "Li Tahfizhil Qur'an & Pendidikan Islam Modern",
    academicYear: "2027–2028",
    logoUrl: "https://trubusiman.sch.id/wp-content/uploads/2023/02/Desain-tanpa-judul.png",
    heroHeading: "Pendaftaran Santri - Santriwati Baru 2027–2028",
    heroSubheading: "Isi formulir secara online, pantau proses pendaftaran, dan terima kabar langsung melalui E-mail / WhatsApp.",
    registrationOpenDate: "2026-11-16T00:00:00+08:00",
    registrationCloseDate: "2026-12-16T23:59:59+08:00",
    isRegistrationOpen: true,
    announcements: [
      {
        id: "open-announcement",
        badgeText: "PEMBUKAAN PENDAFTARAN",
        dateText: "16 November 2026",
        title: "Pendaftaran Santri - Santriwati Baru Telah Dibuka",
        arabicGreeting: "بسم الله الرحمن الرحيم",
        content: "Pendaftaran Santri - Santriwati Baru Pondok Pesantren Trubus Iman telah dibuka. Silakan klik tombol \"Pendaftaran PSB\" lalu isi formulir dengan data yang benar. Persiapkan :",
        checklist: [
          "Foto kemeja putih & kerudung putih (putri)",
          "Pendaftar SD : Background Merah",
          "Pendaftar SMP / SMA : Background Biru",
          "Akta Kelahiran",
          "Kartu Keluarga",
          "KTP Orang Tua",
          "Rapor Terakhir"
        ],
        variant: "opening"
      },
      {
        id: "close-announcement",
        badgeText: "PENUTUPAN PENDAFTARAN",
        dateText: "16 Desember 2026",
        title: "PENUTUPAN",
        content: "Tanggal penutupan pendaftaran 16 Desember 2026. Pastikan seluruh formulir dan berkas persyaratan telah diunggah dan terverifikasi sebelum batas waktu berakhir.",
        checklist: [],
        variant: "closing"
      }
    ],
    timeline: [
      {
        id: 1,
        numberLabel: "1. Data Masuk",
        title: "1. Data Masuk",
        dateRange: "Pendaftaran 16 November - 16 Desember 2026.",
        description: "Isi formulir & lakukan pembayaran",
        iconName: "inbox",
        isActive: true
      },
      {
        id: 2,
        numberLabel: "2. Verifikasi",
        title: "2. Verifikasi",
        dateRange: "Panitia memeriksa data & berkas",
        description: "(16 Nov - 16 Des 2026)",
        iconName: "badge-check",
        isActive: true
      },
      {
        id: 3,
        numberLabel: "3. Ujian",
        title: "3. Ujian",
        dateRange: "Ujian Offline",
        description: "24 - 26 Desember 2026",
        iconName: "hourglass",
        isActive: false
      },
      {
        id: 4,
        numberLabel: "4. Penilaian",
        title: "4. Penilaian",
        dateRange: "Hasil ujian dinilai panitia",
        description: "27 - 30 Desember 2026",
        iconName: "clipboard-list",
        isActive: false
      },
      {
        id: 5,
        numberLabel: "5. Pengumuman",
        title: "5. Pengumuman",
        dateRange: "Kamis, 31 Desember 2026",
        description: "Pengumuman kelulusan via Portal & WhatsApp",
        iconName: "megaphone",
        isActive: false
      }
    ],
    contact: {
      address: "Jl. Padat Karya Desa Padang Pengrapat, Kec. Tanah Grogot, Kab. Paser, Kalimantan Timur 76251",
      email: "psb@trubusiman.ponpes.id",
      phone: "085645375707",
      whatsapp: "085645375707",
      website: "trubusiman.ponpes.id",
      mapsEmbedUrl: "https://www.google.com/maps?q=Pondok+Pesantren+Trubus+Iman+Paser+Kalimantan+Timur&output=embed",
      mapsExternalUrl: "https://maps.google.com/?q=Pondok+Pesantren+Trubus+Iman+Paser+Kalimantan+Timur"
    },
    driveConfig: {
      folderId: "",
      folderName: "PSB_Trubus_Iman_2027_2028",
      connectedAdminEmail: "",
      lastSyncedAt: ""
    }
  },
  applicants: [
    {
      id: "santri-001",
      registrationNumber: "PSB-TI-2027-0001",
      fullName: "Muhammad Azzam Al-Fatih",
      nik: "6401041205140001",
      nisn: "0148291023",
      gender: "Putra",
      level: "SMP / MTs",
      birthPlace: "Tanah Grogot",
      birthDate: "2014-05-12",
      parentName: "H. Ahmad Fauzi",
      whatsapp: "081254889900",
      email: "ahmad.fauzi@email.com",
      address: "Jl. Jenderal Sudirman No. 45, Tanah Grogot, Kab. Paser",
      previousSchool: "SDIT Al-Khawarizmi Paser",
      currentStage: 2,
      verificationStatus: "Terverifikasi",
      examScore: 89,
      graduationStatus: "Belum Ditentukan",
      documents: [
        {
          docType: "foto",
          label: "Pas Foto Latar Biru",
          fileName: "Foto_Azzam_Biru.jpg",
          fileSize: 245000,
          mimeType: "image/jpeg",
          uploadedAt: "2026-11-28T09:15:00.000Z"
        },
        {
          docType: "kk",
          label: "Kartu Keluarga",
          fileName: "KK_Ahmad_Fauzi.pdf",
          fileSize: 512000,
          mimeType: "application/pdf",
          uploadedAt: "2026-11-28T09:16:00.000Z"
        },
        {
          docType: "akta",
          label: "Akta Kelahiran",
          fileName: "Akta_Azzam.pdf",
          fileSize: 380000,
          mimeType: "application/pdf",
          uploadedAt: "2026-11-28T09:16:30.000Z"
        }
      ],
      createdAt: "2026-11-28T09:15:00.000Z",
      updatedAt: "2026-12-01T14:20:00.000Z"
    },
    {
      id: "santri-002",
      registrationNumber: "PSB-TI-2027-0002",
      fullName: "Aisyah Humaira Zahra",
      nik: "6401042208150002",
      nisn: "0159283711",
      gender: "Putri",
      level: "SMP / MTs",
      birthPlace: "Balikpapan",
      birthDate: "2014-08-22",
      parentName: "Dr. Hendra Wijaya",
      whatsapp: "081347221199",
      email: "hendra.wijaya@email.com",
      address: "Perum Balikpapan Baru Blok C2 No. 12, Balikpapan",
      previousSchool: "SD Muhammadiyah 1 Balikpapan",
      currentStage: 3,
      verificationStatus: "Terverifikasi",
      examScore: 94,
      graduationStatus: "Lulus Seleksi",
      documents: [
        {
          docType: "foto",
          label: "Pas Foto Kerudung Putih Latar Biru",
          fileName: "Foto_Aisyah_Biru.jpg",
          fileSize: 210000,
          mimeType: "image/jpeg",
          uploadedAt: "2026-11-29T10:00:00.000Z"
        },
        {
          docType: "rapor",
          label: "Rapor Terakhir",
          fileName: "Rapor_Aisyah_Sem1_2.pdf",
          fileSize: 840000,
          mimeType: "application/pdf",
          uploadedAt: "2026-11-29T10:02:00.000Z"
        }
      ],
      createdAt: "2026-11-29T10:00:00.000Z",
      updatedAt: "2026-12-02T11:10:00.000Z"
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
    return JSON.parse(raw);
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
  app.use(express.json({ limit: '15mb' }));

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
        a.whatsapp.replace(/\D/g, '') === query.replace(/\D/g, '') && query.replace(/\D/g, '').length >= 8 ||
        a.fullName.toLowerCase().includes(query)
    );
    if (!found) {
      return res.status(404).json({
        error: 'Data calon santri tidak ditemukan. Pastikan Nomor Pendaftaran (contoh: PSB-TI-2027-0001) atau NIK sudah benar.'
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
      currentStage: 1,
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

  // 7. Update existing Santri Applicant ("Edit Formulir" or Admin Stage Update)
  app.put('/api/applicants/:id', (req, res) => {
    const store = loadStore();
    const { id } = req.params;
    const idx = store.applicants.findIndex((a: any) => a.id === id || a.registrationNumber === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Data pendaftar tidak ditemukan.' });
    }

    const existing = store.applicants[idx];
    const updates = req.body;

    // Only allow admin fields if admin header is valid
    const isAdmin = verifyAdminHeader(req);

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
      documents: Array.isArray(updates.documents) ? updates.documents : existing.documents,
      driveDossierFileId: updates.driveDossierFileId ?? existing.driveDossierFileId,
      driveDossierLink: updates.driveDossierLink ?? existing.driveDossierLink,
      currentStage: isAdmin && updates.currentStage ? Number(updates.currentStage) : existing.currentStage,
      verificationStatus: isAdmin && updates.verificationStatus ? updates.verificationStatus : existing.verificationStatus,
      examScore: isAdmin && updates.examScore !== undefined ? Number(updates.examScore) : existing.examScore,
      graduationStatus: isAdmin && updates.graduationStatus ? updates.graduationStatus : existing.graduationStatus,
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

  // 9. Gemini AI Smart Assistant for PSB Pondok Pesantren Trubus Iman
  app.post('/api/gemini/chat', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({
          error: 'GEMINI_API_KEY belum dikonfigurasi pada panel Settings > Secrets.'
        });
      }

      const { message, history } = req.body;
      if (!message || typeof message !== 'string') {
        return res.status(400).json({ error: 'Pertanyaan tidak boleh kosong.' });
      }

      const store = loadStore();
      const cfg = store.config;

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build'
          }
        }
      });

      const systemInstruction = `Anda adalah "Asisten Cerdas PSB Pondok Pesantren Trubus Iman" Tahun Ajaran ${cfg.academicYear}.
Jawablah dengan bahasa Indonesia yang santun, hangat, jelas, dan bernuansa Islami (awali atau sisipkan salam bila relevan).
Informasi Resmi PSB Pondok Pesantren Trubus Iman saat ini:
- Nama Institusi: ${cfg.institutionName} (${cfg.institutionSubtitle})
- Tahun Ajaran: ${cfg.academicYear}
- Jadwal Pendaftaran: Dibuka ${cfg.announcements?.[0]?.dateText || '16 November 2026'} hingga Penutupan ${cfg.announcements?.[1]?.dateText || '16 Desember 2026'}
- Persyaratan Berkas:
  1. Foto kemeja putih & kerudung putih (bagi putri). Pendaftar SD: Background Merah. Pendaftar SMP/SMA: Background Biru.
  2. Akta Kelahiran
  3. Kartu Keluarga (KK)
  4. KTP Orang Tua / Wali
  5. Rapor Terakhir
- 5 Tahap Alur Pendaftaran:
  1. Data Masuk: Pendaftaran 16 November - 16 Desember 2026 (Isi formulir & lakukan pembayaran)
  2. Verifikasi: Panitia memeriksa data & berkas (16 Nov - 16 Des 2026)
  3. Ujian: Ujian Offline 24 - 26 Desember 2026
  4. Penilaian: Hasil ujian dinilai panitia (27 - 30 Desember 2026)
  5. Pengumuman: Kamis, 31 Desember 2026
- Kontak & Lokasi:
  Alamat: ${cfg.contact.address}
  Email: ${cfg.contact.email}
  WhatsApp Admin PSB: ${cfg.contact.whatsapp}
  Website: ${cfg.contact.website}
- Fitur Portal:
  Calon santri dapat mengeklik tombol "Pendaftaran PSB" untuk mendaftar & mengunggah berkas ke Google Drive, "Edit Formulir" untuk memperbarui data/berkas, atau "Cek PSB" (contoh nomor pendaftaran demo: PSB-TI-2027-0001 atau PSB-TI-2027-0002) untuk memantau status kelulusan.
Berikan jawaban yang ringkas, terstruktur, dan langsung membantu calon santri atau wali santri.`;

      const conversationContext = Array.isArray(history) && history.length > 0
        ? history.slice(-6).map((h: any) => `${h.role === 'user' ? 'Wali/Santri' : 'Asisten'}: ${h.text}`).join('\n') + `\nWali/Santri: ${message}`
        : message;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: conversationContext,
        config: {
          systemInstruction
        }
      });

      res.json({
        reply: response.text || 'Mohon maaf, saya belum dapat memproses jawaban saat ini.'
      });
    } catch (error: any) {
      console.error('Gemini API Error:', error);
      res.status(500).json({
        error: error?.message || 'Gagal menghubungi layanan Asisten AI Gemini.'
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
    console.log(`PSB Pondok Pesantren Trubus Iman server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
