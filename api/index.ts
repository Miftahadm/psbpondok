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

// Stored strictly in Supabase table psb_sync_state (never in public storage bucket)
const PRIVATE_STAFF_TABLE_KEY = '_private_staff_accounts';
const PRIVATE_AUDIT_TABLE_KEY = '_private_audit_logs';
const PRIVATE_WA_CFG_TABLE_KEY = '_private_whatsapp_config';

type StaffRole = 'admin_utama' | 'verifikator' | 'bendahara' | 'penguji' | 'pimpinan';
const ALL_STAFF_ROLES: StaffRole[] = [
  'admin_utama',
  'verifikator',
  'bendahara',
  'penguji',
  'pimpinan'
];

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

function hashStaffPin(pin: string): { salt: string; pinHash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const pinHash = crypto.scryptSync(pin, salt, 64).toString('hex');
  return { salt, pinHash };
}

function verifyStaffPin(pin: string, salt: string, storedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(pin, salt, 64);
    const expected = Buffer.from(storedHash, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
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

function parseAuthSession(req: express.Request): AuthSessionPayload | null {
  const authHeader = String(req.headers.authorization || '');
  if (authHeader.startsWith('Bearer ')) {
    const verified = verifySessionToken(authHeader.slice(7).trim());
    if (verified && ALL_STAFF_ROLES.includes(verified.role)) return verified;
  }
  const pin = req.headers['x-admin-password'] || (req.body && req.body.adminPassword);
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

const DEFAULT_WA_AUTO_EVENTS = {
  onRegister: true,
  onDocRevision: true,
  onAdm300Verified: true,
  onGraduated: true,
  onReRegVerified: true
};

const DEFAULT_CONFIG = {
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

async function readSupabaseTableJson<T = any>(id: string): Promise<T | null> {
  if (!serverSupabase) return null;
  try {
    const { data, error } = await serverSupabase
      .from('psb_sync_state')
      .select('payload')
      .eq('id', id)
      .maybeSingle();
    if (!error && data?.payload && typeof data.payload === 'object') {
      return data.payload as T;
    }
  } catch {
    // ignore
  }
  return null;
}

async function writeSupabaseTableJson(id: string, payload: unknown): Promise<boolean> {
  if (!serverSupabase) return false;
  try {
    const { error } = await serverSupabase.from('psb_sync_state').upsert(
      {
        id,
        payload,
        updated_at: new Date().toISOString()
      },
      { onConflict: 'id' }
    );
    return !error;
  } catch {
    return false;
  }
}

async function readSupabaseJson<T = any>(
  fileName: string,
  bucket = DEFAULT_SUPABASE_BUCKET
): Promise<T | null> {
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

function stripPrivateConfigFields(raw: any) {
  if (!raw || typeof raw !== 'object') return DEFAULT_CONFIG;
  const { infoLinks: _i, gallery: _g, quotaConfig: _q, ...rest } = raw;
  const cleanedHeroSub =
    typeof rest.heroSubheading === 'string'
      ? rest.heroSubheading
          .replace(/\s*Seluruh data pendaftar tersimpan otomatis di Supabase\s*\([^)]*\)\.?/gi, '')
          .trim() || DEFAULT_CONFIG.heroSubheading
      : DEFAULT_CONFIG.heroSubheading;
  return {
    ...DEFAULT_CONFIG,
    ...rest,
    heroSubheading: cleanedHeroSub
  };
}

function computeDefaultTotalFee(level: string): number {
  const l = String(level || '').toUpperCase();
  if (l.includes('MA')) return 9500000;
  if (l.includes('SD')) return 8500000;
  return 9000000;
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

function formatApiWitaDateTime(isoStr?: string): string {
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
  const openMs = config.registrationOpenDate ? new Date(config.registrationOpenDate).getTime() : NaN;
  const closeMs = config.registrationCloseDate ? new Date(config.registrationCloseDate).getTime() : NaN;
  if (!isNaN(openMs) && nowMs < openMs) {
    const openWita = formatApiWitaDateTime(config.registrationOpenDate);
    return `Waktu mulai pendaftaran belum tiba (dibuka mulai ${openWita}). Aplikasi saat ini hanya dapat dilihat oleh publik dan belum dapat menerima input data (kecuali Admin).`;
  }
  if (!isNaN(closeMs) && nowMs >= closeMs) {
    const closeWita = formatApiWitaDateTime(config.registrationCloseDate);
    return `Pendaftaran Berakhir pada ${closeWita}. Waktu pendaftaran telah selesai sehingga publik tidak dapat lagi menginput atau mengubah data (kecuali Admin).`;
  }
  return null;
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

function renderWaTemplateMessage(
  applicant: any,
  config: any,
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
      `Mohon transfer ke *BSI 7177124359 a.n. Pondok Pesantren Trubus Iman* lalu unggah bukti melalui menu *Cek Status PSB*.`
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
      `• Jadwal : Sabtu, 27 Maret 2027`
    ].join('\n');
  }
  if (templateName === 'Konfirmasi Pendaftaran PSB') {
    return [
      `*KONFIRMASI PENDAFTARAN PSB ${acadYear}*`,
      `*${instName.toUpperCase()}*`,
      '',
      `Assalamu'alaikum Wr. Wb. Bapak/Ibu *${applicant.parentName || 'Wali Santri'}*,`,
      `Data pendaftaran ananda *${applicant.fullName}* telah kami terima:`,
      `• No. Pendaftaran : *${applicant.registrationNumber}*`,
      `• Jenjang & Kategori : ${applicant.level} (${applicant.gender})`,
      `• Rekening BSI-VA : *${bsiVa}*`
    ].join('\n');
  }
  if (templateName === 'Perbaikan Berkas PSB') {
    return [
      `*PEMBERITAHUAN PERBAIKAN BERKAS PSB ${acadYear}*`,
      `*${instName.toUpperCase()}*`,
      '',
      `Assalamu'alaikum Wr. Wb. Bapak/Ibu *${applicant.parentName || 'Wali Santri'}*,`,
      `Berkas ananda *${applicant.fullName}* (${applicant.registrationNumber}) berstatus *PERLU PERBAIKAN*. Silakan lengkapi via menu *Edit Formulir*.`
    ].join('\n');
  }
  if (templateName === 'Verifikasi Adm. 300 & Nomor Tes') {
    return [
      `*VERIFIKASI ADM. PSB 300 & KARTU TES MASUK*`,
      `*${instName.toUpperCase()}* _(${acadYear})_`,
      '',
      `Pembayaran Rp 300.000 ananda *${applicant.fullName}* (${applicant.registrationNumber}) *TERVERIFIKASI*. Nomor Urut Tes: *${applicant.examQueueNumber || '-'}*.`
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
      '',
      `Daftar ulang ananda *${applicant.fullName}* (${applicant.registrationNumber}) terverifikasi (*${applicant.reRegistration?.status || 'Cicilan'}*: Rp ${paid} / Rp ${total}).`,
      applicant.reRegistration?.asramaRoom ? `Asrama: *${applicant.reRegistration.asramaRoom}*` : ''
    ]
      .filter(Boolean)
      .join('\n');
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
    `Yth. Bapak/Ibu *${applicant.parentName || 'Wali Santri'}*,`,
    `• No. Pendaftaran : *${applicant.registrationNumber}*`,
    `• Nama Lengkap : *${applicant.fullName}*`,
    `• Nilai Ujian : ${scoreText}`,
    `• Status Kelulusan : *${String(applicant.graduationStatus || 'Belum Ditentukan').toUpperCase()}*`,
    `• Rekening BSI-VA : *${bsiVa}*`
  ].join('\n');
}

async function appendAuditLogRemote(entry: {
  actorName: string;
  actorRole: string;
  action: string;
  target?: string;
  details?: string;
}) {
  const existing = (await readSupabaseTableJson<{ logs: any[] }>(PRIVATE_AUDIT_TABLE_KEY)) || {
    logs: []
  };
  const nextLogs = [
    {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      ...entry
    },
    ...(Array.isArray(existing.logs) ? existing.logs : [])
  ].slice(0, 500);
  await writeSupabaseTableJson(PRIVATE_AUDIT_TABLE_KEY, { logs: nextLogs });
}

async function dispatchSingleWaItem(item: any, cfg: any): Promise<{ ok: boolean; error?: string }> {
  const token = process.env.WHATSAPP_API_TOKEN || cfg?.apiToken || '';
  const mode = cfg?.providerMode || 'manual_wa_me';
  const phone62 = formatWaPhone62(item.whatsapp);
  if (!phone62) return { ok: false, error: 'Nomor WhatsApp penerima kosong/tidak valid.' };
  if (mode === 'manual_wa_me' || !token) return { ok: false, error: 'MANUAL_QUEUE_ONLY' };

  if (mode === 'meta_cloud_api') {
    const phoneId = String(cfg.phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '').replace(
      /[^a-zA-Z0-9_-]/g,
      ''
    );
    if (!phoneId) return { ok: false, error: 'Phone Number ID Meta WhatsApp Cloud API belum diatur.' };
    try {
      const resp = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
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
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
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

async function triggerAutoWaEventRemote(
  applicant: any,
  config: any,
  bucket: string,
  eventKey: 'onRegister' | 'onDocRevision' | 'onAdm300Verified' | 'onGraduated' | 'onReRegVerified',
  templateName: string
) {
  if (!applicant?.whatsapp) return;
  const waCfg = (await readSupabaseTableJson<any>(PRIVATE_WA_CFG_TABLE_KEY)) || {
    providerMode: 'manual_wa_me',
    autoEvents: DEFAULT_WA_AUTO_EVENTS
  };
  const autoEvents = waCfg.autoEvents || DEFAULT_WA_AUTO_EVENTS;
  if (autoEvents[eventKey] === false) return;

  const waSnap = (await readSupabaseJson<{ waQueue?: any[] }>(CLOUD_WA_SNAPSHOT, bucket)) || {
    waQueue: []
  };
  const now = new Date();
  const qItem: any = {
    id: `waq-auto-${now.getTime()}-${applicant.id}`,
    applicantId: applicant.id,
    registrationNumber: applicant.registrationNumber,
    recipientName: applicant.fullName,
    whatsapp: applicant.whatsapp,
    templateName,
    message: renderWaTemplateMessage(applicant, config, templateName),
    status: 'Antrean',
    queuedAt: now.toISOString()
  };

  const dispatchResult = await dispatchSingleWaItem(qItem, waCfg);
  if (dispatchResult.ok) {
    qItem.status = 'Sudah Dikirim';
    qItem.sentAt = now.toISOString();
    applicant.waSentStatus = 'Sudah Dikirim';
    applicant.waSentAt = qItem.sentAt;
    applicant.waLastTemplate = templateName;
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

  const nextQueue = [qItem, ...(Array.isArray(waSnap.waQueue) ? waSnap.waQueue : [])];
  await writeSupabaseJson(CLOUD_WA_SNAPSHOT, { updatedAt: now.toISOString(), waQueue: nextQueue }, bucket);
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

  const rawConfig =
    cfgSnap && cfgSnap.institutionName
      ? cfgSnap
      : storeSnap?.config
      ? storeSnap.config
      : DEFAULT_CONFIG;
  const config = stripPrivateConfigFields(rawConfig);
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

  const latestRevisionTs = Math.max(
    config.updatedAt ? new Date(config.updatedAt).getTime() || 0 : 0,
    appsSnap?.updatedAt ? new Date(appsSnap.updatedAt).getTime() || 0 : 0,
    versSnap?.updatedAt ? new Date(versSnap.updatedAt).getTime() || 0 : 0
  );

  res.json({
    config,
    serverTime: new Date().toISOString(),
    totalApplicants: applicants.length,
    liveRevision: latestRevisionTs || Date.now(),
    persistenceMeta: {
      schemaVersion: 5,
      lastSavedAt: config.updatedAt || new Date().toISOString(),
      backupCount: 1,
      supabaseRemoteConfigured: Boolean(serverSupabase),
      totalApplicants: applicants.length,
      totalWaQueue: Array.isArray(storeSnap?.waQueue) ? storeSnap.waQueue.length : 0,
      appliedMigrationsCount: 11,
      currentWebVersion: versions[0]?.versionTag || 'v2027.9.2',
      totalVersionLogs: versions.length,
      liveRevision: latestRevisionTs || Date.now()
    }
  });
});

router.get('/live/status', async (_req, res) => {
  const [cfgSnap, appsSnap, versSnap] = await Promise.all([
    readSupabaseJson(CLOUD_CONFIG_SNAPSHOT),
    readSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT),
    readSupabaseJson(CLOUD_VERSIONS_SNAPSHOT)
  ]);
  const cfgTs = cfgSnap?.updatedAt ? new Date(cfgSnap.updatedAt).getTime() || 0 : 0;
  const appTs = appsSnap?.updatedAt ? new Date(appsSnap.updatedAt).getTime() || 0 : 0;
  const verTs = versSnap?.updatedAt ? new Date(versSnap.updatedAt).getTime() || 0 : 0;
  const rev = Math.max(cfgTs, appTs, verTs, 1);
  const versions = Array.isArray(versSnap?.versions) ? versSnap.versions : BASELINE_VERSIONS;
  res.json({
    ok: true,
    revision: rev,
    lastSyncAt: new Date(rev).toISOString(),
    configUpdatedAt: cfgSnap?.updatedAt || '',
    currentWebVersion: versions[0]?.versionTag || 'v2027.9.2',
    buildFingerprint: 'vercel-cloud',
    totalApplicants: Array.isArray(appsSnap?.applicants) ? appsSnap.applicants.length : 0
  });
});

router.get('/applicants/check-nik', async (req, res) => {
  const rawNik = String(req.query.nik || '').replace(/\D/g, '');
  if (rawNik.length < 16) return res.json({ exists: false });
  const appsSnap = await readSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT);
  const applicants = Array.isArray(appsSnap?.applicants) ? appsSnap.applicants : [];
  const found = applicants.find(
    (a: any) => String(a?.nik || '').replace(/\D/g, '') === rawNik
  );
  if (!found) return res.json({ exists: false });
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

router.post('/admin/verify', async (req, res) => {
  const { password, username } = req.body || {};
  const cleanPin = String(password ?? '').trim();
  const cleanUser = String(username ?? '').trim().toLowerCase();

  if (cleanUser && cleanUser !== 'admin' && cleanUser !== 'admin_utama') {
    const staffSnap = (await readSupabaseTableJson<{ staff: any[] }>(PRIVATE_STAFF_TABLE_KEY)) || {
      staff: []
    };
    const account = (staffSnap.staff || []).find(
      (s: any) => s.isActive !== false && String(s.username || '').toLowerCase() === cleanUser
    );
    if (account && verifyStaffPin(cleanPin, account.salt, account.pinHash)) {
      account.lastLoginAt = new Date().toISOString();
      await writeSupabaseTableJson(PRIVATE_STAFF_TABLE_KEY, staffSnap);
      await appendAuditLogRemote({
        actorName: account.fullName,
        actorRole: account.role,
        action: 'LOGIN_PANITIA',
        target: account.username,
        details: `Login berhasil dengan peran ${account.role}`
      });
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

  if (isValidAdminPassword(cleanPin)) {
    await appendAuditLogRemote({
      actorName: 'Administrator Utama PSB',
      actorRole: 'admin_utama',
      action: 'LOGIN_PANITIA',
      target: 'admin_utama',
      details: 'Login Administrator Utama menggunakan PIN Otorisasi'
    });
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

router.put('/admin/config', async (req, res) => {
  const actor = requireStaffRole(req, res, ['admin_utama']);
  if (!actor) return;
  const { config } = req.body || {};
  if (!config) {
    return res.status(400).json({ error: 'Payload konfigurasi tidak ditemukan.' });
  }
  const nowIso = new Date().toISOString();
  const nextConfig = stripPrivateConfigFields({
    ...config,
    updatedAt: nowIso,
    driveConfig: {
      ...DEFAULT_CONFIG.driveConfig,
      ...(config.driveConfig || {}),
      connectedAdminEmail: SUPABASE_ADMIN_EMAIL,
      lastSyncedAt: nowIso
    }
  });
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
      schemaVersion: 5,
      lastSavedAt: nowIso,
      configUpdatedAt: nowIso
    }
  };

  const [cfgWrite] = await Promise.all([
    writeSupabaseJson(CLOUD_CONFIG_SNAPSHOT, nextConfig, bucket),
    writeSupabaseJson(CLOUD_STORE_SNAPSHOT, nextStore, bucket),
    writeSupabaseJson(REMOTE_STORE_SNAPSHOT, nextStore, bucket),
    appendAuditLogRemote({
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'UPDATE_CONFIG',
      target: 'PSBConfig',
      details: 'Pembaruan pengaturan portal oleh Admin Utama'
    })
  ]);

  res.json({
    config: nextConfig,
    serverTime: nowIso,
    ephemeralOnly: !serverSupabase,
    supabaseConfigured: Boolean(serverSupabase),
    supabaseSaved: cfgWrite.ok,
    supabaseError: cfgWrite.ok ? undefined : cfgWrite.error,
    persistenceMeta: {
      schemaVersion: 5,
      lastSavedAt: nowIso,
      backupCount: 1,
      supabaseRemoteConfigured: Boolean(serverSupabase),
      totalApplicants: Array.isArray(nextStore.applicants) ? nextStore.applicants.length : 0,
      totalWaQueue: Array.isArray(nextStore.waQueue) ? nextStore.waQueue.length : 0,
      appliedMigrationsCount: 11,
      currentWebVersion:
        nextStore.versionHistory?.[0]?.versionTag || BASELINE_VERSIONS[0].versionTag,
      totalVersionLogs: Array.isArray(nextStore.versionHistory)
        ? nextStore.versionHistory.length
        : BASELINE_VERSIONS.length
    }
  });
});

router.get('/admin/applicants', async (req, res) => {
  if (!requireStaffRole(req, res, ALL_STAFF_ROLES)) return;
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
  const config = stripPrivateConfigFields(cfgSnap);
  const staffActor = parseAuthSession(req);
  const canBypassLock = Boolean(
    staffActor && (staffActor.role === 'admin_utama' || staffActor.role === 'verifikator')
  );
  if (!canBypassLock) {
    const errMsg = getPublicRegistrationWindowError(config);
    if (errMsg) return res.status(403).json({ error: errMsg });
  }

  const payload = req.body || {};
  if (!payload.fullName || !payload.nik || !payload.whatsapp) {
    return res.status(400).json({ error: 'Nama Lengkap, NIK, dan Nomor WhatsApp wajib diisi.' });
  }

  const list: any[] = Array.isArray(appsSnap?.applicants) ? [...appsSnap.applicants] : [];
  const cleanNik = String(payload.nik).replace(/\D/g, '');
  if (cleanNik.length >= 16) {
    const dup = list.find((a) => String(a?.nik || '').replace(/\D/g, '') === cleanNik);
    if (dup) {
      return res.status(409).json({
        error: `NIK ${payload.nik} sudah terdaftar dengan Nomor Pendaftaran ${dup.registrationNumber}. Gunakan menu "Edit Formulir" atau "Cek PSB".`,
        duplicateRegistrationNumber: dup.registrationNumber
      });
    }
  }

  const targetLevel = payload.level || 'MTs';
  const targetGender = payload.gender || 'Putra';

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

  await triggerAutoWaEventRemote(
    newApplicant,
    config,
    bucket,
    'onRegister',
    'Konfirmasi Pendaftaran PSB'
  );
  await appendAuditLogRemote({
    actorName: staffActor?.fullName || payload.parentName || payload.fullName,
    actorRole: staffActor?.role || 'public',
    action: 'REGISTER_APPLICANT',
    target: registrationNumber,
    details: `Pendaftaran ${newApplicant.fullName} (${newApplicant.level} ${newApplicant.gender})`
  });

  list.unshift(newApplicant);
  const storeSnap = (await readSupabaseJson(CLOUD_STORE_SNAPSHOT, bucket)) || {};
  const nextStoreSnap = {
    ...storeSnap,
    config,
    applicants: list,
    _meta: {
      ...(storeSnap._meta || {}),
      schemaVersion: 5,
      lastSavedAt: now,
      deletedApplicantIds: deletedMap
    }
  };
  await Promise.all([
    writeSupabaseJson(
      CLOUD_APPLICANTS_SNAPSHOT,
      { updatedAt: now, applicants: list, deletedApplicantIds: deletedMap },
      bucket
    ),
    writeSupabaseJson(CLOUD_STORE_SNAPSHOT, nextStoreSnap, bucket)
  ]);

  res.status(201).json({
    applicant: newApplicant,
    supabaseAdminAccount: SUPABASE_ADMIN_EMAIL,
    message: `Pendaftaran berhasil! Nomor Pendaftaran Anda adalah ${registrationNumber}`
  });
});

router.put('/applicants/:id', async (req, res) => {
  const [cfgSnap, appsSnap] = await Promise.all([
    readSupabaseJson(CLOUD_CONFIG_SNAPSHOT),
    readSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT)
  ]);
  const config = stripPrivateConfigFields(cfgSnap);
  const staffActor = parseAuthSession(req);
  if (staffActor && staffActor.role === 'pimpinan') {
    return res.status(403).json({
      error: 'Akses ditolak: Akun Pimpinan bersifat hanya-baca (monitoring eksekutif).'
    });
  }
  if (!staffActor) {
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
    Boolean(updates.paymentProofUrl) || Boolean(existing.paymentProofUrl) || Boolean(transferDoc);
  const now = new Date().toISOString();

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
      gradedAt: now
    };
    if (finalScore !== undefined && updates.examScore === undefined) {
      nextExamScore = Math.round(finalScore);
    }
  }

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
    const status =
      updates.reRegistration.status ||
      (paidAmount >= totalFee ? 'Lunas' : paidAmount > 0 ? 'Cicilan' : 'Belum Bayar');
    nextReReg = {
      ...(existing.reRegistration || {}),
      ...updates.reRegistration,
      totalFee,
      paidAmount,
      status,
      verifiedByName:
        updates.reRegistration.verifiedByBendahara && !existing.reRegistration?.verifiedByName
          ? staffActor?.fullName
          : updates.reRegistration.verifiedByName ?? existing.reRegistration?.verifiedByName,
      verifiedAt:
        updates.reRegistration.verifiedByBendahara && !existing.reRegistration?.verifiedAt
          ? now
          : updates.reRegistration.verifiedAt ?? existing.reRegistration?.verifiedAt
    };
  }

  const prevStage = Number(existing.currentStage) || 1;
  const nextStage =
    staffActor && updates.currentStage
      ? Number(updates.currentStage)
      : hasTransfer && prevStage < 3
      ? 3
      : prevStage;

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
    examQueueNumber:
      updates.examQueueNumber ??
      existing.examQueueNumber ??
      (hasTransfer ? computeNextExamQueueNumber(list) : undefined),
    paymentProofUrl:
      updates.paymentProofUrl ??
      transferDoc?.driveWebViewLink ??
      transferDoc?.localDataUrl ??
      existing.paymentProofUrl,
    isPaymentVerified:
      canEditPayment && updates.isPaymentVerified !== undefined
        ? Boolean(updates.isPaymentVerified)
        : canEditPayment && updates.currentStage !== undefined
        ? Number(updates.currentStage) >= 4
        : Boolean(existing.isPaymentVerified),
    waSentStatus:
      canEditWaStatus && updates.waSentStatus !== undefined
        ? updates.waSentStatus
        : existing.waSentStatus || 'Belum Dikirim',
    waSentAt: canEditWaStatus && updates.waSentAt !== undefined ? updates.waSentAt : existing.waSentAt,
    documents: mergedDocs,
    currentStage: nextStage,
    verificationStatus:
      canEditVerification && updates.verificationStatus
        ? updates.verificationStatus
        : existing.verificationStatus,
    examScore: nextExamScore,
    examScores: nextExamScores,
    interview:
      (canEditExam || role === 'verifikator') && updates.interview
        ? { ...(existing.interview || {}), ...updates.interview }
        : existing.interview,
    reRegistration: nextReReg,
    graduationStatus:
      canEditExam && updates.graduationStatus ? updates.graduationStatus : existing.graduationStatus,
    updatedAt: now
  };

  const bucket = String(config?.driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');
  const dossierSaved = await writeApplicantDossierToSupabase(updatedApplicant, bucket);
  if (!updatedApplicant.driveDossierFileId) updatedApplicant.driveDossierFileId = dossierSaved.fileId;
  if (!updatedApplicant.driveDossierLink) updatedApplicant.driveDossierLink = dossierSaved.webViewLink;

  if (
    existing.verificationStatus !== 'Perlu Perbaikan' &&
    updatedApplicant.verificationStatus === 'Perlu Perbaikan'
  ) {
    await triggerAutoWaEventRemote(updatedApplicant, config, bucket, 'onDocRevision', 'Perbaikan Berkas PSB');
  }
  if (!existing.isPaymentVerified && updatedApplicant.isPaymentVerified) {
    await triggerAutoWaEventRemote(
      updatedApplicant,
      config,
      bucket,
      'onAdm300Verified',
      'Verifikasi Adm. 300 & Nomor Tes'
    );
  }
  if (
    existing.graduationStatus !== updatedApplicant.graduationStatus &&
    updatedApplicant.graduationStatus !== 'Belum Ditentukan'
  ) {
    await triggerAutoWaEventRemote(
      updatedApplicant,
      config,
      bucket,
      'onGraduated',
      'Pengumuman Kelulusan & BSI-VA'
    );
  }
  if (!existing.reRegistration?.verifiedByBendahara && updatedApplicant.reRegistration?.verifiedByBendahara) {
    await triggerAutoWaEventRemote(
      updatedApplicant,
      config,
      bucket,
      'onReRegVerified',
      'Konfirmasi Daftar Ulang'
    );
  }

  if (staffActor) {
    await appendAuditLogRemote({
      actorName: staffActor.fullName,
      actorRole: staffActor.role,
      action: 'UPDATE_APPLICANT',
      target: updatedApplicant.registrationNumber,
      details: `Pembaruan data ${updatedApplicant.fullName}`
    });
  }

  list[idx] = updatedApplicant;
  const storeSnap = (await readSupabaseJson(CLOUD_STORE_SNAPSHOT, bucket)) || {};
  const nextStoreSnap = {
    ...storeSnap,
    config,
    applicants: list,
    _meta: {
      ...(storeSnap._meta || {}),
      schemaVersion: 5,
      lastSavedAt: now,
      deletedApplicantIds: deletedMap
    }
  };
  await Promise.all([
    writeSupabaseJson(
      CLOUD_APPLICANTS_SNAPSHOT,
      { updatedAt: now, applicants: list, deletedApplicantIds: deletedMap },
      bucket
    ),
    writeSupabaseJson(CLOUD_STORE_SNAPSHOT, nextStoreSnap, bucket)
  ]);

  res.json({
    applicant: updatedApplicant,
    supabaseAdminAccount: SUPABASE_ADMIN_EMAIL,
    message: `Data calon santri berhasil diperbarui & tersimpan ke Supabase.`
  });
});

router.post('/applicants/:id/reregistration', async (req, res) => {
  const [cfgSnap, appsSnap] = await Promise.all([
    readSupabaseJson(CLOUD_CONFIG_SNAPSHOT),
    readSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT)
  ]);
  const config = stripPrivateConfigFields(cfgSnap);
  const staffActor = parseAuthSession(req);
  const list: any[] = Array.isArray(appsSnap?.applicants) ? [...appsSnap.applicants] : [];
  const deletedMap: Record<string, string> = appsSnap?.deletedApplicantIds || {};
  const idx = list.findIndex((a) => a.id === req.params.id || a.registrationNumber === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Data calon santri tidak ditemukan.' });

  const existing = list[idx];
  if (existing.graduationStatus !== 'Lulus Seleksi' && !staffActor) {
    return res.status(403).json({
      error: 'Daftar ulang & ukuran seragam hanya tersedia bagi calon santri berstatus Lulus Seleksi.'
    });
  }

  const body = req.body || {};
  const totalFee = existing.reRegistration?.totalFee || computeDefaultTotalFee(existing.level);
  const paidAmount =
    body.paidAmount !== undefined
      ? Math.max(0, Number(body.paidAmount) || 0)
      : existing.reRegistration?.paidAmount || 0;
  const status = paidAmount >= totalFee ? 'Lunas' : paidAmount > 0 ? 'Cicilan' : 'Belum Bayar';
  const now = new Date().toISOString();

  const updatedApplicant = {
    ...existing,
    reRegistration: {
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
    },
    currentStage: Math.max(Number(existing.currentStage) || 1, 5),
    updatedAt: now
  };

  list[idx] = updatedApplicant;
  const bucket = String(config?.driveConfig?.folderName || DEFAULT_SUPABASE_BUCKET)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');
  await Promise.all([
    writeSupabaseJson(
      CLOUD_APPLICANTS_SNAPSHOT,
      { updatedAt: now, applicants: list, deletedApplicantIds: deletedMap },
      bucket
    ),
    appendAuditLogRemote({
      actorName: staffActor?.fullName || existing.parentName || existing.fullName,
      actorRole: staffActor?.role || 'public',
      action: 'SUBMIT_REREGISTRATION',
      target: existing.registrationNumber,
      details: `Daftar ulang ${existing.fullName}: Rp ${paidAmount.toLocaleString('id-ID')} (${status})`
    })
  ]);

  res.json({
    applicant: updatedApplicant,
    message: 'Data daftar ulang, bukti pembayaran, dan ukuran seragam berhasil disimpan.'
  });
});

router.post('/admin/selection/auto-assign-rooms', async (req, res) => {
  const actor = requireStaffRole(req, res, ['admin_utama', 'penguji', 'verifikator']);
  if (!actor) return;
  const appsSnap = await readSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT);
  const list: any[] = Array.isArray(appsSnap?.applicants) ? [...appsSnap.applicants] : [];
  const deletedMap: Record<string, string> = appsSnap?.deletedApplicantIds || {};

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
  const totalSlots = roomList.length * sessionList.length;

  let assignedCount = 0;
  let slotIdx = 0;
  let countInSlot = 0;
  const now = new Date().toISOString();

  const updatedList = list.map((a) => {
    const eligible =
      !onlyPaidOrVerified ||
      a.isPaymentVerified ||
      Boolean(a.examQueueNumber) ||
      a.verificationStatus === 'Terverifikasi';
    if (!eligible) return a;
    if (!overwriteExisting && a.interview?.room) return a;
    const sIdx = Math.floor(slotIdx / roomList.length) % sessionList.length;
    const rIdx = slotIdx % roomList.length;
    assignedCount++;
    countInSlot++;
    if (countInSlot >= capPerSlot) {
      countInSlot = 0;
      slotIdx = (slotIdx + 1) % totalSlots;
    }
    return {
      ...a,
      interview: {
        ...(a.interview || {}),
        room: roomList[rIdx],
        sessionTime: sessionList[sIdx],
        interviewDate,
        examinerName: examinerList[rIdx % examinerList.length]
      },
      updatedAt: now
    };
  });

  await Promise.all([
    writeSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT, {
      updatedAt: now,
      applicants: updatedList,
      deletedApplicantIds: deletedMap
    }),
    appendAuditLogRemote({
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'AUTO_ASSIGN_ROOMS',
      target: `${assignedCount} peserta`,
      details: `Pembagian ${roomList.length} ruang x ${sessionList.length} sesi`
    })
  ]);

  res.json({ assignedCount, applicants: updatedList });
});

router.post('/admin/qr/verify', async (req, res) => {
  const actor = requireStaffRole(req, res, ALL_STAFF_ROLES);
  if (!actor) return;
  const appsSnap = await readSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT);
  const list: any[] = Array.isArray(appsSnap?.applicants) ? [...appsSnap.applicants] : [];
  const deletedMap: Record<string, string> = appsSnap?.deletedApplicantIds || {};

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
  const idx = list.findIndex(
    (a) =>
      String(a.registrationNumber || '').toLowerCase() === lookupKey.toLowerCase() ||
      String(a.examQueueNumber || '').toLowerCase() === lookupKey.toLowerCase()
  );
  if (idx === -1) {
    return res.status(404).json({
      valid: false,
      error: `Data santri dengan kode "${lookupKey}" tidak ditemukan dalam sistem.`
    });
  }
  let applicant = list[idx];
  if (markAttended) {
    if (!['admin_utama', 'penguji', 'verifikator'].includes(actor.role)) {
      return res.status(403).json({
        valid: false,
        error: `Peran "${actor.role}" tidak memiliki izin mencatat kehadiran.`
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
    list[idx] = applicant;
    await Promise.all([
      writeSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT, {
        updatedAt: now,
        applicants: list,
        deletedApplicantIds: deletedMap
      }),
      appendAuditLogRemote({
        actorName: actor.fullName,
        actorRole: actor.role,
        action: 'QR_CHECKIN_ATTENDANCE',
        target: applicant.registrationNumber,
        details: `Absensi QR hadir: ${applicant.fullName}`
      })
    ]);
  }
  res.json({
    valid: true,
    docType,
    applicant,
    message: markAttended
      ? `Kehadiran ${applicant.fullName} (${applicant.registrationNumber}) berhasil dicatat.`
      : `Dokumen ${docType === 'GRAD' ? 'Surat Kelulusan' : 'Kartu Tes'} milik ${applicant.fullName} VALID.`
  });
});

router.get('/admin/staff', async (req, res) => {
  if (!requireStaffRole(req, res, ['admin_utama'])) return;
  const staffSnap = (await readSupabaseTableJson<{ staff: any[] }>(PRIVATE_STAFF_TABLE_KEY)) || {
    staff: []
  };
  res.json({
    staff: (staffSnap.staff || []).map((s: any) => ({
      id: s.id,
      username: s.username,
      fullName: s.fullName,
      role: s.role,
      isActive: s.isActive !== false,
      createdAt: s.createdAt,
      lastLoginAt: s.lastLoginAt
    }))
  });
});

router.post('/admin/staff', async (req, res) => {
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

  const staffSnap = (await readSupabaseTableJson<{ staff: any[] }>(PRIVATE_STAFF_TABLE_KEY)) || {
    staff: []
  };
  const staff = Array.isArray(staffSnap.staff) ? [...staffSnap.staff] : [];
  const { salt, pinHash } = hashStaffPin(cleanPin);
  const now = new Date().toISOString();
  const existingIdx = staff.findIndex((s: any) => String(s.username || '').toLowerCase() === cleanUsername);
  if (existingIdx !== -1) {
    staff[existingIdx] = {
      ...staff[existingIdx],
      fullName: cleanFullName,
      role: cleanRole,
      isActive: Boolean(isActive),
      salt,
      pinHash,
      updatedAt: now
    };
  } else {
    staff.unshift({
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

  await Promise.all([
    writeSupabaseTableJson(PRIVATE_STAFF_TABLE_KEY, { staff }),
    appendAuditLogRemote({
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'UPSERT_STAFF_ACCOUNT',
      target: cleanUsername,
      details: `Akun staf ${cleanFullName} (${cleanRole})`
    })
  ]);

  res.status(201).json({
    staff: staff.map((s: any) => ({
      id: s.id,
      username: s.username,
      fullName: s.fullName,
      role: s.role,
      isActive: s.isActive !== false,
      createdAt: s.createdAt,
      lastLoginAt: s.lastLoginAt
    }))
  });
});

router.delete('/admin/staff/:id', async (req, res) => {
  const actor = requireStaffRole(req, res, ['admin_utama']);
  if (!actor) return;
  const staffSnap = (await readSupabaseTableJson<{ staff: any[] }>(PRIVATE_STAFF_TABLE_KEY)) || {
    staff: []
  };
  const staff = (staffSnap.staff || []).filter((s: any) => s.id !== req.params.id);
  await Promise.all([
    writeSupabaseTableJson(PRIVATE_STAFF_TABLE_KEY, { staff }),
    appendAuditLogRemote({
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'DELETE_STAFF_ACCOUNT',
      target: req.params.id,
      details: 'Menghapus akun panitia'
    })
  ]);
  res.json({
    staff: staff.map((s: any) => ({
      id: s.id,
      username: s.username,
      fullName: s.fullName,
      role: s.role,
      isActive: s.isActive !== false,
      createdAt: s.createdAt,
      lastLoginAt: s.lastLoginAt
    }))
  });
});

router.get('/admin/audit-logs', async (req, res) => {
  if (!requireStaffRole(req, res, ['admin_utama', 'pimpinan'])) return;
  const auditSnap = (await readSupabaseTableJson<{ logs: any[] }>(PRIVATE_AUDIT_TABLE_KEY)) || {
    logs: []
  };
  res.json({ logs: Array.isArray(auditSnap.logs) ? auditSnap.logs : [] });
});

router.delete('/admin/applicants/:id', async (req, res) => {
  const actor = requireStaffRole(req, res, ['admin_utama']);
  if (!actor) return;
  const appsSnap = await readSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT);
  const list: any[] = Array.isArray(appsSnap?.applicants) ? appsSnap.applicants : [];
  const now = new Date().toISOString();
  const nextList = list.filter((a) => a.id !== req.params.id);
  const deletedMap = {
    ...(appsSnap?.deletedApplicantIds || {}),
    [req.params.id]: now
  };
  await Promise.all([
    writeSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT, {
      updatedAt: now,
      applicants: nextList,
      deletedApplicantIds: deletedMap
    }),
    appendAuditLogRemote({
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'DELETE_APPLICANT',
      target: req.params.id,
      details: 'Menghapus data calon santri'
    })
  ]);
  res.json({ success: true });
});

router.get('/admin/whatsapp/config', async (req, res) => {
  if (!requireStaffRole(req, res, ['admin_utama', 'verifikator', 'bendahara'])) return;
  const cfg = (await readSupabaseTableJson<any>(PRIVATE_WA_CFG_TABLE_KEY)) || {
    providerMode: 'manual_wa_me',
    apiUrl: '',
    phoneNumberId: '',
    senderName: 'Panitia PSB Trubus Iman',
    apiToken: '',
    autoEvents: DEFAULT_WA_AUTO_EVENTS
  };
  res.json({
    config: {
      providerMode: cfg.providerMode || 'manual_wa_me',
      apiUrl: cfg.apiUrl || process.env.WHATSAPP_API_URL || '',
      phoneNumberId: cfg.phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '',
      senderName: cfg.senderName || 'Panitia PSB Trubus Iman',
      hasApiToken: Boolean(process.env.WHATSAPP_API_TOKEN || cfg.apiToken),
      autoEvents: cfg.autoEvents || DEFAULT_WA_AUTO_EVENTS
    }
  });
});

router.put('/admin/whatsapp/config', async (req, res) => {
  const actor = requireStaffRole(req, res, ['admin_utama']);
  if (!actor) return;
  const prev = (await readSupabaseTableJson<any>(PRIVATE_WA_CFG_TABLE_KEY)) || {};
  const { providerMode, apiUrl, phoneNumberId, senderName, apiToken, autoEvents } = req.body || {};
  if (providerMode === 'custom_gateway' && apiUrl && !isSafeExternalGatewayUrl(String(apiUrl).trim())) {
    return res.status(400).json({
      error: 'URL Gateway kustom wajib menggunakan HTTPS publik yang valid (bukan localhost/IP privat).'
    });
  }
  const nextCfg = {
    providerMode: providerMode || prev.providerMode || 'manual_wa_me',
    apiUrl: String(apiUrl ?? prev.apiUrl ?? '').trim(),
    phoneNumberId: String(phoneNumberId ?? prev.phoneNumberId ?? '').trim(),
    senderName: String(senderName ?? prev.senderName ?? 'Panitia PSB Trubus Iman').trim(),
    apiToken: apiToken && String(apiToken).trim() ? String(apiToken).trim() : prev.apiToken || '',
    autoEvents: {
      ...DEFAULT_WA_AUTO_EVENTS,
      ...(prev.autoEvents || {}),
      ...(autoEvents || {})
    }
  };
  await Promise.all([
    writeSupabaseTableJson(PRIVATE_WA_CFG_TABLE_KEY, nextCfg),
    appendAuditLogRemote({
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'UPDATE_WHATSAPP_CONFIG',
      target: nextCfg.providerMode,
      details: 'Pembaruan konfigurasi Gateway & Auto-Event WA'
    })
  ]);
  res.json({
    config: {
      providerMode: nextCfg.providerMode,
      apiUrl: nextCfg.apiUrl,
      phoneNumberId: nextCfg.phoneNumberId,
      senderName: nextCfg.senderName,
      hasApiToken: Boolean(process.env.WHATSAPP_API_TOKEN || nextCfg.apiToken),
      autoEvents: nextCfg.autoEvents
    }
  });
});

router.get('/admin/whatsapp/queue', async (req, res) => {
  if (!requireStaffRole(req, res, ['admin_utama', 'verifikator', 'bendahara'])) return;
  const waSnap = await readSupabaseJson<{ waQueue?: any[] }>(CLOUD_WA_SNAPSHOT);
  res.json({ queue: Array.isArray(waSnap?.waQueue) ? waSnap.waQueue : [] });
});

router.post('/admin/whatsapp/queue', async (req, res) => {
  if (!requireStaffRole(req, res, ['admin_utama', 'verifikator', 'bendahara'])) return;
  const { applicantIds, templateName = 'Pengumuman Kelulusan & BSI-VA', customMessage } = req.body || {};
  if (!Array.isArray(applicantIds) || applicantIds.length === 0) {
    return res.status(400).json({ error: 'Pilih minimal satu calon santri untuk dimasukkan ke antrean.' });
  }
  const [cfgSnap, appsSnap, waSnap] = await Promise.all([
    readSupabaseJson(CLOUD_CONFIG_SNAPSHOT),
    readSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT),
    readSupabaseJson<{ waQueue?: any[] }>(CLOUD_WA_SNAPSHOT)
  ]);
  const config = stripPrivateConfigFields(cfgSnap);
  const list: any[] = Array.isArray(appsSnap?.applicants) ? [...appsSnap.applicants] : [];
  const queue: any[] = Array.isArray(waSnap?.waQueue) ? [...waSnap.waQueue] : [];
  const now = new Date().toISOString();
  const addedItems: any[] = [];

  for (const appId of applicantIds) {
    const idx = list.findIndex((a) => a.id === appId);
    if (idx === -1) continue;
    const applicant = list[idx];
    const msg = renderWaTemplateMessage(applicant, config, templateName, customMessage);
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
    list[idx] = { ...applicant, waSentStatus: 'Antrean', waLastTemplate: templateName, updatedAt: now };
  }
  const nextQueue = [...addedItems, ...queue];
  await Promise.all([
    writeSupabaseJson(CLOUD_WA_SNAPSHOT, { updatedAt: now, waQueue: nextQueue }),
    writeSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT, {
      updatedAt: now,
      applicants: list,
      deletedApplicantIds: appsSnap?.deletedApplicantIds || {}
    })
  ]);
  res.status(201).json({ addedCount: addedItems.length, queue: nextQueue, applicants: list });
});

router.post('/admin/whatsapp/send-queue', async (req, res) => {
  if (!requireStaffRole(req, res, ['admin_utama', 'verifikator', 'bendahara'])) return;
  const [waSnap, appsSnap, cfg] = await Promise.all([
    readSupabaseJson<{ waQueue?: any[] }>(CLOUD_WA_SNAPSHOT),
    readSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT),
    readSupabaseTableJson<any>(PRIVATE_WA_CFG_TABLE_KEY)
  ]);
  const waCfg = cfg || { providerMode: 'manual_wa_me' };
  const mode = waCfg.providerMode || 'manual_wa_me';
  const markManualSent = Boolean(req.body?.markManualSent);
  const targetIds: string[] | null = Array.isArray(req.body?.queueIds) ? req.body.queueIds : null;
  const queue: any[] = Array.isArray(waSnap?.waQueue) ? [...waSnap.waQueue] : [];
  const list: any[] = Array.isArray(appsSnap?.applicants) ? [...appsSnap.applicants] : [];

  let sentCount = 0;
  let failedCount = 0;
  const now = new Date().toISOString();

  for (const item of queue) {
    if (item.status !== 'Antrean') continue;
    if (targetIds && !targetIds.includes(item.id)) continue;
    const resDispatch =
      mode === 'manual_wa_me'
        ? { ok: markManualSent, error: 'Manual mode' }
        : await dispatchSingleWaItem(item, waCfg);
    if (resDispatch.ok) {
      item.status = 'Sudah Dikirim';
      item.sentAt = now;
      item.error = undefined;
      sentCount++;
      const aIdx = list.findIndex((a) => a.id === item.applicantId);
      if (aIdx !== -1) {
        list[aIdx] = {
          ...list[aIdx],
          waSentStatus: 'Sudah Dikirim',
          waSentAt: now,
          waLastTemplate: item.templateName,
          waLastError: undefined
        };
      }
    } else if (mode !== 'manual_wa_me') {
      item.status = 'Gagal';
      item.error = resDispatch.error;
      failedCount++;
    }
  }

  await Promise.all([
    writeSupabaseJson(CLOUD_WA_SNAPSHOT, { updatedAt: now, waQueue: queue }),
    writeSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT, {
      updatedAt: now,
      applicants: list,
      deletedApplicantIds: appsSnap?.deletedApplicantIds || {}
    })
  ]);
  res.json({ sentCount, failedCount, queue, applicants: list });
});

router.post('/admin/whatsapp/mark-sent/:applicantId', async (req, res) => {
  if (!requireStaffRole(req, res, ['admin_utama', 'verifikator', 'bendahara'])) return;
  const [waSnap, appsSnap] = await Promise.all([
    readSupabaseJson<{ waQueue?: any[] }>(CLOUD_WA_SNAPSHOT),
    readSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT)
  ]);
  const list: any[] = Array.isArray(appsSnap?.applicants) ? [...appsSnap.applicants] : [];
  let queue: any[] = Array.isArray(waSnap?.waQueue) ? [...waSnap.waQueue] : [];
  const aIdx = list.findIndex((a) => a.id === req.params.applicantId);
  if (aIdx === -1) return res.status(404).json({ error: 'Data santri tidak ditemukan.' });
  const now = new Date().toISOString();
  const nextStatus = req.body?.status || 'Sudah Dikirim';
  const templateName = req.body?.templateName || 'Pengumuman Kelulusan & BSI-VA';
  list[aIdx] = {
    ...list[aIdx],
    waSentStatus: nextStatus,
    waSentAt: nextStatus === 'Sudah Dikirim' ? now : undefined,
    waLastTemplate: nextStatus === 'Sudah Dikirim' ? templateName : list[aIdx].waLastTemplate,
    updatedAt: now
  };
  if (req.body?.queueItemId) {
    queue = queue.map((q) =>
      q.id === req.body.queueItemId
        ? { ...q, status: nextStatus === 'Sudah Dikirim' ? 'Sudah Dikirim' : 'Antrean', sentAt: now }
        : q
    );
  }
  await Promise.all([
    writeSupabaseJson(CLOUD_WA_SNAPSHOT, { updatedAt: now, waQueue: queue }),
    writeSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT, {
      updatedAt: now,
      applicants: list,
      deletedApplicantIds: appsSnap?.deletedApplicantIds || {}
    })
  ]);
  res.json({ applicant: list[aIdx], queue });
});

router.delete('/admin/whatsapp/queue/:id', async (req, res) => {
  if (!requireStaffRole(req, res, ['admin_utama', 'verifikator', 'bendahara'])) return;
  const waSnap = await readSupabaseJson<{ waQueue?: any[] }>(CLOUD_WA_SNAPSHOT);
  let queue: any[] = Array.isArray(waSnap?.waQueue) ? [...waSnap.waQueue] : [];
  queue =
    req.params.id === 'clear-completed'
      ? queue.filter((q) => q.status === 'Antrean')
      : queue.filter((q) => q.id !== req.params.id);
  await writeSupabaseJson(CLOUD_WA_SNAPSHOT, { updatedAt: new Date().toISOString(), waQueue: queue });
  res.json({ queue });
});

router.get('/admin/versions', async (req, res) => {
  if (!requireStaffRole(req, res, ['admin_utama', 'pimpinan'])) return;
  const snap = await readSupabaseJson(CLOUD_VERSIONS_SNAPSHOT);
  const versions = Array.isArray(snap?.versions) ? snap.versions : BASELINE_VERSIONS;
  res.json({
    currentVersion: versions[0]?.versionTag || 'v2027.9.2',
    buildFingerprint: 'vercel-cloud',
    schemaVersion: 5,
    versions
  });
});

router.post('/admin/versions', async (req, res) => {
  const actor = requireStaffRole(req, res, ['admin_utama']);
  if (!actor) return;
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
    recordedBy: actor.fullName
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
  if (!requireStaffRole(req, res, ['admin_utama'])) return;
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
  if (!requireStaffRole(req, res, ['admin_utama', 'pimpinan'])) return;
  const [cfgSnap, appsSnap, versSnap, waSnap] = await Promise.all([
    readSupabaseJson(CLOUD_CONFIG_SNAPSHOT),
    readSupabaseJson(CLOUD_APPLICANTS_SNAPSHOT),
    readSupabaseJson(CLOUD_VERSIONS_SNAPSHOT),
    readSupabaseJson(CLOUD_WA_SNAPSHOT)
  ]);
  const versions = Array.isArray(versSnap?.versions) ? versSnap.versions : BASELINE_VERSIONS;
  res.json({
    persistenceMeta: {
      schemaVersion: 5,
      lastSavedAt: cfgSnap?.updatedAt || new Date().toISOString(),
      backupCount: 1,
      supabaseRemoteConfigured: Boolean(serverSupabase),
      totalApplicants: Array.isArray(appsSnap?.applicants) ? appsSnap.applicants.length : 0,
      totalWaQueue: Array.isArray(waSnap?.waQueue) ? waSnap.waQueue.length : 0,
      appliedMigrationsCount: 11,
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
