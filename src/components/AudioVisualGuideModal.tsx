import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Play,
  Pause,
  SkipForward,
  SkipBack,
  Volume2,
  VolumeX,
  RotateCcw,
  Sparkles,
  Clock,
  SquarePen,
  Camera,
  CreditCard,
  Image as ImageIcon,
  Search,
  Pencil,
  ShieldCheck,
  CheckCircle2,
  ListOrdered,
  MousePointerClick,
  ExternalLink,
  FileDown,
  MessageCircle
} from 'lucide-react';
import { PSBConfig } from '../types';
import { RegistrationCountdownState } from '../utils/registrationSchedule';
import { ModalMode } from './RegistrationModal';
import { PONDOK_ADM_BSI_NUMBER, PONDOK_ADM_BSI_HOLDER } from '../services/documentGeneratorService';

interface AudioVisualGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: PSBConfig;
  scheduleState: RegistrationCountdownState;
  onOpenFeatureModal: (mode: ModalMode) => void;
  onOpenAdminModal: () => void;
}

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

export const AudioVisualGuideModal: React.FC<AudioVisualGuideModalProps> = ({
  isOpen,
  onClose,
  config,
  scheduleState,
  onOpenFeatureModal,
  onOpenAdminModal
}) => {
  const chapters: GuideChapter[] = [
    {
      id: 'dashboard-countdown',
      stepNumber: 1,
      title: 'Dashboard Utama, Waktu WITA & Hitung Mundur Pendaftaran',
      shortTitle: '1. Dashboard & Hitung Mundur',
      badge: 'WITA & Jadwal',
      durationSec: 16,
      narrationText: `Selamat datang di Sistem Informasi Pendaftaran Santri dan Santriwati Baru ${config.institutionName} Tahun Ajaran ${config.academicYear}. Pada halaman utama, terdapat jam real-time zona waktu WITA beserta hitung mundur pendaftaran. Sebelum waktu mulai pendaftaran tiba, aplikasi hanya dapat dilihat oleh publik dan belum bisa menginput data. Saat waktu pendaftaran dibuka, hitung mundur otomatis berganti menjadi batas akhir pendaftaran, dan setelah selesai akan menampilkan status Pendaftaran Berakhir. Anda juga dapat melihat Galeri kegiatan di atas bagian Pengumuman, Info Tautan resmi, peta Google Maps, serta tombol media sosial resmi Facebook, Instagram, YouTube, TikTok, dan WhatsApp.`,
      summaryPoints: [
        'Jam digital real-time WITA dengan 3 fase otomatis: Hitung Mundur Mulai Pendaftaran (Publik Hanya-Baca), Hitung Mundur Berakhir Pendaftaran (Input Dibuka), dan Pendaftaran Berakhir.',
        'Galeri dokumentasi pesantren tampil di atas Pengumuman (klik foto untuk memperbesar).',
        'Info Tautan resmi, peta interaktif Google Maps, serta tombol media sosial resmi di footer & sisi kanan layar.'
      ],
      actionLabel: 'Lihat Halaman Dashboard',
      actionType: 'dashboard'
    },
    {
      id: 'formulir-pendaftaran',
      stepNumber: 2,
      title: 'Mengisi Formulir Pendaftaran Santri - Santriwati Baru',
      shortTitle: '2. Formulir Pendaftaran PSB',
      badge: 'Input Biodata',
      durationSec: 15,
      narrationText: `Untuk mendaftar sebagai calon santri atau santriwati baru, klik tombol Pendaftaran PSB di pojok kanan atas. Isi biodata lengkap calon santri sesuai Akta Kelahiran, mulai dari Nama Lengkap, NIK 16 digit, NISN, pilihan kategori Putra atau Putri, pilihan jenjang pendidikan seperti SD, SMP, atau SMA, data orang tua atau wali, hingga nomor WhatsApp aktif. Seluruh data yang Anda input akan tersimpan secara otomatis ke penyimpanan cloud Supabase.`,
      summaryPoints: [
        'Klik tombol "Pendaftaran PSB" pada header aplikasi saat periode pendaftaran dibuka.',
        'Lengkapi Identitas Calon Santri - Santriwati (Nama, NIK, NISN, Jenjang Pendidikan, Asal Sekolah) & Data Orang Tua/Wali.',
        'Semua data otomatis tersinkronisasi ke database & penyimpanan Supabase.'
      ],
      actionLabel: 'Buka Formulir Pendaftaran PSB',
      actionType: 'pendaftaran'
    },
    {
      id: 'kamera-pas-foto',
      stepNumber: 3,
      title: 'Unggah Berkas via Kamera & Studio Pas Foto (Latar Merah / Biru)',
      shortTitle: '3. Kamera & Latar Pas Foto',
      badge: 'Otomatis Resize',
      durationSec: 16,
      narrationText: `Pada bagian Unggah Berkas Persyaratan, Anda dapat memilih file dari perangkat atau langsung memotret berkas menggunakan Kamera Perangkat yang ukurannya disesuaikan secara otomatis. Khusus untuk unggah Pas Foto Santri berkemeja putih atau kerudung putih, tersedia fitur Studio Pas Foto untuk memilih dan mengganti warna latar belakang menjadi Background Merah untuk pendaftar SD, atau Background Biru untuk pendaftar SMP dan SMA sebelum diunggah ke aplikasi.`,
      summaryPoints: [
        'Opsi unggah berkas via "Pilih File" atau foto langsung via "Kamera" perangkat dengan kompresi ukuran otomatis.',
        'Khusus Pas Foto Santri: fitur interaktif pilihan warna Background Merah (SD) dan Background Biru (SMP/SMA) sebelum upload.',
        'Mendukung unggah Akta Kelahiran, Kartu Keluarga, KTP Orang Tua, dan Rapor Terakhir.'
      ],
      actionLabel: 'Coba Fitur Upload di Formulir',
      actionType: 'pendaftaran'
    },
    {
      id: 'adm-psb-300',
      stepNumber: 4,
      title: 'Tahap 3: Upload Bukti Transfer adm. PSB 300 & Nomor Urut Tes',
      shortTitle: '4. Upload adm. PSB 300',
      badge: 'BSI & No. Tes',
      durationSec: 17,
      narrationText: `Tahap ketiga dalam alur pendaftaran adalah Upload administrasi PSB 300. Klik tombol adm. PSB 300 untuk mengunggah bukti transfer biaya pendaftaran sebesar tiga ratus ribu rupiah ke rekening BSI ${PONDOK_ADM_BSI_NUMBER} atas nama ${PONDOK_ADM_BSI_HOLDER}. Setelah bukti transfer diunggah, sistem secara otomatis menerbitkan Nomor Urut Tes atau Ujian Masuk Anda. Apabila Anda belum sempat mengunggahnya saat mengisi formulir, Anda dapat mengunggahnya kapan saja melalui menu Cek Status Pendaftaran dan Kelulusan PSB.`,
      summaryPoints: [
        `Transfer Rp 300.000 ke Rekening Pondok BSI ${PONDOK_ADM_BSI_NUMBER} a.n. ${PONDOK_ADM_BSI_HOLDER}.`,
        'Unggah bukti transfer melalui tombol "adm. PSB 300" (via File atau Kamera) untuk otomatis mendapatkan Nomor Urut Tes (contoh: TES-2027-001).',
        'Tersinkronisasi penuh: bisa diunggah saat pendaftaran awal maupun menyusul di menu "Cek PSB".'
      ],
      actionLabel: 'Buka Upload adm. PSB 300 di Cek PSB',
      actionType: 'cek'
    },
    {
      id: 'unduh-jpeg-otomatis',
      stepNumber: 5,
      title: 'Unduh Otomatis 2 File JPEG Resmi (Formulir & Kartu Tes Masuk)',
      shortTitle: '5. Unduh Otomatis 2 JPEG',
      badge: 'Dokumen Resmi',
      durationSec: 15,
      narrationText: `Segera setelah tombol Kirim Formulir Pendaftaran PSB diklik, aplikasi secara otomatis membuat dan mengunduh dua file gambar berformat JPEG ke perangkat Anda. File JPEG pertama adalah Formulir Resmi Pendaftaran yang dilengkapi foto santri beserta daftar tautan berkas persyaratan yang dapat diklik. File JPEG kedua adalah Kartu Tes Masuk resmi yang dilengkapi foto santri dan nomor urut ujian masuk.`,
      summaryPoints: [
        'Otomatis mengunduh File JPEG 1: Formulir Resmi Pendaftaran PSB lengkap dengan pas foto santri & tautan berkas yang bisa diklik.',
        'Otomatis mengunduh File JPEG 2: Kartu Tes Masuk PSB lengkap dengan foto santri, nomor pendaftaran, & nomor urut ujian.',
        'Kedua file JPEG juga dapat diunduh ulang kapan saja di menu "Cek PSB".'
      ],
      actionLabel: 'Lihat Contoh Unduhan di Cek PSB',
      actionType: 'cek'
    },
    {
      id: 'cek-status-6-tahap',
      stepNumber: 6,
      title: 'Cek Status PSB, 6 Tahap Seleksi & Surat Kelulusan PDF',
      shortTitle: '6. Cek Status & 6 Tahapan',
      badge: 'Real-Time Tracker',
      durationSec: 16,
      narrationText: `Gunakan tombol Cek PSB untuk memantau perkembangan seleksi calon santri secara real-time menggunakan Nomor Pendaftaran, NIK, atau nomor WhatsApp. Anda dapat melihat posisi tahapan seleksi mulai dari Tahap 1 Data Masuk, Tahap 2 Verifikasi, Tahap 3 Upload adm. PSB 300, Tahap 4 Ujian dengan tanda ceklis verifikasi admin, Tahap 5 Penilaian, hingga Tahap 6 Pengumuman. Di halaman ini Anda juga dapat melihat nomor rekening BSI Virtual Account serta mengunduh Surat Kelulusan Resmi berformat PDF lengkap dengan foto santri.`,
      summaryPoints: [
        'Pantau 6 Tahapan Seleksi yang tersinkronisasi: 1. Data Masuk → 2. Verifikasi → 3. Upload adm. PSB 300 → 4. Ujian → 5. Penilaian → 6. Pengumuman.',
        'Tanda ceklis selesai pada tahap "4. Ujian" menandakan bukti transfer adm. PSB 300 telah diverifikasi oleh Admin.',
        'Unduh PDF Surat Kelulusan Resmi, JPEG Formulir Resmi, dan JPEG Kartu Tes Masuk.'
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
      narrationText: `Apabila terdapat kesalahan penulisan biodata atau ada berkas persyaratan yang perlu diperbaiki selama masa pendaftaran masih dibuka, klik tombol Edit Formulir pada bagian atas halaman. Cari data Anda menggunakan Nomor Pendaftaran atau NIK, lakukan perubahan data atau ganti berkas, lalu simpan pembaruan ke Supabase.`,
      summaryPoints: [
        'Klik tombol "Edit Formulir" dan masukkan Nomor Pendaftaran, NIK, atau Nomor WhatsApp.',
        'Perbarui biodata santri atau unggah ulang berkas persyaratan yang perlu diperbaiki.',
        'Dilengkapi konfirmasi keamanan sebelum memperbarui arsip data di Supabase.'
      ],
      actionLabel: 'Buka Menu Edit Formulir',
      actionType: 'edit'
    },
    {
      id: 'panel-admin',
      stepNumber: 8,
      title: 'Panel Administrasi Panitia PSB (Kelola Seluruh Fitur & Data)',
      shortTitle: '8. Panel Admin Panitia',
      badge: 'Akses Panitia',
      durationSec: 17,
      narrationText: `Khusus bagi Panitia PSB, klik logo Pondok Pesantren Trubus Iman di pojok kiri atas untuk membuka Panel Administrasi. Di dalam Panel Admin, panitia dapat mengatur waktu hitung mundur mulai dan berakhir pendaftaran, mengelola foto dan deskripsi Galeri, mengelola kartu Pengumuman, menyesuaikan kolom Formulir Pendaftaran, mengelola Info Tautan beserta thumbnail, mengatur profil kontak, peta Google Maps, dan media sosial resmi, serta memverifikasi data calon santri, menginput rekening BSI Virtual Account, memberikan ceklis verifikasi ujian, mengunduh PDF Surat Kelulusan, mengunduh dua file JPEG, dan mengirim pesan kelulusan langsung ke WhatsApp wali santri.`,
      summaryPoints: [
        'Akses dengan mengklik Logo Pondok Pesantren Trubus Iman di pojok kiri atas header.',
        'Kelola penuh: Hitung Mundur Mulai/Berakhir Pendaftaran (WITA), Galeri, Pengumuman, Formulir, Info Tautan, Profil & Google Maps, serta Media Sosial.',
        'Manajemen Santri: Input BSI-VA, Ceklis Verifikasi adm. PSB 300 & Ujian, tombol unduh PDF Surat Kelulusan, tombol WA Kelulusan, dan tombol unduh 2 file JPEG.'
      ],
      actionLabel: 'Buka Panel Admin PSB',
      actionType: 'admin'
    }
  ];

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [playMode, setPlayMode] = useState<'sequential' | 'single'>('sequential');
  const [isMuted, setIsMuted] = useState(false);
  const [speechRate, setSpeechRate] = useState<1 | 1.15>(1);
  const [progressPercent, setProgressPercent] = useState(0);
  const [animTick, setAnimTick] = useState(0);

  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const currentChapter = chapters[currentIndex] || chapters[0];

  // Subtle synthesized UI transition chime using Web Audio API
  const playTransitionChime = useCallback(
    (freq1 = 523.25, freq2 = 659.25) => {
      if (isMuted) return;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume();
        }
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq1, now);
        osc.frequency.exponentialRampToValueAtTime(freq2, now + 0.14);

        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.29);
      } catch {
        // ignore audio context restrictions
      }
    },
    [isMuted]
  );

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const advanceToNext = useCallback(() => {
    if (playMode === 'single') {
      setIsPlaying(false);
      setProgressPercent(100);
      return;
    }
    setCurrentIndex((prev) => {
      if (prev < chapters.length - 1) {
        return prev + 1;
      }
      setIsPlaying(false);
      return prev;
    });
  }, [playMode, chapters.length]);

  // Trigger voice narration & progress bar whenever chapter, isPlaying, isMuted, or speechRate changes
  useEffect(() => {
    if (!isOpen) {
      stopSpeech();
      return;
    }

    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }

    if (!isPlaying) {
      stopSpeech();
      return;
    }

    playTransitionChime();
    setProgressPercent(0);

    const chapter = chapters[currentIndex];
    const totalMs = (chapter.durationSec / speechRate) * 1000;
    const startTime = Date.now();
    let speechFinished = false;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window && !isMuted) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(chapter.narrationText);
      utterance.lang = 'id-ID';
      utterance.rate = speechRate;
      utterance.pitch = 1.02;

      const voices = window.speechSynthesis.getVoices();
      const idVoice = voices.find(
        (v) => v.lang.toLowerCase().includes('id') || v.name.toLowerCase().includes('indonesia')
      );
      if (idVoice) {
        utterance.voice = idVoice;
      }

      utterance.onend = () => {
        speechFinished = true;
        setProgressPercent(100);
        setTimeout(() => {
          advanceToNext();
        }, 650);
      };

      utterance.onerror = () => {
        // Fallback to timer if speech synthesis is blocked or unavailable
      };

      window.speechSynthesis.speak(utterance);
    }

    timerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(100, Math.round((elapsed / totalMs) * 100));
      setProgressPercent(pct);

      // If muted or speechSynthesis didn't fire onend within duration + buffer, auto-advance
      const bufferMs = isMuted ? 300 : 4500;
      if (elapsed >= totalMs + bufferMs && !speechFinished) {
        speechFinished = true;
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        advanceToNext();
      }
    }, 150);

    return () => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      stopSpeech();
    };
  }, [
    isOpen,
    currentIndex,
    isPlaying,
    isMuted,
    speechRate,
    advanceToNext,
    playTransitionChime,
    stopSpeech
  ]);

  // Animation tick for visual demonstrations (cycles 0..3 every 1.2 seconds)
  useEffect(() => {
    if (!isOpen) return;
    const animInterval = window.setInterval(() => {
      setAnimTick((prev) => (prev + 1) % 4);
    }, 1200);
    return () => window.clearInterval(animInterval);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSelectChapter = (idx: number, modeOverride?: 'sequential' | 'single') => {
    stopSpeech();
    if (modeOverride) {
      setPlayMode(modeOverride);
    }
    setCurrentIndex(idx);
    setProgressPercent(0);
    setIsPlaying(true);
  };

  const handleTriggerChapterAction = (chapter: GuideChapter) => {
    stopSpeech();
    setIsPlaying(false);
    onClose();
    if (chapter.actionType === 'pendaftaran') {
      onOpenFeatureModal('pendaftaran');
    } else if (chapter.actionType === 'edit') {
      onOpenFeatureModal('edit');
    } else if (chapter.actionType === 'cek') {
      onOpenFeatureModal('cek');
    } else if (chapter.actionType === 'admin') {
      onOpenAdminModal();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto">
      <div className="relative w-full max-w-6xl bg-white rounded-2xl shadow-2xl border-2 border-[#C59B27] overflow-hidden my-auto max-h-[94vh] flex flex-col">
        {/* Top Header */}
        <div className="bg-islamic-pattern px-5 sm:px-6 py-4 text-white border-b-2 border-[#C59B27] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E5C158]/20 border border-[#E5C158] flex items-center justify-center text-[#E5C158] shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-widest px-2 py-0.5 rounded-full bg-[#E5C158] text-[#06301E]">
                  Audio - Visual Animatif
                </span>
                <span className="text-xs text-emerald-100 font-medium hidden sm:inline">
                  Panduan Interaktif PSB {config.academicYear}
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-extrabold leading-snug mt-0.5">
                Petunjuk Penggunaan Aplikasi PSB {config.institutionName}
              </h2>
            </div>
          </div>

          {/* Mode Selector (Putar Teratur vs Pilihan Penjelasan) & Close Button */}
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-black/25 p-1 border border-white/15">
              <button
                type="button"
                onClick={() => {
                  setPlayMode('sequential');
                  setIsPlaying(true);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                  playMode === 'sequential'
                    ? 'bg-[#E5C158] text-[#06301E] shadow-2xs'
                    : 'text-white/80 hover:text-white'
                }`}
                title="Putar penjelasan semua fitur secara teratur dari awal sampai akhir"
              >
                <ListOrdered className="w-3.5 h-3.5" />
                <span>Putar Teratur (Semua)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlayMode('single');
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                  playMode === 'single'
                    ? 'bg-[#E5C158] text-[#06301E] shadow-2xs'
                    : 'text-white/80 hover:text-white'
                }`}
                title="Putar hanya topik penjelasan yang Anda pilih"
              >
                <MousePointerClick className="w-3.5 h-3.5" />
                <span>Pilihan Topik Saja</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                stopSpeech();
                onClose();
              }}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
              title="Tutup Petunjuk Penggunaan"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main Split Layout: Left Chapter List (Pilihan Penjelasan) & Right Animated Audio-Visual Stage */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
          {/* LEFT SIDEBAR: PILIHAN PENJELASAN FITUR (8 TOPIK) */}
          <div className="lg:col-span-4 bg-[#F6F5F0] p-4 space-y-3 overflow-y-auto max-h-[38vh] lg:max-h-[72vh]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B4F32]">
                Daftar Pilihan Penjelasan ({chapters.length} Fitur)
              </span>
              <span className="text-[11px] font-semibold text-stone-500">
                Klik topik untuk memilih
              </span>
            </div>

            <div className="space-y-2">
              {chapters.map((chap, idx) => {
                const isActive = idx === currentIndex;
                const isCompleted = idx < currentIndex;
                return (
                  <button
                    key={chap.id}
                    type="button"
                    onClick={() => handleSelectChapter(idx)}
                    className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-3 cursor-pointer ${
                      isActive
                        ? 'bg-[#0B4F32] text-white border-[#C59B27] shadow-md'
                        : isCompleted
                        ? 'bg-white text-stone-800 border-emerald-300 hover:border-[#0B4F32]'
                        : 'bg-white text-stone-700 border-stone-200/90 hover:border-[#0B4F32]'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 mt-0.5 ${
                        isActive
                          ? 'bg-[#E5C158] text-[#06301E]'
                          : isCompleted
                          ? 'bg-emerald-100 text-[#0B4F32]'
                          : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : chap.stepNumber}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-xs font-extrabold truncate ${
                            isActive ? 'text-white' : 'text-[#0B4F32]'
                          }`}
                        >
                          {chap.shortTitle}
                        </span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-bold shrink-0 ${
                            isActive
                              ? 'bg-white/15 text-[#E5C158]'
                              : 'bg-stone-100 text-stone-600'
                          }`}
                        >
                          {chap.badge}
                        </span>
                      </div>
                      <p
                        className={`text-[11px] line-clamp-1 mt-0.5 ${
                          isActive ? 'text-emerald-100' : 'text-stone-500'
                        }`}
                      >
                        {chap.title}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT STAGE: ANIMATED VISUAL SHOWCASE + AUDIO NARRATION & CONTROLS */}
          <div className="lg:col-span-8 p-5 sm:p-6 flex flex-col justify-between space-y-5 bg-white overflow-y-auto">
            <div className="space-y-4">
              {/* Chapter Title & Live Audio Equalizer Indicator */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-md bg-[#0B4F32] text-[#E5C158] text-xs font-extrabold">
                      Topik {currentChapter.stepNumber} dari {chapters.length}
                    </span>
                    <span className="text-xs font-bold text-[#9A7409]">
                      {currentChapter.badge}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-extrabold text-[#0B4F32] mt-1">
                    {currentChapter.title}
                  </h3>
                </div>

                {/* Audio Status Pill */}
                <div
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                    isPlaying && !isMuted
                      ? 'bg-emerald-50 border-emerald-300 text-[#0B4F32]'
                      : 'bg-stone-100 border-stone-200 text-stone-600'
                  }`}
                >
                  {isPlaying && !isMuted ? (
                    <>
                      <Volume2 className="w-4 h-4 text-[#0B4F32] animate-pulse" />
                      <span>Suara Narasi Aktif</span>
                      <span className="flex items-end gap-0.5 h-3">
                        <span
                          className={`w-1 bg-[#0B4F32] rounded-full transition-all duration-300 ${
                            animTick % 2 === 0 ? 'h-3' : 'h-1.5'
                          }`}
                        />
                        <span
                          className={`w-1 bg-[#C59B27] rounded-full transition-all duration-300 ${
                            animTick % 2 === 1 ? 'h-3' : 'h-1'
                          }`}
                        />
                        <span
                          className={`w-1 bg-[#0B4F32] rounded-full transition-all duration-300 ${
                            animTick === 2 ? 'h-3' : 'h-2'
                          }`}
                        />
                      </span>
                    </>
                  ) : isMuted ? (
                    <>
                      <VolumeX className="w-4 h-4 text-red-600" />
                      <span>Suara Dibisukan</span>
                    </>
                  ) : (
                    <>
                      <Pause className="w-4 h-4 text-stone-500" />
                      <span>Dijeda</span>
                    </>
                  )}
                </div>
              </div>

              {/* ANIMATED VISUAL DEMONSTRATION CANVAS FOR EACH CHAPTER */}
              <div className="relative rounded-2xl bg-gradient-to-br from-[#06301E] via-[#0B4F32] to-[#083B25] text-white p-5 sm:p-6 border-2 border-[#C59B27] shadow-lg overflow-hidden min-h-[230px] flex flex-col justify-center">
                {/* Step 1 Visual: WITA Clock, 3-Phase Countdown & Galeri */}
                {currentChapter.stepNumber === 1 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                    <div className="space-y-2.5">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E5C158] text-[#06301E] text-[11px] font-extrabold">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Sistem Waktu WITA & 3 Fase Hitung Mundur</span>
                      </div>
                      <div className="space-y-1.5 text-xs">
                        <div
                          className={`p-2.5 rounded-xl border transition-all ${
                            animTick === 0
                              ? 'bg-amber-500/30 border-[#E5C158] scale-[1.02]'
                              : 'bg-white/10 border-white/15'
                          }`}
                        >
                          <div className="font-extrabold text-[#E5C158]">
                            Fase 1: Waktu Mulai Pendaftaran
                          </div>
                          <div className="text-[11px] text-emerald-50">
                            Tampil hitung mundur mulai · Publik hanya-baca (input dikunci kecuali
                            Admin)
                          </div>
                        </div>
                        <div
                          className={`p-2.5 rounded-xl border transition-all ${
                            animTick === 1 || animTick === 2
                              ? 'bg-emerald-500/30 border-[#E5C158] scale-[1.02]'
                              : 'bg-white/10 border-white/15'
                          }`}
                        >
                          <div className="font-extrabold text-[#E5C158]">
                            Fase 2: Waktu Berakhir Pendaftaran
                          </div>
                          <div className="text-[11px] text-emerald-50">
                            Otomatis menggantikan hitung mundur mulai · Input formulir dibuka
                          </div>
                        </div>
                        <div
                          className={`p-2.5 rounded-xl border transition-all ${
                            animTick === 3
                              ? 'bg-red-500/35 border-red-300 scale-[1.02]'
                              : 'bg-white/10 border-white/15'
                          }`}
                        >
                          <div className="font-extrabold text-red-200">
                            Fase 3: &ldquo;Pendaftaran Berakhir&rdquo;
                          </div>
                          <div className="text-[11px] text-emerald-50">
                            Tampil saat waktu berakhir tiba · Input publik ditutup kembali
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-white/12 border border-white/25 p-4 text-center space-y-2">
                      <div className="text-xs font-bold uppercase tracking-wider text-[#E5C158]">
                        Status Jadwal Saat Ini ({scheduleState.badgeLabel})
                      </div>
                      <div className="text-sm font-extrabold font-mono-tabular text-white bg-black/25 py-2 px-3 rounded-lg border border-[#E5C158]/40">
                        {scheduleState.countdownText}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px] font-bold">
                        <div className="p-1.5 rounded bg-white/10 text-emerald-100">
                          🖼️ Galeri di atas Pengumuman
                        </div>
                        <div className="p-1.5 rounded bg-white/10 text-emerald-100">
                          📱 FB · IG · YT · TikTok · WA
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 2 Visual: Formulir Pendaftaran PSB */}
                {currentChapter.stepNumber === 2 && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    <div className="sm:col-span-7 bg-white text-stone-800 rounded-xl p-4 border-2 border-[#E5C158] shadow-md space-y-2.5">
                      <div className="flex items-center justify-between border-b border-stone-200 pb-2">
                        <span className="text-xs font-extrabold text-[#0B4F32] flex items-center gap-1.5">
                          <SquarePen className="w-4 h-4 text-[#C59B27]" />
                          Simulasi Pengisian Formulir PSB
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-[#0B4F32]">
                          Auto-Save Supabase
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div
                          className={`p-2 rounded-lg border transition-all ${
                            animTick === 0
                              ? 'border-[#0B4F32] bg-emerald-50 ring-2 ring-[#E5C158]'
                              : 'border-stone-200 bg-stone-50'
                          }`}
                        >
                          <div className="text-[10px] text-stone-500">Nama Calon Santri</div>
                          <div className="font-bold text-stone-900 truncate">
                            Muhammad Azzam Al-Fatih
                          </div>
                        </div>
                        <div
                          className={`p-2 rounded-lg border transition-all ${
                            animTick === 1
                              ? 'border-[#0B4F32] bg-emerald-50 ring-2 ring-[#E5C158]'
                              : 'border-stone-200 bg-stone-50'
                          }`}
                        >
                          <div className="text-[10px] text-stone-500">Jenjang & Kategori</div>
                          <div className="font-bold text-[#0B4F32]">SMP / MTs (Putra)</div>
                        </div>
                        <div
                          className={`p-2 rounded-lg border transition-all ${
                            animTick === 2
                              ? 'border-[#0B4F32] bg-emerald-50 ring-2 ring-[#E5C158]'
                              : 'border-stone-200 bg-stone-50'
                          }`}
                        >
                          <div className="text-[10px] text-stone-500">NIK (16 Digit)</div>
                          <div className="font-mono font-bold text-stone-800">
                            6401041205140001
                          </div>
                        </div>
                        <div
                          className={`p-2 rounded-lg border transition-all ${
                            animTick === 3
                              ? 'border-[#0B4F32] bg-emerald-50 ring-2 ring-[#E5C158]'
                              : 'border-stone-200 bg-stone-50'
                          }`}
                        >
                          <div className="text-[10px] text-stone-500">WhatsApp Wali Santri</div>
                          <div className="font-mono font-bold text-stone-800">081254889900</div>
                        </div>
                      </div>
                    </div>

                    <div className="sm:col-span-5 space-y-2.5 text-xs">
                      <div className="p-3 rounded-xl bg-white/10 border border-white/20 space-y-1">
                        <div className="font-extrabold text-[#E5C158]">
                          ✓ Penyimpanan Cloud Otomatis
                        </div>
                        <p className="text-[11px] text-emerald-50 leading-relaxed">
                          Setiap formulir yang dikirim otomatis memperoleh Nomor Pendaftaran Resmi
                          (contoh: <strong>PSB-TI-2027-0001</strong>) dan nomor Rekening BSI-VA.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 3 Visual: Kamera & Studio Pas Foto Latar Merah / Biru */}
                {currentChapter.stepNumber === 3 && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    <div className="sm:col-span-5 flex flex-col items-center justify-center bg-white/10 rounded-xl p-4 border border-white/20 space-y-2.5">
                      <div
                        className={`w-24 h-30 rounded-xl border-4 border-white shadow-lg flex flex-col items-center justify-end overflow-hidden transition-colors duration-500 ${
                          animTick % 2 === 0 ? 'bg-[#DC2626]' : 'bg-[#1D4ED8]'
                        }`}
                      >
                        <div className="w-10 h-10 rounded-full bg-stone-200 border-2 border-white mb-1" />
                        <div className="w-16 h-10 rounded-t-2xl bg-white border-t border-stone-200 text-[9px] font-extrabold text-stone-800 flex items-center justify-center">
                          Kemeja Putih
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-all ${
                            animTick % 2 === 0
                              ? 'bg-red-600 text-white ring-2 ring-[#E5C158] scale-105'
                              : 'bg-white/15 text-white/70'
                          }`}
                        >
                          Latar Merah (SD)
                        </span>
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-all ${
                            animTick % 2 === 1
                              ? 'bg-blue-600 text-white ring-2 ring-[#E5C158] scale-105'
                              : 'bg-white/15 text-white/70'
                          }`}
                        >
                          Latar Biru (SMP/SMA)
                        </span>
                      </div>
                    </div>

                    <div className="sm:col-span-7 space-y-2.5 text-xs">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E5C158] text-[#06301E] font-extrabold">
                        <Camera className="w-3.5 h-3.5" />
                        <span>Upload via Kamera Perangkat & Auto-Resize</span>
                      </div>
                      <p className="text-emerald-50 leading-relaxed">
                        Setiap kolom berkas persyaratan memiliki tombol <strong>Pilih File</strong>{' '}
                        dan tombol <strong>Kamera</strong>. Foto dari kamera otomatis disesuaikan
                        ukurannya (maks. 1280px) agar cepat diunggah.
                      </p>
                      <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                        <div className="p-2 rounded-lg bg-white/10 border border-white/15">
                          📸 <strong>Pas Foto Santri:</strong> Pilih Latar Merah / Biru otomatis
                        </div>
                        <div className="p-2 rounded-lg bg-white/10 border border-white/15">
                          📄 <strong>Akta, KK, KTP, Rapor:</strong> PDF atau Kamera langsung
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 4 Visual: Tahap 3 Upload adm. PSB 300 & Nomor Urut Tes */}
                {currentChapter.stepNumber === 4 && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    <div className="sm:col-span-7 bg-[#FDF8E7] text-stone-900 rounded-xl p-4 border-2 border-[#E5C158] space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="px-2.5 py-1 rounded-md bg-[#0B4F32] text-[#E5C158] text-xs font-extrabold flex items-center gap-1.5">
                          <CreditCard className="w-3.5 h-3.5" />
                          3. Upload adm. PSB 300
                        </span>
                        <span className="text-xs font-extrabold text-[#0B4F32]">
                          Rp 300.000
                        </span>
                      </div>
                      <div className="text-xs space-y-1">
                        <div>
                          Rekening Tujuan: <strong>BSI {PONDOK_ADM_BSI_NUMBER}</strong>
                        </div>
                        <div>
                          Atas Nama: <strong>{PONDOK_ADM_BSI_HOLDER}</strong>
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-[#E5C158]">
                        <span
                          className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition-all ${
                            animTick % 2 === 0
                              ? 'bg-[#0B4F32] text-white scale-105 shadow-sm'
                              : 'bg-emerald-700 text-white'
                          }`}
                        >
                          <span>📤 Tombol: adm. PSB 300</span>
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-[#E5C158]/40 border border-[#C59B27] font-mono font-extrabold text-xs text-[#06301E]">
                          No. Tes: TES-2027-001
                        </span>
                      </div>
                    </div>

                    <div className="sm:col-span-5 space-y-2 text-xs">
                      <div className="p-3 rounded-xl bg-white/10 border border-white/20 space-y-1.5">
                        <div className="font-extrabold text-[#E5C158]">
                          Bisa Upload Sekarang atau Nanti
                        </div>
                        <p className="text-[11px] text-emerald-50 leading-relaxed">
                          Bila belum sempat upload saat mengisi formulir pendaftaran, tombol{' '}
                          <strong>adm. PSB 300</strong> otomatis muncul di menu{' '}
                          <strong>Cek PSB</strong> bagi santri yang belum upload bukti transfer.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 5 Visual: Unduh Otomatis 2 File JPEG Resmi */}
                {currentChapter.stepNumber === 5 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                    <div
                      className={`p-4 rounded-xl bg-white text-stone-800 border-2 transition-all space-y-2 ${
                        animTick % 2 === 0
                          ? 'border-[#E5C158] scale-[1.02] shadow-lg'
                          : 'border-stone-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-[#0B4F32] flex items-center gap-1.5">
                          <ImageIcon className="w-4 h-4 text-[#C59B27]" />
                          File JPEG 1: Formulir Resmi PSB
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-[#0B4F32]">
                          Auto-Download
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-600">
                        Berisi Kop Resmi Pesantren, Pas Foto Santri, Biodata Lengkap, Rekening
                        BSI-VA, serta <strong>Tautan Berkas Persyaratan</strong> yang bisa diklik.
                      </p>
                    </div>

                    <div
                      className={`p-4 rounded-xl bg-white text-stone-800 border-2 transition-all space-y-2 ${
                        animTick % 2 === 1
                          ? 'border-[#E5C158] scale-[1.02] shadow-lg'
                          : 'border-stone-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-[#0B4F32] flex items-center gap-1.5">
                          <ImageIcon className="w-4 h-4 text-[#C59B27]" />
                          File JPEG 2: Kartu Tes Masuk PSB
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                          Auto-Download
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-600">
                        Berisi Nomor Urut Tes / Ujian Masuk (<strong>TES-2027-XXX</strong>), Pas
                        Foto Santri, Jadwal Materi Ujian Seleksi, & QR/Kode Validasi Panitia.
                      </p>
                    </div>
                  </div>
                )}

                {/* Step 6 Visual: Cek Status PSB & 6 Tahap Seleksi */}
                {currentChapter.stepNumber === 6 && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#E5C158] flex items-center gap-1.5">
                        <Search className="w-4 h-4" />
                        Sinkronisasi 6 Tahapan Seleksi Calon Santri - Santriwati
                      </span>
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/15 text-white">
                        BSI-VA & Surat Kelulusan PDF
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                      {[
                        '1. Data Masuk',
                        '2. Verifikasi',
                        '3. Upload adm. PSB 300',
                        '4. Ujian (✓ Admin)',
                        '5. Penilaian',
                        '6. Pengumuman'
                      ].map((label, idx) => {
                        const highlighted = idx <= (animTick + 2);
                        return (
                          <div
                            key={label}
                            className={`p-2.5 rounded-xl border text-center transition-all ${
                              highlighted
                                ? 'bg-[#E5C158] text-[#06301E] border-white font-extrabold shadow-sm'
                                : 'bg-white/10 text-white/75 border-white/15 font-semibold'
                            }`}
                          >
                            <div className="text-[11px] leading-tight">{label}</div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-emerald-100">
                      <span>
                        ✓ Ceklis pada <strong>4. Ujian</strong> aktif otomatis saat bukti transfer
                        adm. PSB 300 diverifikasi Admin.
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold">
                        <FileDown className="w-3.5 h-3.5" />
                        Unduh PDF Surat Kelulusan
                      </span>
                    </div>
                  </div>
                )}

                {/* Step 7 Visual: Edit Formulir */}
                {currentChapter.stepNumber === 7 && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    <div className="sm:col-span-6 bg-white text-stone-800 rounded-xl p-4 border border-stone-200 space-y-2.5">
                      <div className="text-xs font-extrabold text-[#0B4F32] flex items-center gap-1.5">
                        <Pencil className="w-4 h-4 text-[#C59B27]" />
                        Cari & Perbarui Data Formulir
                      </div>
                      <div className="px-3 py-1.5 rounded-lg bg-stone-100 border border-stone-300 font-mono text-xs text-[#0B4F32] font-bold">
                        🔍 PSB-TI-2027-0001
                      </div>
                      <div className="text-[11px] text-stone-600">
                        Ubah biodata atau ganti berkas persyaratan dengan konfirmasi keamanan
                        sebelum menyimpan ulang ke Supabase.
                      </div>
                    </div>
                    <div className="sm:col-span-6 space-y-2 text-xs">
                      <div className="p-3 rounded-xl bg-white/10 border border-white/20 space-y-1">
                        <div className="font-extrabold text-[#E5C158]">
                          Tersinkronisasi dengan Jadwal Hitung Mundur
                        </div>
                        <p className="text-[11px] text-emerald-50 leading-relaxed">
                          Fitur Edit Formulir dapat digunakan oleh pendaftar selama masa pendaftaran
                          sedang dibuka, dan otomatis terkunci saat waktu pendaftaran berakhir.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 8 Visual: Panel Admin Panitia PSB */}
                {currentChapter.stepNumber === 8 && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    <div className="sm:col-span-7 space-y-2">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E5C158] text-[#06301E] text-xs font-extrabold">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Klik Logo Pesantren di Header → Buka Panel Admin</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                        <div className="p-2 rounded-lg bg-white/10 border border-white/15">
                          ⏱️ Atur Hitung Mundur Mulai & Berakhir (WITA)
                        </div>
                        <div className="p-2 rounded-lg bg-white/10 border border-white/15">
                          🖼️ Kelola Galeri & Kartu Pengumuman
                        </div>
                        <div className="p-2 rounded-lg bg-white/10 border border-white/15">
                          🔗 Kelola Info Tautan, Profil, Sosmed & Maps
                        </div>
                        <div className="p-2 rounded-lg bg-white/10 border border-white/15">
                          🏦 Input BSI-VA & Ceklis Verifikasi Ujian
                        </div>
                      </div>
                    </div>

                    <div className="sm:col-span-5 bg-white text-stone-800 rounded-xl p-3.5 border-2 border-[#E5C158] space-y-2">
                      <div className="text-[11px] font-extrabold text-[#0B4F32]">
                        Tombol Aksi Cepat Tabel Santri:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <span className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-extrabold flex items-center gap-1">
                          <FileDown className="w-3 h-3" /> PDF
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-[#25D366] text-white text-[11px] font-extrabold flex items-center gap-1">
                          <MessageCircle className="w-3 h-3" /> WA
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-[#0B4F32] text-white text-[11px] font-extrabold flex items-center gap-1">
                          <ImageIcon className="w-3 h-3 text-[#E5C158]" /> JPEG
                        </span>
                      </div>
                      <p className="text-[10px] text-stone-600 leading-snug">
                        Unduh Surat Kelulusan PDF, kirim info kelulusan ke WhatsApp, & unduh 2 JPEG
                        (Formulir + Kartu Tes).
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Narration Subtitle Box & Key Points */}
              <div className="p-4 rounded-xl bg-[#FDF8E7] border border-[#E5C158] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0B4F32]">
                    Teks Narasi Audio-Visual
                  </span>
                  <span className="text-[11px] font-mono-tabular font-bold text-[#9A7409]">
                    {progressPercent}%
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-stone-800 leading-relaxed font-medium">
                  &ldquo;{currentChapter.narrationText}&rdquo;
                </p>

                {/* Progress Bar */}
                <div className="w-full h-2 rounded-full bg-stone-200 overflow-hidden">
                  <div
                    className="h-full bg-[#0B4F32] transition-all duration-150"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>

                {/* Bullet Points */}
                <ul className="space-y-1 pt-1">
                  {currentChapter.summaryPoints.map((pt, i) => (
                    <li
                      key={i}
                      className="text-xs text-stone-700 flex items-start gap-2 leading-snug"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0B4F32] shrink-0 mt-0.5" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Bottom Playback Control Bar & Direct Feature Action Button */}
            <div className="pt-3 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3">
              {/* Left Playback Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleSelectChapter(Math.max(0, currentIndex - 1))
                  }
                  disabled={currentIndex === 0}
                  className="p-2 rounded-xl border border-stone-300 hover:bg-stone-100 disabled:opacity-40 text-stone-700 transition cursor-pointer"
                  title="Topik Sebelumnya"
                >
                  <SkipBack className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setIsPlaying((prev) => !prev)}
                  className="px-4 py-2 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-4 h-4 text-[#E5C158]" />
                      <span>Jeda</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 text-[#E5C158]" />
                      <span>Putar Narasi</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleSelectChapter(Math.min(chapters.length - 1, currentIndex + 1))
                  }
                  disabled={currentIndex === chapters.length - 1}
                  className="p-2 rounded-xl border border-stone-300 hover:bg-stone-100 disabled:opacity-40 text-stone-700 transition cursor-pointer"
                  title="Topik Berikutnya"
                >
                  <SkipForward className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectChapter(0, 'sequential')}
                  className="px-2.5 py-2 rounded-xl border border-stone-300 hover:bg-stone-100 text-stone-700 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                  title="Ulangi semua penjelasan dari Topik 1 secara teratur"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Ulangi dari Awal</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsMuted((prev) => !prev)}
                  className={`px-2.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1 transition cursor-pointer ${
                    isMuted
                      ? 'border-red-300 bg-red-50 text-red-700'
                      : 'border-stone-300 hover:bg-stone-100 text-stone-700'
                  }`}
                  title={isMuted ? 'Aktifkan Suara Narasi' : 'Bisukan Suara Narasi'}
                >
                  {isMuted ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-[#0B4F32]" />
                  )}
                  <span className="hidden sm:inline">{isMuted ? 'Unmute' : 'Suara'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSpeechRate((prev) => (prev === 1 ? 1.15 : 1))}
                  className="px-2.5 py-2 rounded-xl border border-stone-300 hover:bg-stone-100 text-stone-700 text-xs font-mono font-bold transition cursor-pointer"
                  title="Kecepatan Suara Narasi"
                >
                  {speechRate}x
                </button>
              </div>

              {/* Right Direct Action Button to Open the Explained Feature */}
              {currentChapter.actionLabel && (
                <button
                  type="button"
                  onClick={() => handleTriggerChapterAction(currentChapter)}
                  className="px-4 py-2 rounded-xl bg-[#C59B27] hover:bg-[#b0891e] text-[#06301E] text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                >
                  <span>{currentChapter.actionLabel}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
