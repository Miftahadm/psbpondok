import express from 'express';
import crypto from 'crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const DEFAULT_ADMIN_PASSCODES = ['2011', '2022'];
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

const CLOUD_CONFIG_SNAPSHOT = 'PSB_Trubus_Iman_Config_Snapshot.json';
const CLOUD_APPLICANTS_SNAPSHOT = 'PSB_Trubus_Iman_Applicants_Snapshot.json';
const CLOUD_STORE_SNAPSHOT = 'PSB_Trubus_Iman_Store_Snapshot.json';
const CLOUD_VERSIONS_SNAPSHOT = 'PSB_Trubus_Iman_Versions_Snapshot.json';
const CLOUD_WA_SNAPSHOT = 'PSB_Trubus_Iman_WA_Snapshot.json';
const REMOTE_STORE_SNAPSHOT = '_system/psb-full-store-snapshot.json';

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

let serverSupabase: SupabaseClient | null = null;
if (
  sbUrl &&
  sbKey &&
  sbUrl.startsWith('http') &&
  !sbUrl.includes('your-project-id') &&
  !sbKey.includes('your-supabase')
) {
  try {
    serverSupabase = createClient(sbUrl, sbKey);
  } catch {
    serverSupabase = null;
  }
}

const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  crypto
    .createHash('sha256')
    .update(`psb-trubus-iman:${sbUrl}:${sbKey || 'fallback-seed'}`)
    .digest('hex');

function isValidAdminPassword(rawPin: unknown): boolean {
  const pin = String(rawPin ?? '').trim();
  if (!pin) return false;
  if (process.env.ADMIN_PASSWORD && pin === String(process.env.ADMIN_PASSWORD).trim()) {
    return true;
  }
  return DEFAULT_ADMIN_PASSCODES.includes(pin);
}

interface AuthSessionPayload {
  role: 'admin';
  userId: string;
  username: string;
  fullName: string;
  exp: number;
}

function signSessionToken(payload: Omit<AuthSessionPayload, 'exp'>): string {
  const fullPayload: AuthSessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 12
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
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8')
    ) as AuthSessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function verifyAdminHeader(req: express.Request): boolean {
  const authHeader = String(req.headers.authorization || '');
  if (authHeader.startsWith('Bearer ')) {
    const verified = verifySessionToken(authHeader.slice(7).trim());
    if (verified?.role === 'admin') return true;
  }
  const pin = req.headers['x-admin-password'] || (req.body && req.body.adminPassword);
  return pin !== undefined && isValidAdminPassword(pin);
}

const DEFAULT_CONFIG = {
  institutionName: 'Pondok Pesantren Trubus Iman',
  institutionSubtitle: "Berfikir Modern, Berakhlak Al-Qur'an",
  academicYear: '2027–2028',
  logoUrl: 'https://trubusiman.sch.id/wp-content/uploads/2023/02/Desain-tanpa-judul.png',
  heroHeading: 'Penerimaan Santri & Santriwati Baru 2027–2028',
  heroSubheading:
    'Tahun Ajaran 2027 - 2028 · Isi formulir online, pantau mekanisme pendaftaran, dan terima info resmi langsung ke WhatsApp. Seluruh data pendaftar tersimpan otomatis di Supabase (kaizura01@gmail.com).',
  registrationOpenDate: '2027-01-04T00:00:00+08:00',
  registrationCloseDate: '2027-02-28T23:59:59+08:00',
  isRegistrationOpen: true,
  gallery: [
    {
      id: 'galeri-brosur',
      imageUrl: '/assets/aistudio/IMG-20261121-WA0033_1__559b46ca.jpg',
      description:
        'Brosur Resmi Penerimaan Santri & Santriwati Baru Pondok Pesantren Trubus Iman TA 2027–2028 (Syarat, Mekanisme & Biaya MTs / MA)'
    },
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
  infoLinks: [
    {
      id: 'link-1',
      title: 'Website & Profil Resmi Pondok Pesantren Trubus Iman',
      url: 'https://trubusiman.sch.id',
      description:
        'Informasi lengkap profil pesantren, kurikulum tahfizh & akademik modern, serta fasilitas asrama santri - santriwati.',
      thumbnailUrl:
        'https://trubusiman.sch.id/wp-content/uploads/2023/02/Desain-tanpa-judul.png'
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
};

const BASELINE_VERSIONS = [
  {
    id: 'rel-2027-12',
    versionTag: 'v2027.9.2',
    title: 'Dukungan Serverless API Vercel + Supabase Cloud Lintas Perangkat',
    category: 'Keamanan & Data',
    summary:
      'Menambahkan fungsi serverless /api/* pada Vercel agar pembaruan Panel Admin dan pendaftaran santri langsung tersimpan ke Supabase Cloud tanpa bergantung pada penyimpanan browser.',
    changes: [
      'Menambahkan Vercel Serverless API handler yang terhubung langsung ke Supabase Storage & tabel psb_sync_state.',
      'Mendukung otomatis variabel lingkungan SUPABASE_URL, NEXT_PUBLIC_SUPABASE_URL, dan VITE_SUPABASE_URL.',
      'Sinkronisasi otomatis Riwayat Versi Web dan Antrean WhatsApp ke Supabase.'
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
      'Sinkronisasi dua arah (push & pull) ke Supabase Storage + Realtime Broadcast serta tabel psb_sync_state dengan cache-busting (no-store).',
      'Dashboard utama, Formulir Pendaftaran, Cek Status PSB, dan Panel Admin otomatis menyegarkan pembaruan terbaru.',
      'Penomoran pendaftaran & nomor urut tes bebas bentrok lintas perangkat.'
    ],
    source: 'system_release',
    recordedAt: '2026-12-05T04:15:00.000Z',
    recordedBy: 'Sistem Aplikasi PSB'
  }
];

function extractTs(obj: any, fallbackIso?: string): number {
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

async function readSupabaseJson<T = any>(fileName: string, bucket = DEFAULT_SUPABASE_BUCKET): Promise<T | null> {
  if (!serverSupabase) return null;
  const cleanBucket = String(bucket || DEFAULT_SUPABASE_BUCKET)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');

  const storageTask = (async (): Promise<T | null> => {
    try {
      const { data: pubData } = serverSupabase!.storage.from(cleanBucket).getPublicUrl(fileName);
      if (pubData?.publicUrl) {
        const sep = pubData.publicUrl.includes('?') ? '&' : '?';
        const resp = await fetch(`${pubData.publicUrl}${sep}t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' }
        });
        if (resp.ok) {
          const parsed = (await resp.json()) as T;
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
        return JSON.parse(text) as T;
      }
    } catch {
      // ignore
    }
    return null;
  })();

  const tableTask = (async (): Promise<{ data: T; updatedAt?: string } | null> => {
    try {
      const { data, error } = await serverSupabase!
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
    return extractTs(tableRow.data, tableRow.updatedAt) > extractTs(storagePayload)
      ? tableRow.data
      : storagePayload;
  }
  return storagePayload || tableRow?.data || null;
}

async function writeSupabaseJson(
  fileName: string,
  payload: unknown,
  bucket = DEFAULT_SUPABASE_BUCKET
): Promise<{ ok: boolean; error?: string }> {
  if (!serverSupabase) {
    return {
      ok: false,
      error:
        'Environment Variable SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY (atau SUPABASE_ANON_KEY) belum diatur di Vercel.'
    };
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
    let { error } = await serverSupabase.storage.from(bucket).upload(fileName, buffer, uploadOpts);
    if (error && /bucket.*not.*found|not found/i.test(error.message || '')) {
      try {
        await serverSupabase.storage.createBucket(bucket, { public: true });
        const retry = await serverSupabase.storage.from(bucket).upload(fileName, buffer, uploadOpts);
        error = retry.error;
      } catch {
        // ignore if anon key cannot create bucket
      }
    }
    if (!error) storageOk = true;
    else storageErr = error.message;
  } catch (err: any) {
    storageErr = err?.message || 'Storage upload failed';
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
    if (!error) tableOk = true;
    else tableErr = error.message;
  } catch (err: any) {
    tableErr = err?.message || 'Table upsert failed';
  }

  if (storageOk || tableOk) return { ok: true };
  return { ok: false, error: storageErr || tableErr || 'Gagal menulis ke Supabase.' };
}

async function writeApplicantDossierToSupabase(
  applicant: any,
  bucket = DEFAULT_SUPABASE_BUCKET
): Promise<{ fileId: string; webViewLink: string }> {
  const cleanBucket = String(bucket || DEFAULT_SUPABASE_BUCKET)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');
  const safePersonName = String(applicant?.fullName || 'Santri').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeFileName = `Formulir_${applicant.registrationNumber}_${safePersonName}.json`;
  const dossierPayload = {
    ...applicant,
    supabaseAdminAccount: SUPABASE_ADMIN_EMAIL,
    supabaseBucket: cleanBucket,
    syncedAt: new Date().toISOString()
  };

  let webViewLink = applicant.driveDossierLink || '';
  if (serverSupabase) {
    const res = await writeSupabaseJson(safeFileName, dossierPayload, cleanBucket);
    if (res.ok) {
      const { data } = serverSupabase.storage.from(cleanBucket).getPublicUrl(safeFileName);
      if (data?.publicUrl) webViewLink = data.publicUrl;
    }
  }
  return {
    fileId: `${cleanBucket}/${safeFileName}`,
    webViewLink
  };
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
  const count = (applicants || []).filter(
    (a: any) =>
      Boolean(a?.examQueueNumber) ||
      Boolean(a?.paymentProofUrl) ||
      (a?.documents || []).some((d: any) => d?.docType === 'bukti_transfer_adm')
  ).length;
  return `TES-2027-${String(Math.max(maxSeq, count) + 1).padStart(3, '0')}`;
}

function getPublicRegistrationWindowError(config: any): string | null {
  if (!config?.isRegistrationOpen) {
    return 'Pendaftaran Berakhir. Penginputan data oleh publik ditutup (hanya Admin yang dapat mengelola data).';
  }
  const nowMs = Date.now();
  const openMs = config.registrationOpenDate ? new Date(config.registrationOpenDate).getTime() : NaN;
  const closeMs = config.registrationCloseDate ? new Date(config.registrationCloseDate).getTime() : NaN;
  if (!isNaN(openMs) && nowMs < openMs) {
    return 'Waktu mulai pendaftaran belum tiba. Aplikasi saat ini hanya dapat dilihat oleh publik dan belum dapat menerima input data (kecuali Admin).';
  }
  if (!isNaN(closeMs) && nowMs >= closeMs) {
    return 'Pendaftaran Berakhir. Waktu pendaftaran telah selesai sehingga publik tidak dapat lagi menginput atau mengubah data (kecuali Admin).';
  }
  return null;
}

const app = express();
app.use(express.json({ limit: '15mb' }));
app.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

const router = express.Router();

router.get('/health', (_req, res) => {
  res.json({
    ok: true,
    runtime: 'vercel-serverless',
    supabaseConfigured: Boolean(serverSupabase)
  });
});

router.get('/config', async (_req, res) => {
  const [cfgSnap, storeSnap, appsSnap, versSnap] = await Promise.all([
    readSupabaseJson(CLOUD_CONFIG_SNAPSHOT),
    readSupabaseJson(CLOUD_STORE_SNAPSHOT),
    readSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT),
    readSupabaseJson(CLOUD_VERSIONS_SNAPSHOT)
  ]);

  const config =
    cfgSnap && cfgSnap.institutionName
      ? { ...DEFAULT_CONFIG, ...cfgSnap }
      : storeSnap?.config
      ? { ...DEFAULT_CONFIG, ...storeSnap.config }
      : DEFAULT_CONFIG;
  const applicants = Array.isArray(appsSnap?.applicants)
    ? appsSnap.applicants
    : Array.isArray(storeSnap?.applicants)
    ? storeSnap.applicants
    : [];
  const versions = Array.isArray(versSnap?.versions)
    ? versSnap.versions
    : Array.isArray(storeSnap?.versionHistory)
    ? storeSnap.versionHistory
    : BASELINE_VERSIONS;

  res.json({
    config,
    serverTime: new Date().toISOString(),
    totalApplicants: applicants.length,
    persistenceMeta: {
      schemaVersion: 4,
      lastSavedAt: config.updatedAt || new Date().toISOString(),
      backupCount: 1,
      supabaseRemoteConfigured: Boolean(serverSupabase),
      totalApplicants: applicants.length,
      totalWaQueue: Array.isArray(storeSnap?.waQueue) ? storeSnap.waQueue.length : 0,
      appliedMigrationsCount: 5,
      currentWebVersion: versions[0]?.versionTag || 'v2027.9.2',
      totalVersionLogs: versions.length
    }
  });
});

router.post('/admin/verify', (req, res) => {
  const { password } = req.body || {};
  if (isValidAdminPassword(password)) {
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

router.put('/admin/config', async (req, res) => {
  if (!verifyAdminHeader(req)) {
    return res.status(403).json({ error: 'Akses ditolak: Kode otorisasi Admin tidak valid.' });
  }
  const { config } = req.body || {};
  if (!config) {
    return res.status(400).json({ error: 'Payload konfigurasi tidak ditemukan.' });
  }
  const nowIso = new Date().toISOString();
  const nextConfig = {
    ...DEFAULT_CONFIG,
    ...config,
    updatedAt: nowIso,
    driveConfig: {
      ...DEFAULT_CONFIG.driveConfig,
      ...(config.driveConfig || {}),
      connectedAdminEmail: SUPABASE_ADMIN_EMAIL,
      lastSyncedAt: nowIso
    }
  };
  const bucket = String(nextConfig.driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');

  const existingStore = (await readSupabaseJson(CLOUD_STORE_SNAPSHOT, bucket)) || {};
  const nextStore = {
    ...existingStore,
    config: nextConfig,
    _meta: {
      ...(existingStore._meta || {}),
      schemaVersion: 4,
      lastSavedAt: nowIso,
      configUpdatedAt: nowIso
    }
  };

  const [cfgWrite] = await Promise.all([
    writeSupabaseJson(CLOUD_CONFIG_SNAPSHOT, nextConfig, bucket),
    writeSupabaseJson(CLOUD_STORE_SNAPSHOT, nextStore, bucket),
    writeSupabaseJson(REMOTE_STORE_SNAPSHOT, nextStore, bucket)
  ]);

  res.json({
    config: nextConfig,
    serverTime: nowIso,
    ephemeralOnly: !serverSupabase,
    supabaseConfigured: Boolean(serverSupabase),
    supabaseSaved: cfgWrite.ok,
    supabaseError: cfgWrite.ok ? undefined : cfgWrite.error,
    persistenceMeta: {
      schemaVersion: 4,
      lastSavedAt: nowIso,
      backupCount: 1,
      supabaseRemoteConfigured: Boolean(serverSupabase),
      totalApplicants: Array.isArray(nextStore.applicants) ? nextStore.applicants.length : 0,
      totalWaQueue: Array.isArray(nextStore.waQueue) ? nextStore.waQueue.length : 0,
      appliedMigrationsCount: 5,
      currentWebVersion:
        nextStore.versionHistory?.[0]?.versionTag || BASELINE_VERSIONS[0].versionTag,
      totalVersionLogs: Array.isArray(nextStore.versionHistory)
        ? nextStore.versionHistory.length
        : BASELINE_VERSIONS.length
    }
  });
});

router.get('/admin/applicants', async (req, res) => {
  if (!verifyAdminHeader(req)) {
    return res.status(403).json({ error: 'Akses ditolak: Kode otorisasi Admin tidak valid.' });
  }
  const snap = await readSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT);
  const storeSnap = !snap ? await readSupabaseJson(CLOUD_STORE_SNAPSHOT) : null;
  const applicants = Array.isArray(snap?.applicants)
    ? snap.applicants
    : Array.isArray(storeSnap?.applicants)
    ? storeSnap.applicants
    : [];
  res.json({ applicants });
});

router.get('/applicants/lookup', async (req, res) => {
  const query = String(req.query.q || '').trim().toLowerCase();
  if (!query) {
    return res.status(400).json({ error: 'Masukkan Nomor Pendaftaran, NIK, atau Nomor WhatsApp.' });
  }
  const snap = await readSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT);
  const applicants: any[] = Array.isArray(snap?.applicants) ? snap.applicants : [];
  const digits = query.replace(/\D/g, '');
  const found = applicants.find(
    (a) =>
      String(a.registrationNumber || '').toLowerCase() === query ||
      String(a.nik || '').toLowerCase() === query ||
      String(a.nisn || '').toLowerCase() === query ||
      (digits.length >= 8 && String(a.whatsapp || '').replace(/\D/g, '') === digits) ||
      String(a.fullName || '').toLowerCase().includes(query)
  );
  if (!found) {
    return res.status(404).json({
      error:
        'Data calon santri tidak ditemukan. Pastikan Nomor Pendaftaran (contoh: PSB-TI-2027-0001) atau NIK sudah benar.'
    });
  }
  res.json({ applicant: found });
});

router.post('/applicants', async (req, res) => {
  const [cfgSnap, appsSnap] = await Promise.all([
    readSupabaseJson(CLOUD_CONFIG_SNAPSHOT),
    readSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT)
  ]);
  const config = cfgSnap ? { ...DEFAULT_CONFIG, ...cfgSnap } : DEFAULT_CONFIG;
  const isAdmin = verifyAdminHeader(req);
  if (!isAdmin) {
    const errMsg = getPublicRegistrationWindowError(config);
    if (errMsg) return res.status(403).json({ error: errMsg });
  }

  const payload = req.body || {};
  if (!payload.fullName || !payload.nik || !payload.whatsapp) {
    return res.status(400).json({ error: 'Nama Lengkap, NIK, dan Nomor WhatsApp wajib diisi.' });
  }

  const list: any[] = Array.isArray(appsSnap?.applicants) ? [...appsSnap.applicants] : [];
  const deletedMap: Record<string, string> = appsSnap?.deletedApplicantIds || {};
  const { regNum: registrationNumber, padded } = computeNextRegistrationNumber(list);
  const now = new Date().toISOString();
  const hasTransferDoc =
    Boolean(payload.paymentProofUrl) ||
    (Array.isArray(payload.documents) &&
      payload.documents.some((d: any) => d.docType === 'bukti_transfer_adm'));
  const transferDoc = (payload.documents || []).find(
    (d: any) => d.docType === 'bukti_transfer_adm'
  );

  const bucket = String(config?.driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');

  const newApplicant = {
    id: `santri-${Date.now()}`,
    registrationNumber,
    fullName: payload.fullName,
    nik: payload.nik,
    nisn: payload.nisn || '-',
    gender: payload.gender || 'Putra',
    level: payload.level || 'MTs',
    birthPlace: payload.birthPlace || '',
    birthDate: payload.birthDate || '',
    parentName: payload.parentName || '',
    whatsapp: payload.whatsapp,
    email: payload.email || '',
    address: payload.address || '',
    previousSchool: payload.previousSchool || '',
    bsiVaNumber: payload.bsiVaNumber || `90012027${padded}`,
    examQueueNumber:
      payload.examQueueNumber ||
      (hasTransferDoc ? computeNextExamQueueNumber(list) : undefined),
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
    agreementAcceptedAt: payload.agreementAccepted ? payload.agreementAcceptedAt || now : undefined,
    agreementStatementSnapshot: payload.agreementStatementSnapshot || '',
    driveDossierFileId: payload.driveDossierFileId || '',
    driveDossierLink: payload.driveDossierLink || '',
    waSentStatus: 'Belum Dikirim',
    createdAt: now,
    updatedAt: now
  };

  const dossierSaved = await writeApplicantDossierToSupabase(newApplicant, bucket);
  if (!newApplicant.driveDossierFileId) newApplicant.driveDossierFileId = dossierSaved.fileId;
  if (!newApplicant.driveDossierLink) newApplicant.driveDossierLink = dossierSaved.webViewLink;

  list.unshift(newApplicant);
  const storeSnap = (await readSupabaseJson(CLOUD_STORE_SNAPSHOT, bucket)) || {};
  const nextStoreSnap = {
    ...storeSnap,
    config,
    applicants: list,
    _meta: {
      ...(storeSnap._meta || {}),
      schemaVersion: 4,
      lastSavedAt: now,
      deletedApplicantIds: deletedMap
    }
  };
  await Promise.all([
    writeSupabaseJson(
      CLOUD_APPLICANTS_SNAPSHOT,
      {
        updatedAt: now,
        applicants: list,
        deletedApplicantIds: deletedMap
      },
      bucket
    ),
    writeSupabaseJson(CLOUD_STORE_SNAPSHOT, nextStoreSnap, bucket)
  ]);

  res.status(201).json({
    applicant: newApplicant,
    supabaseAdminAccount: SUPABASE_ADMIN_EMAIL,
    message: `Pendaftaran berhasil & tersimpan ke Supabase (${SUPABASE_ADMIN_EMAIL})! Nomor Pendaftaran Anda adalah ${registrationNumber}`
  });
});

router.put('/applicants/:id', async (req, res) => {
  const [cfgSnap, appsSnap] = await Promise.all([
    readSupabaseJson(CLOUD_CONFIG_SNAPSHOT),
    readSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT)
  ]);
  const config = cfgSnap ? { ...DEFAULT_CONFIG, ...cfgSnap } : DEFAULT_CONFIG;
  const isAdmin = verifyAdminHeader(req);
  if (!isAdmin) {
    const errMsg = getPublicRegistrationWindowError(config);
    if (errMsg) return res.status(403).json({ error: errMsg });
  }

  const list: any[] = Array.isArray(appsSnap?.applicants) ? [...appsSnap.applicants] : [];
  const deletedMap: Record<string, string> = appsSnap?.deletedApplicantIds || {};
  const { id } = req.params;
  const idx = list.findIndex((a) => a.id === id || a.registrationNumber === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Data pendaftar tidak ditemukan.' });
  }

  const existing = list[idx];
  const updates = req.body || {};
  const mergedDocs = Array.isArray(updates.documents) ? updates.documents : existing.documents;
  const transferDoc = (mergedDocs || []).find((d: any) => d.docType === 'bukti_transfer_adm');
  const hasTransfer =
    Boolean(updates.paymentProofUrl) || Boolean(existing.paymentProofUrl) || Boolean(transferDoc);
  const now = new Date().toISOString();

  const updatedApplicant = {
    ...existing,
    ...updates,
    id: existing.id,
    registrationNumber: existing.registrationNumber,
    documents: mergedDocs,
    examQueueNumber:
      updates.examQueueNumber ??
      existing.examQueueNumber ??
      (hasTransfer ? computeNextExamQueueNumber(list) : undefined),
    paymentProofUrl:
      updates.paymentProofUrl ??
      transferDoc?.driveWebViewLink ??
      transferDoc?.localDataUrl ??
      existing.paymentProofUrl,
    updatedAt: now
  };

  const bucket = String(config?.driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');
  const dossierSaved = await writeApplicantDossierToSupabase(updatedApplicant, bucket);
  if (!updatedApplicant.driveDossierFileId) updatedApplicant.driveDossierFileId = dossierSaved.fileId;
  if (!updatedApplicant.driveDossierLink) updatedApplicant.driveDossierLink = dossierSaved.webViewLink;

  list[idx] = updatedApplicant;
  const storeSnap = (await readSupabaseJson(CLOUD_STORE_SNAPSHOT, bucket)) || {};
  const nextStoreSnap = {
    ...storeSnap,
    config,
    applicants: list,
    _meta: {
      ...(storeSnap._meta || {}),
      schemaVersion: 4,
      lastSavedAt: now,
      deletedApplicantIds: deletedMap
    }
  };
  await Promise.all([
    writeSupabaseJson(
      CLOUD_APPLICANTS_SNAPSHOT,
      {
        updatedAt: now,
        applicants: list,
        deletedApplicantIds: deletedMap
      },
      bucket
    ),
    writeSupabaseJson(CLOUD_STORE_SNAPSHOT, nextStoreSnap, bucket)
  ]);

  res.json({
    applicant: updatedApplicant,
    supabaseAdminAccount: SUPABASE_ADMIN_EMAIL,
    message: `Data calon santri berhasil diperbarui & tersimpan ke Supabase (${SUPABASE_ADMIN_EMAIL}).`
  });
});

router.delete('/admin/applicants/:id', async (req, res) => {
  if (!verifyAdminHeader(req)) {
    return res.status(403).json({ error: 'Akses ditolak: Kode otorisasi Admin tidak valid.' });
  }
  const appsSnap = await readSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT);
  const list: any[] = Array.isArray(appsSnap?.applicants) ? appsSnap.applicants : [];
  const now = new Date().toISOString();
  const nextList = list.filter((a) => a.id !== req.params.id);
  const deletedMap = {
    ...(appsSnap?.deletedApplicantIds || {}),
    [req.params.id]: now
  };
  await writeSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT, {
    updatedAt: now,
    applicants: nextList,
    deletedApplicantIds: deletedMap
  });
  res.json({ success: true });
});

router.get('/admin/versions', async (req, res) => {
  if (!verifyAdminHeader(req)) {
    return res.status(403).json({ error: 'Akses ditolak.' });
  }
  const snap = await readSupabaseJson(CLOUD_VERSIONS_SNAPSHOT);
  const versions = Array.isArray(snap?.versions) ? snap.versions : BASELINE_VERSIONS;
  res.json({
    currentVersion: versions[0]?.versionTag || 'v2027.9.2',
    buildFingerprint: 'vercel-cloud',
    schemaVersion: 4,
    versions
  });
});

router.post('/admin/versions', async (req, res) => {
  if (!verifyAdminHeader(req)) {
    return res.status(403).json({ error: 'Akses ditolak.' });
  }
  const { versionTag, title, category = 'Pembaruan Fitur', summary, changes } = req.body || {};
  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: 'Judul catatan pembaruan wajib diisi.' });
  }
  const snap = await readSupabaseJson(CLOUD_VERSIONS_SNAPSHOT);
  const existingVersions: any[] = Array.isArray(snap?.versions)
    ? [...snap.versions]
    : [...BASELINE_VERSIONS];
  const topTag = String(existingVersions[0]?.versionTag || 'v2027.9.2');
  const m = topTag.match(/^v?(\d+)\.(\d+)\.(\d+)$/);
  const autoTag = m ? `v${m[1]}.${m[2]}.${Number(m[3]) + 1}` : 'v2027.9.3';
  const cleanChanges = Array.isArray(changes)
    ? changes.map((c: any) => String(c || '').trim()).filter(Boolean)
    : [];
  const now = new Date().toISOString();
  const entry = {
    id: `ver-${Date.now()}`,
    versionTag: versionTag && String(versionTag).trim() ? String(versionTag).trim() : autoTag,
    title: String(title).trim(),
    category: String(category || 'Pembaruan Fitur'),
    summary: summary && String(summary).trim() ? String(summary).trim() : String(title).trim(),
    changes: cleanChanges.length > 0 ? cleanChanges : [String(title).trim()],
    source: 'manual_admin',
    buildFingerprint: 'vercel-cloud',
    recordedAt: now,
    recordedBy: 'Panitia PSB (Admin)'
  };
  const nextVersions = [entry, ...existingVersions];
  await writeSupabaseJson(CLOUD_VERSIONS_SNAPSHOT, {
    updatedAt: now,
    currentVersion: entry.versionTag,
    versions: nextVersions
  });
  res.status(201).json({
    entry,
    currentVersion: entry.versionTag,
    versions: nextVersions
  });
});

router.delete('/admin/versions/:id', async (req, res) => {
  if (!verifyAdminHeader(req)) {
    return res.status(403).json({ error: 'Akses ditolak.' });
  }
  const snap = await readSupabaseJson(CLOUD_VERSIONS_SNAPSHOT);
  const list: any[] = Array.isArray(snap?.versions) ? snap.versions : [...BASELINE_VERSIONS];
  if (list.length <= 1) {
    return res.status(400).json({ error: 'Minimal satu catatan versi harus tetap dipertahankan.' });
  }
  const nextVersions = list.filter((v) => v.id !== req.params.id);
  await writeSupabaseJson(CLOUD_VERSIONS_SNAPSHOT, {
    updatedAt: new Date().toISOString(),
    currentVersion: nextVersions[0]?.versionTag || 'v2027.9.2',
    versions: nextVersions
  });
  res.json({
    currentVersion: nextVersions[0]?.versionTag || 'v2027.9.2',
    versions: nextVersions
  });
});

router.get('/admin/backup/meta', async (req, res) => {
  if (!verifyAdminHeader(req)) {
    return res.status(403).json({ error: 'Akses ditolak.' });
  }
  const [cfgSnap, appsSnap, versSnap, waSnap] = await Promise.all([
    readSupabaseJson(CLOUD_CONFIG_SNAPSHOT),
    readSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT),
    readSupabaseJson(CLOUD_VERSIONS_SNAPSHOT),
    readSupabaseJson(CLOUD_WA_SNAPSHOT)
  ]);
  const versions = Array.isArray(versSnap?.versions) ? versSnap.versions : BASELINE_VERSIONS;
  res.json({
    persistenceMeta: {
      schemaVersion: 4,
      lastSavedAt: cfgSnap?.updatedAt || new Date().toISOString(),
      backupCount: 1,
      supabaseRemoteConfigured: Boolean(serverSupabase),
      totalApplicants: Array.isArray(appsSnap?.applicants) ? appsSnap.applicants.length : 0,
      totalWaQueue: Array.isArray(waSnap?.waQueue) ? waSnap.waQueue.length : 0,
      appliedMigrationsCount: 5,
      currentWebVersion: versions[0]?.versionTag || 'v2027.9.2',
      totalVersionLogs: versions.length
    }
  });
});

router.post('/supabase/connect', async (req, res) => {
  const bucketName = String(req.body?.bucketName || DEFAULT_SUPABASE_BUCKET)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');
  if (serverSupabase) {
    try {
      await serverSupabase.storage.createBucket(bucketName, { public: true });
    } catch {
      // Bucket may already exist
    }
  }
  res.json({
    connected: Boolean(serverSupabase),
    adminEmail: req.body?.adminEmail || SUPABASE_ADMIN_EMAIL,
    bucketName
  });
});

router.post('/supabase/storage/upload', async (req, res) => {
  try {
    if (!serverSupabase) {
      return res.status(503).json({ error: 'Supabase belum dikonfigurasi pada server.' });
    }
    const {
      bucketName = DEFAULT_SUPABASE_BUCKET,
      fileName,
      mimeType = 'application/octet-stream',
      fileSize = 0,
      dataUrl
    } = req.body || {};
    if (!fileName || !dataUrl) {
      return res.status(400).json({ error: 'Nama berkas dan payload tidak boleh kosong.' });
    }
    const cleanBucket = String(bucketName)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-');
    const safeFileName = String(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
    const base64Part = String(dataUrl).includes(',') ? String(dataUrl).split(',')[1] : String(dataUrl);
    const buffer = Buffer.from(base64Part, 'base64');

    const uploadOpts = {
      contentType: mimeType,
      cacheControl: safeFileName.endsWith('.json') ? '0' : '3600',
      upsert: true
    };
    let { error } = await serverSupabase.storage
      .from(cleanBucket)
      .upload(safeFileName, buffer, uploadOpts);
    if (error && /bucket.*not.*found|not found/i.test(error.message || '')) {
      await serverSupabase.storage.createBucket(cleanBucket, { public: true });
      const retry = await serverSupabase.storage
        .from(cleanBucket)
        .upload(safeFileName, buffer, uploadOpts);
      error = retry.error;
    }
    if (error) {
      return res.status(500).json({ error: error.message });
    }
    const { data: pubData } = serverSupabase.storage.from(cleanBucket).getPublicUrl(safeFileName);
    return res.json({
      id: `${cleanBucket}/${safeFileName}`,
      name: safeFileName,
      bucketName: cleanBucket,
      adminEmail: SUPABASE_ADMIN_EMAIL,
      mimeType,
      webViewLink: pubData.publicUrl,
      createdTime: new Date().toISOString(),
      size: String(buffer.length || fileSize)
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Gagal mengunggah berkas ke Supabase.' });
  }
});

router.get('/supabase/diagnose', async (req, res) => {
  if (!verifyAdminHeader(req)) {
    return res.status(403).json({ error: 'Akses ditolak.' });
  }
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
      'Environment Variable SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY (atau SUPABASE_ANON_KEY) belum diatur di Vercel / server.';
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
        const retry = await serverSupabase.storage.from(bucketName).upload('_health.json', buffer, {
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

app.use('/api', router);
app.use('/', router);

export default app;
