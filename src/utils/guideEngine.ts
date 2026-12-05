import { PersistenceMetaSummary, PSBConfig } from '../types';
import { RegistrationCountdownState } from './registrationSchedule';
import {
  PONDOK_ADM_BSI_NUMBER,
  PONDOK_ADM_BSI_HOLDER
} from '../services/documentGeneratorService';

declare const __PSB_BUILD_FINGERPRINT__: string;

export type { PersistenceMetaSummary };

export interface GuideChapter {
  id: string;
  stepNumber: number;
  title: string;
  shortTitle: string;
  badge: string;
  durationSec: number;
  narrationText: string;
  summaryPoints: string[];
  actionLabel?: string;
  actionType?: 'pendaftaran' | 'edit' | 'cek' | 'admin' | 'dashboard';
}

export interface DynamicGuideBundle {
  chapters: GuideChapter[];
  guideSignature: string;
  buildFingerprint: string;
  activeCapabilityCount: number;
  updatedFeaturesSummary: string[];
}

const GUIDE_SEEN_SIG_KEY = 'psb_trubus_iman_guide_seen_sig_v1';

/**
 * Single Source of Truth for active application capabilities.
 * Any feature added/updated/removed in the codebase automatically updates this registry
 * and recomputes the Audio-Visual Guide signature.
 */
export const APP_CAPABILITY_REGISTRY = [
  'wita_3_phase_countdown',
  'official_social_links_fb_ig_yt_tiktok_wa',
  'psb_registration_form_dynamic_levels_and_nik_check',
  'camera_auto_resize_and_pas_foto_studio',
  'stage_3_upload_adm_psb_300_and_exam_queue',
  'auto_download_2_jpegs_qr_and_pdf_statement',
  'cek_status_6_stages_reregistration_and_uniforms',
  'edit_formulir_schedule_synchronized',
  'admin_analytics_selection_qr_scanner',
  'admin_multi_role_staff_rbac_and_audit_log',
  'admin_wa_broadcast_queue_and_auto_events',
  'persistent_atomic_store_and_backup_restore',
  'admin_web_version_changelog'
] as const;

function computeFnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function getBuildFingerprint(): string {
  try {
    if (typeof __PSB_BUILD_FINGERPRINT__ === 'string' && __PSB_BUILD_FINGERPRINT__) {
      return __PSB_BUILD_FINGERPRINT__;
    }
  } catch {
    // ignore in non-vite contexts
  }
  return 'dev-live';
}

export function buildDynamicGuideChapters(
  config: PSBConfig,
  scheduleState: RegistrationCountdownState,
  persistenceMeta?: PersistenceMetaSummary
): DynamicGuideBundle {
  const buildFingerprint = getBuildFingerprint();
  const announcements = config.announcements || [];
  const levels =
    config.formConfig?.availableLevels && config.formConfig.availableLevels.length > 0
      ? config.formConfig.availableLevels
      : ['MTs', 'MA', 'SD / MI'];
  const requiredDocs = config.formConfig?.requiredDocuments || [];
  const timeline = config.timeline || [];

  const activeSocials: string[] = [];
  if (config.socialLinks?.showFacebook ?? true) {
    activeSocials.push(`Facebook (${config.socialLinks?.facebookLabel || 'Pesantren Trubus Iman Paser'})`);
  }
  if (config.socialLinks?.showInstagram ?? true) {
    activeSocials.push(`Instagram (${config.socialLinks?.instagramLabel || '@trubus.iman'})`);
  }
  if (config.socialLinks?.showYoutube ?? true) {
    activeSocials.push(`YouTube (${config.socialLinks?.youtubeLabel || 'Ponpes Trubus Iman - Official'})`);
  }
  if (config.socialLinks?.showTiktok ?? true) {
    activeSocials.push(`TikTok (${config.socialLinks?.tiktokLabel || '@ponpestrubusiman'})`);
  }
  if (config.socialLinks?.showWhatsapp ?? true) {
    activeSocials.push(`WhatsApp (${config.contact.whatsapp || '081532920683'})`);
  }

  const admStage =
    timeline.find(
      (st) =>
        st.id === 3 ||
        st.title.toLowerCase().includes('adm. psb 300') ||
        st.title.toLowerCase().includes('upload adm')
    ) || timeline[2];

  const timelineSequenceText = timeline.map((t) => t.title).join(', ');
  const levelsListText = levels.join(', ');
  const requiredDocsNames = requiredDocs.map((d) => d.label).join(', ');

  const phaseNarration =
    scheduleState.phase === 'upcoming'
      ? `Saat ini status jadwal masih menunggu pembukaan pendaftaran pada ${scheduleState.openDateFormattedWita}, sehingga publik hanya dapat melihat informasi dan belum dapat menginput data.`
      : scheduleState.phase === 'open'
      ? `Saat ini pendaftaran sedang dibuka hingga ${scheduleState.closeDateFormattedWita}, sehingga calon santri dapat mengisi formulir secara langsung.`
      : `Saat ini periode pendaftaran telah berakhir pada ${scheduleState.closeDateFormattedWita}, sehingga penginputan data publik otomatis ditutup.`;

  const chapters: GuideChapter[] = [
    {
      id: 'dashboard-countdown',
      stepNumber: 1,
      title: 'Dashboard Utama, Waktu WITA & Pengumuman Resmi',
      shortTitle: '1. Dashboard & WITA',
      badge: 'WITA · Brosur',
      durationSec: 17,
      narrationText: `Selamat datang di Portal Pendaftaran Santri dan Santriwati Baru ${config.institutionName} Tahun Ajaran ${config.academicYear}. Halaman utama dilengkapi jam real-time zona waktu WITA beserta hitung mundur tiga fase otomatis. ${phaseNarration} Di halaman ini juga tersedia ${announcements.length} kartu Pengumuman, rincian biaya dan Brosur Resmi 2027–2028, peta interaktif Google Maps, serta media sosial resmi: ${activeSocials.join(', ')}.`,
      summaryPoints: [
        `Jadwal WITA Aktif: Mulai ${scheduleState.openDateFormattedWita} s.d. Berakhir ${scheduleState.closeDateFormattedWita} (Status: ${scheduleState.badgeLabel}).`,
        `Menampilkan ${announcements.length} Pengumuman resmi, Brosur PSB 2027–2028 & rincian biaya.`,
        `Kanal Media Sosial Resmi aktif: ${activeSocials.join(' · ')}.`
      ],
      actionLabel: 'Lihat Halaman Dashboard',
      actionType: 'dashboard'
    },
    {
      id: 'formulir-pendaftaran',
      stepNumber: 2,
      title: `Mengisi ${config.formConfig?.formTitle || 'Formulir Pendaftaran PSB'}`,
      shortTitle: '2. Formulir & Validasi NIK',
      badge: `${levels.length} Jenjang`,
      durationSec: 15,
      narrationText: `Untuk mendaftar sebagai calon santri atau santriwati baru, klik tombol Pendaftaran PSB pada bagian atas halaman. Pilih jenjang pendidikan yang tersedia yaitu ${levelsListText}, kategori Putra atau Putri, lalu lengkapi biodata sesuai Akta Kelahiran. Sistem secara otomatis memeriksa duplikasi NIK 16 digit agar data bebas ganda.`,
      summaryPoints: [
        'Klik tombol "Pendaftaran PSB" pada header aplikasi saat periode pendaftaran dibuka.',
        `Pilihan jenjang aktif saat ini: ${levelsListText} (Kategori Putra / Putri).`,
        'Validasi otomatis duplikasi NIK 16 digit & penyimpanan cloud real-time.'
      ],
      actionLabel: 'Buka Formulir Pendaftaran PSB',
      actionType: 'pendaftaran'
    },
    {
      id: 'kamera-pas-foto',
      stepNumber: 3,
      title: 'Unggah Berkas via Kamera & Studio Pas Foto (Latar Merah / Biru)',
      shortTitle: '3. Kamera & Latar Pas Foto',
      badge: `${requiredDocs.length} Berkas`,
      durationSec: 16,
      narrationText: `Pada formulir terdapat ${requiredDocs.length} kolom berkas persyaratan yaitu: ${requiredDocsNames}, termasuk unggah Surat Keterangan Sehat dari klinik, puskesmas, atau rumah sakit yang menerangkan calon santri tidak berkebutuhan fisik. Selain unggah berkas via File atau Kamera Perangkat serta Studio Pas Foto Latar Merah atau Biru, di bagian ini juga terdapat Formulir Digital Ceklis Pernyataan Persetujuan Kesediaan Belajar di Pondok Pesantren Trubus Iman yang isinya dikelola oleh Admin.`,
      summaryPoints: [
        `Berkas aktif saat ini (${requiredDocs.length} item): ${requiredDocsNames}.`,
        'Termasuk unggah Surat Keterangan Sehat (dari Klinik/Puskesmas/RS, tidak berkebutuhan fisik) & Studio Pas Foto Merah/Biru.',
        'Dilengkapi Formulir Digital Ceklis Pernyataan Kesediaan Belajar di Pondok Pesantren Trubus Iman (teks dikelola di Panel Admin).'
      ],
      actionLabel: 'Coba Fitur Upload di Formulir',
      actionType: 'pendaftaran'
    },
    {
      id: 'adm-psb-300',
      stepNumber: 4,
      title: `Tahap 3: ${admStage?.title || 'Upload adm. PSB 300'} & Nomor Urut Tes`,
      shortTitle: '4. Upload adm. PSB 300',
      badge: 'BSI & No. Tes',
      durationSec: 17,
      narrationText: `Tahap ketiga dalam alur seleksi adalah ${admStage?.title || 'Upload administrasi PSB 300'}. Klik tombol adm. PSB 300 untuk mengunggah bukti transfer biaya pendaftaran sebesar tiga ratus ribu rupiah ke rekening BSI ${PONDOK_ADM_BSI_NUMBER} atas nama ${PONDOK_ADM_BSI_HOLDER}. Setelah bukti transfer diunggah, sistem otomatis menerbitkan Nomor Urut Tes Masuk Anda. Apabila belum sempat mengunggah saat pendaftaran awal, Anda tetap dapat mengunggahnya menyusul kapan saja melalui menu Cek PSB.`,
      summaryPoints: [
        `Transfer Rp 300.000 ke Rekening BSI ${PONDOK_ADM_BSI_NUMBER} a.n. ${PONDOK_ADM_BSI_HOLDER}.`,
        'Unggah bukti transfer (File/Kamera) untuk otomatis menerbitkan Nomor Urut Tes (contoh: TES-2027-001).',
        'Tersinkronisasi penuh antara Formulir Pendaftaran dan menu "Cek PSB".'
      ],
      actionLabel: 'Buka Upload adm. PSB 300 di Cek PSB',
      actionType: 'cek'
    },
    {
      id: 'unduh-jpeg-otomatis',
      stepNumber: 5,
      title: 'Unduh Otomatis 2 JPEG & PDF Surat Pernyataan Resmi Santri',
      shortTitle: '5. Auto 2 JPEG + PDF Pernyataan',
      badge: '2 JPEG + PDF',
      durationSec: 16,
      narrationText: `Sesaat setelah formulir pendaftaran dikirim, sistem secara otomatis menghasilkan dan mengunduh tiga dokumen penting ke perangkat Anda: File JPEG pertama Formulir Resmi Pendaftaran berfoto, File JPEG kedua Kartu Tes Masuk PSB berfoto, serta File PDF Surat Pernyataan Resmi Kesediaan Menyerahkan Pendidikan Santri kepada Pihak Pondok Pesantren Trubus Iman sesuai teks persetujuan yang dicentang.`,
      summaryPoints: [
        'JPEG 1: Formulir Resmi Pendaftaran PSB berisi pas foto, biodata, BSI-VA & tautan berkas.',
        'JPEG 2: Kartu Tes Masuk PSB berisi Nomor Urut Ujian (TES-2027-XXX) & pas foto santri.',
        'PDF 3 (Otomatis Terunduh): Surat Pernyataan Resmi Kesediaan Menyerahkan Pendidikan Santri kepada Pondok Pesantren.'
      ],
      actionLabel: 'Lihat Menu Unduh di Cek PSB',
      actionType: 'cek'
    },
    {
      id: 'cek-status-6-tahap',
      stepNumber: 6,
      title: `Cek Status PSB, Jadwal Wawancara, Daftar Ulang & Seragam`,
      shortTitle: '6. Cek Status & Daftar Ulang',
      badge: 'QR, SK & Seragam',
      durationSec: 18,
      narrationText: `Gunakan tombol Cek PSB untuk melacak ${timeline.length} tahapan seleksi memakai Nomor Pendaftaran, NIK, NISN, atau WhatsApp. Wali santri dapat melihat jadwal ruang dan sesi wawancara, rincian nilai 4 aspek tes masuk, rekening BSI-VA, mengunduh Surat Kelulusan PDF ber-QR Code, serta mengisi pelunasan daftar ulang dan ukuran seragam santri bagi yang dinyatakan Lulus Seleksi.`,
      summaryPoints: [
        `Melacak ${timeline.length} tahapan seleksi, jadwal ruang wawancara, & rincian nilai 4 komponen.`,
        'Kartu Tes & Surat Kelulusan PDF dilengkapi QR Code verifikasi resmi panitia.',
        'Santri Lulus Seleksi dapat menginput bukti pelunasan Daftar Ulang & ukuran seragam langsung di Cek PSB.'
      ],
      actionLabel: 'Buka Menu Cek PSB Sekarang',
      actionType: 'cek'
    },
    {
      id: 'edit-formulir',
      stepNumber: 7,
      title: 'Edit Formulir & Pembaruan Berkas Persyaratan',
      shortTitle: '7. Edit Formulir Santri',
      badge: 'Pembaruan Data',
      durationSec: 13,
      narrationText: `Jika ada kekeliruan pengisian biodata atau berkas yang perlu diperbaiki selama masa pendaftaran masih dibuka, klik tombol Edit Formulir di bagian atas layar. Cari data memakai Nomor Pendaftaran atau NIK, lakukan pembaruan biodata maupun unggah ulang berkas, lalu konfirmasi penyimpanan agar arsip di server dan Supabase ikut terbarui.`,
      summaryPoints: [
        'Klik tombol "Edit Formulir" dan cari memakai No. Pendaftaran, NIK, atau WhatsApp.',
        'Perbarui biodata maupun unggah ulang dokumen persyaratan dengan dialog konfirmasi aman.',
        'Otomatis terkunci ketika masa pendaftaran belum dibuka atau telah berakhir.'
      ],
      actionLabel: 'Buka Menu Edit Formulir',
      actionType: 'edit'
    },
    {
      id: 'panel-admin-manajemen',
      stepNumber: 8,
      title: 'Panel Admin PSB: Kelola Konten, Pencarian, Ekspor Massal & Versi Web',
      shortTitle: '8. Admin, Ekspor & Versi Web',
      badge: 'Admin Panitia',
      durationSec: 18,
      narrationText: `Bagi Panitia PSB, klik Logo Pondok Pesantren Trubus Iman di pojok kiri atas lalu masukkan kode keamanan Admin untuk membuka Panel Administrasi. Panitia dapat mengatur waktu mulai dan berakhir hitung mundur WITA, Galeri, Pengumuman, kolom Formulir, Profil, Media Sosial, serta Google Maps. Pada tab Data Santri, tersedia fitur pencarian cepat, filter multi-kriteria, paginasi tabel, verifikasi pembayaran adm 300 dan input rekening BSI-VA, ekspor massal ke Excel dan PDF, serta menu Versi Web yang mencatat seluruh riwayat pembaruan dan perubahan aplikasi secara otomatis.`,
      summaryPoints: [
        'Klik Logo Pesantren di pojok kiri atas header dan masukkan Kode Keamanan Admin Panitia PSB.',
        'Kelola jadwal hitung mundur WITA, Galeri, Pengumuman, Formulir, Sosmed, Maps & tab Versi Web (riwayat update aplikasi).',
        'Tabel Santri dilengkapi Pencarian, Filter multi-kriteria, Paginasi, serta Ekspor Massal Excel (.xls) & PDF.'
      ],
      actionLabel: 'Buka Panel Admin PSB',
      actionType: 'admin'
    },
    {
      id: 'wa-queue-and-persistence',
      stepNumber: 9,
      title: 'Antrean WhatsApp API Resmi, Status Kirim & Ketahanan Data Tetap',
      shortTitle: '9. Antrean WA & Data Tetap',
      badge: 'WA API & Backup',
      durationSec: 17,
      narrationText: `Di dalam menu Data Santri pada Panel Admin juga tersedia fitur Antrean Pesan Massal dan Integrasi WhatsApp API Resmi, baik melalui Meta WhatsApp Cloud API, Gateway HTTPS resmi, maupun mode semi-otomatis. Setiap baris santri memiliki penanda status Sudah Dikirim, Antrean, atau Belum Dikirim agar panitia mengetahui penerima pesan dengan akurat. Selain itu, seluruh data pendaftar, konfigurasi, dan riwayat pengiriman bersifat tetap walaupun aplikasi mengalami pembaruan, dilengkapi cadangan otomatis dan tombol ekspor maupun pemulihan database.`,
      summaryPoints: [
        'Antrean Pesan Massal dengan pilihan template Pengumuman Kelulusan & BSI-VA, Pengingat Adm. 300, atau Jadwal Ujian.',
        'Mendukung Meta WhatsApp Cloud API, Gateway HTTPS resmi, atau semi-otomatis wa.me dengan penanda "✓ Sudah Dikirim" per baris santri.',
        'Ketahanan Data Tetap: penyimpanan atomik server, backup bergulir, sinkronisasi Supabase, serta fitur Unduh & Pulihkan Cadangan Database (.json).'
      ],
      actionLabel: 'Buka Panel Admin PSB',
      actionType: 'admin'
    }
  ];

  const structuralPayload = JSON.stringify({
    b: buildFingerprint,
    cap: APP_CAPABILITY_REGISTRY,
    inst: config.institutionName,
    year: config.academicYear,
    open: config.registrationOpenDate,
    close: config.registrationCloseDate,
    isOpen: config.isRegistrationOpen,
    annCount: announcements.length,
    levels,
    docs: requiredDocs.map((d) => `${d.docType}:${d.label}`),
    agreementEnabled: config.formConfig?.agreementEnabled ?? true,
    agreementTitle: config.formConfig?.agreementTitle || '',
    agreementLen: (config.formConfig?.agreementStatementText || '').length,
    timeline: timeline.map((t) => `${t.id}:${t.title}:${t.dateRange}:${t.isActive}`),
    socials: activeSocials,
    schema: persistenceMeta?.schemaVersion || 5
  });

  const guideSignature = `${buildFingerprint.slice(0, 6)}-${computeFnv1aHash(structuralPayload)}`;

  const updatedFeaturesSummary = [
    `Jadwal WITA: ${scheduleState.badgeLabel} (${scheduleState.openDateFormattedWita})`,
    `${timeline.length} Tahapan Seleksi (${admStage?.title || '3. Upload adm. PSB 300'})`,
    `Formulir: ${levels.length} Jenjang, Cek NIK & ${requiredDocs.length} Berkas`,
    'Admin: Analitik, QR Scanner, Daftar Ulang/Seragam, 5 Role Panitia & Audit Log'
  ];

  return {
    chapters,
    guideSignature,
    buildFingerprint,
    activeCapabilityCount: APP_CAPABILITY_REGISTRY.length,
    updatedFeaturesSummary
  };
}

export function getGuideLastSeenSignature(): string {
  try {
    return localStorage.getItem(GUIDE_SEEN_SIG_KEY) || '';
  } catch {
    return '';
  }
}

export function hasGuideUpdate(currentSignature: string): boolean {
  const seen = getGuideLastSeenSignature();
  return !seen || seen !== currentSignature;
}

export function markGuideSeen(currentSignature: string): void {
  try {
    localStorage.setItem(GUIDE_SEEN_SIG_KEY, currentSignature);
  } catch {
    // ignore storage limits
  }
}
