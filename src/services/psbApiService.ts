import { PSBConfig, SantriApplicant } from '../types';

const CONFIG_STORAGE_KEY = 'psb_trubus_iman_config_v2';
const APPLICANTS_STORAGE_KEY = 'psb_trubus_iman_applicants_v1';
const DEFAULT_ADMIN_PIN = '2011';

export const DEFAULT_PSB_CONFIG: PSBConfig = {
  institutionName: 'Pondok Pesantren Trubus Iman',
  institutionSubtitle: "Li Tahfizhil Qur'an & Pendidikan Islam Modern",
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
      description: 'Isi formulir & lakukan pembayaran',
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
      numberLabel: '3. Ujian',
      title: '3. Ujian',
      dateRange: 'Ujian Offline',
      description: '24 - 26 Desember 2026',
      iconName: 'hourglass',
      isActive: false
    },
    {
      id: 4,
      numberLabel: '4. Penilaian',
      title: '4. Penilaian',
      dateRange: 'Hasil ujian dinilai panitia',
      description: '27 - 30 Desember 2026',
      iconName: 'clipboard-list',
      isActive: false
    },
    {
      id: 5,
      numberLabel: '5. Pengumuman',
      title: '5. Pengumuman',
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
  driveConfig: {
    folderId: '',
    folderName: 'PSB_Trubus_Iman_2027_2028',
    connectedAdminEmail: '',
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
    currentStage: 3,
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
      }
    ],
    createdAt: '2026-11-29T10:00:00.000Z',
    updatedAt: '2026-12-02T11:10:00.000Z'
  }
];

function getLocalConfig(): PSBConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_PSB_CONFIG, ...JSON.parse(raw) };
    }
  } catch {
    // ignore storage read error
  }
  return DEFAULT_PSB_CONFIG;
}

function setLocalConfig(cfg: PSBConfig) {
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(cfg));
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
 * Safely performs fetch and only parses JSON if the response is valid JSON.
 * Prevents "Unexpected token 'T', 'The page c'... is not valid JSON" on static hosts like Vercel.
 */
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

  // Fallback validation when deployed as static bundle on Vercel
  return cleaned === DEFAULT_ADMIN_PIN;
}

export async function fetchPSBConfig(): Promise<PSBConfig> {
  const apiRes = await safeApiFetch<{ config?: PSBConfig }>('/api/config');
  if (apiRes.isJson && apiRes.ok && apiRes.data?.config) {
    setLocalConfig(apiRes.data.config);
    return apiRes.data.config;
  }
  return getLocalConfig();
}

export async function updatePSBConfig(
  newConfig: PSBConfig,
  password = DEFAULT_ADMIN_PIN
): Promise<PSBConfig> {
  setLocalConfig(newConfig);
  const apiRes = await safeApiFetch<{ config?: PSBConfig }>('/api/admin/config', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-password': password
    },
    body: JSON.stringify({ config: newConfig })
  });

  if (apiRes.isJson && apiRes.ok && apiRes.data?.config) {
    setLocalConfig(apiRes.data.config);
    return apiRes.data.config;
  }
  return newConfig;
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
      // Also check local storage in case applicant was registered in static mode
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

export async function registerSantriApplicant(
  payload: Partial<SantriApplicant>
): Promise<SantriApplicant> {
  const apiRes = await safeApiFetch<{ applicant?: SantriApplicant; error?: string }>(
    '/api/applicants',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }
  );

  if (apiRes.isJson && apiRes.ok && apiRes.data?.applicant) {
    const current = getLocalApplicants();
    setLocalApplicants([
      apiRes.data.applicant,
      ...current.filter((a) => a.id !== apiRes.data!.applicant!.id)
    ]);
    return apiRes.data.applicant;
  }

  // Fallback creation for static deployment
  const current = getLocalApplicants();
  const nextIndex = current.length + 1;
  const registrationNumber = `PSB-TI-2027-${String(nextIndex).padStart(4, '0')}`;
  const now = new Date().toISOString();

  const newApplicant: SantriApplicant = {
    id: `santri-${Date.now()}`,
    registrationNumber,
    fullName: payload.fullName || '',
    nik: payload.nik || '',
    nisn: payload.nisn || '-',
    gender: payload.gender || 'Putra',
    level: payload.level || 'SMP / MTs',
    birthPlace: payload.birthPlace || '',
    birthDate: payload.birthDate || '',
    parentName: payload.parentName || '',
    whatsapp: payload.whatsapp || '',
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

  setLocalApplicants([newApplicant, ...current]);
  return newApplicant;
}

export async function updateSantriApplicant(
  id: string,
  updates: Partial<SantriApplicant>,
  password?: string
): Promise<SantriApplicant> {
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
      body: JSON.stringify(updates)
    }
  );

  const current = getLocalApplicants();
  const idx = current.findIndex((a) => a.id === id || a.registrationNumber === id);

  if (apiRes.isJson && apiRes.ok && apiRes.data?.applicant) {
    if (idx !== -1) {
      current[idx] = apiRes.data.applicant;
      setLocalApplicants([...current]);
    }
    return apiRes.data.applicant;
  }

  if (idx === -1) {
    throw new Error('Data pendaftar tidak ditemukan.');
  }

  const updated: SantriApplicant = {
    ...current[idx],
    ...updates,
    updatedAt: new Date().toISOString()
  };
  current[idx] = updated;
  setLocalApplicants([...current]);
  return updated;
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
