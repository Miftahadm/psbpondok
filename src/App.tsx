import React, { useState, useEffect } from 'react';
import {
  SquarePen,
  Pencil,
  Search,
  LogOut,
  Calendar,
  Inbox,
  BadgeCheck,
  Hourglass,
  ClipboardList,
  Megaphone,
  MapPin,
  Mail,
  Phone,
  Globe,
  ExternalLink,
  Bot,
  FileCode2,
  CheckCircle2,
  MessageCircle
} from 'lucide-react';
import { PSBConfig, TimelineStage } from './types';
import { RegistrationModal, ModalMode } from './components/RegistrationModal';
import { AdminModal } from './components/AdminModal';
import { GeminiAssistantDrawer } from './components/GeminiAssistantDrawer';
import { initAuth, googleLogout } from './services/googleDriveService';

const FALLBACK_CONFIG: PSBConfig = {
  institutionName: 'Pondok Pesantren Trubus Iman',
  institutionSubtitle: "Li Tahfizhil Qur'an & Pendidikan Islam Modern",
  academicYear: '2027–2028',
  logoUrl: '',
  heroHeading: 'Pendaftaran Santri/ah Baru 2027–2028',
  heroSubheading:
    'Isi formulir secara online, pantau proses pendaftaran, dan terima kabar langsung melalui E-mail / WhatsApp.',
  registrationOpenDate: '2026-11-16T00:00:00+07:00',
  registrationCloseDate: '2026-12-16T23:59:59+07:00',
  isRegistrationOpen: true,
  announcements: [
    {
      id: 'open-announcement',
      badgeText: 'PEMBUKAAN PENDAFTARAN',
      dateText: '16 November 2026',
      title: 'Pendaftaran Santri/ah Baru Telah Dibuka',
      arabicGreeting: 'بسم الله الرحمن الرحيم',
      content:
        'Pendaftaran Santri/ah Baru Pondok Pesantren Trubus Iman telah dibuka. Silakan klik tombol "Pendaftaran PSB" lalu isi formulir dengan data yang benar. Persiapkan :',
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
      content: 'Tanggal penutupan pendaftaran 16 Desember 2026',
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
      description: '',
      iconName: 'clipboard-list',
      isActive: false
    },
    {
      id: 5,
      numberLabel: '5. Pengumuman',
      title: '5. Pengumuman',
      dateRange: 'Kamis, 31 Desember 2026',
      description: '',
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

export default function App() {
  const [config, setConfig] = useState<PSBConfig>(FALLBACK_CONFIG);
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [isBlueprintOpen, setIsBlueprintOpen] = useState(false);
  const [isAiAssistantOpen, setIsAiAssistantOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [lastRegisteredNumber, setLastRegisteredNumber] = useState<string | null>(null);

  // Real-Time WIB Clock & Countdown State
  const [nowTime, setNowTime] = useState<Date>(() => new Date());

  useEffect(() => {
    initAuth();
    fetch('/api/config')
      .then((res) => res.json())
      .then((data) => {
        if (data?.config) {
          setConfig(data.config);
        }
      })
      .catch((err) => {
        console.warn('Using fallback config:', err);
      });
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  // Format current WIB Time (HH:mm:ss)
  const wibTimeString = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  })
    .format(nowTime)
    .replace(/\./g, ':');

  // Format current WIB Date (e.g., Jumat, 04 Desember 2026)
  const wibDateString = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  }).format(nowTime);

  // Compute Countdown to registrationCloseDate
  const getCountdownString = () => {
    const targetMs = new Date(config.registrationCloseDate).getTime();
    const currentMs = nowTime.getTime();
    const diff = targetMs - currentMs;

    if (isNaN(targetMs) || diff <= 0 || !config.isRegistrationOpen) {
      return 'Pendaftaran telah ditutup';
    }

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const minutes = Math.floor((diff / 1000 / 60) % 60);
    const seconds = Math.floor((diff / 1000) % 60);

    const pad = (n: number) => String(n).padStart(2, '0');
    return `Pendaftaran ditutup dalam ${days} hari ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  };

  const renderTimelineIcon = (iconName: TimelineStage['iconName']) => {
    const iconProps = { className: 'w-5 h-5 text-[#B68D1C]' };
    switch (iconName) {
      case 'inbox':
        return <Inbox {...iconProps} />;
      case 'badge-check':
        return <BadgeCheck {...iconProps} />;
      case 'hourglass':
        return <Hourglass {...iconProps} />;
      case 'clipboard-list':
        return <ClipboardList {...iconProps} />;
      case 'megaphone':
        return <Megaphone {...iconProps} />;
      default:
        return <Inbox {...iconProps} />;
    }
  };

  const handleLogoutClick = async () => {
    await googleLogout();
    setLastRegisteredNumber(null);
    showToast('Sesi formulir & koneksi Google Drive pada perangkat ini telah diakhiri.');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F5F0] text-[#112218]">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-20 right-5 z-50 max-w-sm bg-[#06301E] text-white px-4 py-3 rounded-xl shadow-xl border border-[#C59B27] flex items-center gap-2.5 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 text-[#E5C158] shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 1. DYNAMIC HEADER (Adopting Al-Muqoddasah layout with Trubus Iman Green & Gold identity) */}
      <header className="sticky top-0 z-30 bg-white border-b border-stone-200/90 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-4">
          {/* Left Brand Zone: Secret Logo-Click Admin Trigger (Password: 2011) */}
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => {
                setIsBlueprintOpen(false);
                setIsAdminModalOpen(true);
              }}
              title="Klik Logo untuk Otorisasi Admin PSB Trubus Iman"
              className="group relative flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-white border border-stone-200/80 shadow-2xs hover:border-[#C59B27] transition-all focus:outline-none shrink-0"
            >
              {config.logoUrl ? (
                <img
                  src={config.logoUrl}
                  alt={config.institutionName}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 sm:w-12 sm:h-12 object-contain"
                />
              ) : (
                /* Custom SVG Crest Emblem of Pondok Pesantren Trubus Iman (Green & Gold) */
                <svg
                  viewBox="0 0 64 64"
                  className="w-11 h-11 sm:w-12 sm:h-12"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <circle
                    cx="32"
                    cy="32"
                    r="29"
                    fill="#0B4F32"
                    stroke="#C59B27"
                    strokeWidth="2.5"
                  />
                  <circle
                    cx="32"
                    cy="32"
                    r="24.5"
                    stroke="#E5C158"
                    strokeWidth="1"
                    strokeDasharray="3 2"
                  />
                  {/* Mosque Dome & Minaret */}
                  <path
                    d="M20 35C20 26.5 26 20 32 16C38 20 44 26.5 44 35H20Z"
                    fill="#C59B27"
                  />
                  {/* Crescent & Star on top */}
                  <circle cx="32" cy="12" r="2.2" fill="#E5C158" />
                  {/* Open Qur'an Book at Base */}
                  <path
                    d="M17 44L32 40L47 44V37L32 33L17 37V44Z"
                    fill="#FFFFFF"
                  />
                  <path
                    d="M32 33V40"
                    stroke="#0B4F32"
                    strokeWidth="1.5"
                  />
                  {/* Banner Ribbon */}
                  <rect
                    x="16"
                    y="47"
                    width="32"
                    height="6"
                    rx="3"
                    fill="#C59B27"
                  />
                </svg>
              )}
            </button>

            <div>
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#0B4F32] leading-snug">
                {config.institutionName}
              </h1>
              <p className="text-xs sm:text-sm font-medium text-[#166534]">
                {config.institutionSubtitle}
              </p>
            </div>
          </div>

          {/* Right Dynamic Action Buttons: Pendaftaran PSB, Edit Formulir, Cek PSB, Logout */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {/* Button 1: Pendaftaran PSB with Gold "Dibuka" Tag */}
            <div className="relative pt-1.5">
              <span
                className={`absolute -top-1 left-3 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shadow-2xs ${
                  config.isRegistrationOpen
                    ? 'bg-[#E5C158] text-[#112218]'
                    : 'bg-red-600 text-white'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    config.isRegistrationOpen ? 'bg-red-600' : 'bg-white'
                  }`}
                />
                <span>{config.isRegistrationOpen ? 'Dibuka' : 'Ditutup'}</span>
              </span>
              <button
                type="button"
                onClick={() => setModalMode('pendaftaran')}
                className="px-4 py-2.5 rounded-xl bg-[#0B4F32] hover:bg-[#083b25] text-white text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 shadow-xs whitespace-nowrap cursor-pointer"
              >
                <SquarePen className="w-4 h-4 text-[#E5C158]" />
                <span>Pendaftaran PSB</span>
              </button>
            </div>

            {/* Button 2: Edit Formulir */}
            <div className="pt-1.5">
              <button
                type="button"
                onClick={() => setModalMode('edit')}
                className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-emerald-50/70 text-[#0B4F32] border border-[#0B4F32]/60 text-xs sm:text-sm font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Formulir</span>
              </button>
            </div>

            {/* Button 3: Cek PSB */}
            <div className="pt-1.5">
              <button
                type="button"
                onClick={() => setModalMode('cek')}
                className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-emerald-50/70 text-[#0B4F32] border border-[#0B4F32]/60 text-xs sm:text-sm font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Cek PSB</span>
              </button>
            </div>

            {/* Button 4: Gold Logout Button */}
            <div className="pt-1.5">
              <button
                type="button"
                onClick={handleLogoutClick}
                title="Keluar / Reset Sesi"
                className="p-2.5 rounded-xl bg-[#C59B27] hover:bg-[#b0891e] text-white transition-colors shadow-xs cursor-pointer"
                aria-label="Logout"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* 2. HERO BANNER WITH ISLAMIC GEOMETRIC PATTERN & REAL-TIME WIB COUNTDOWN */}
      <section className="bg-islamic-pattern text-white border-b-4 border-[#C59B27]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-11">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left Hero Typography */}
            <div className="lg:col-span-7 space-y-3">
              <div
                className="font-arabic text-2xl sm:text-3xl text-[#E5C158] tracking-wide"
                dir="rtl"
                style={{ textAlign: 'left' }}
              >
                بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
              </div>
              <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight">
                {config.heroHeading}
              </h2>
              <p className="text-sm sm:text-base text-emerald-50/90 max-w-xl leading-relaxed">
                {config.heroSubheading}
              </p>

              {/* Quick Access Utility Strip */}
              <div className="pt-2 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsAiAssistantOpen(true)}
                  className="px-3.5 py-2 rounded-lg bg-[#C59B27] hover:bg-[#b58c1e] text-[#06301E] text-xs font-bold transition-colors inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Bot className="w-4 h-4" />
                  <span>Tanya Asisten AI PSB (Gemini)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsBlueprintOpen(true);
                    setIsAdminModalOpen(true);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileCode2 className="w-4 h-4 text-[#E5C158]" />
                  <span>Blueprint Teknis & Panduan Vercel</span>
                </button>
                {lastRegisteredNumber && (
                  <span className="text-xs font-mono-tabular text-[#E5C158]">
                    No. PSB Terakhir: <strong>{lastRegisteredNumber}</strong>
                  </span>
                )}
              </div>
            </div>

            {/* Right Real-Time Clock & Countdown Glass Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-white/12 backdrop-blur-xs border border-white/25 px-6 py-6 text-center shadow-lg space-y-1.5">
                <div className="text-2xl sm:text-3xl font-extrabold font-mono-tabular tracking-tight text-white">
                  {wibTimeString}{' '}
                  <span className="text-base sm:text-lg font-bold text-emerald-100">WIB</span>
                </div>
                <div className="text-sm sm:text-base font-bold text-white">
                  {wibDateString}
                </div>
                <div className="pt-1 text-xs sm:text-sm font-bold text-[#E5C158] font-mono-tabular">
                  {getCountdownString()}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. MAIN CONTENT: PENGUMUMAN & ALUR PENDAFTARAN (5 TAHAP) */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-10">
        {/* SECTION: PENGUMUMAN */}
        <section className="space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-block w-3.5 h-3.5 rotate-45 bg-[#C59B27] rounded-[2px]" />
            <h3 className="text-lg sm:text-xl font-extrabold text-[#0B4F32]">Pengumuman</h3>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            {config.announcements.map((item) => {
              const isOpening = item.variant === 'opening';
              return (
                <article
                  key={item.id}
                  className="relative rounded-2xl bg-white border border-stone-200/90 shadow-2xs overflow-hidden flex"
                >
                  {/* Vertical Semantic Indicator Strip matching reference screenshot */}
                  <div
                    className={`w-1.5 shrink-0 ${
                      isOpening ? 'bg-[#0B6E4F]' : 'bg-[#DC2626]'
                    }`}
                  />

                  <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      {/* Card Header Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold tracking-wide ${
                            isOpening
                              ? 'bg-emerald-50 text-[#0B6E4F]'
                              : 'bg-red-50 text-[#DC2626]'
                          }`}
                        >
                          {item.badgeText}
                        </span>
                        <div className="flex items-center gap-1.5 text-xs text-stone-500 font-medium">
                          <Calendar className="w-3.5 h-3.5 text-stone-400" />
                          <span>{item.dateText}</span>
                        </div>
                      </div>

                      {/* Card Title */}
                      <h4 className="text-base sm:text-lg font-extrabold text-stone-900">
                        {item.title}
                      </h4>

                      {/* Arabic Greeting if present */}
                      {item.arabicGreeting && (
                        <p className="font-arabic text-base text-stone-800">
                          {item.arabicGreeting}
                        </p>
                      )}

                      {/* Main Announcement Prose */}
                      <p className="text-xs sm:text-sm text-stone-700 leading-relaxed">
                        {item.content}
                      </p>

                      {/* Preparation Checklist */}
                      {item.checklist && item.checklist.length > 0 && (
                        <ul className="space-y-1 text-xs sm:text-sm text-stone-700 pt-1">
                          {item.checklist.map((line, i) => {
                            const isSubLine =
                              line.startsWith('Pendaftar SD') ||
                              line.startsWith('Pendaftar SMP');
                            return (
                              <li key={i} className={isSubLine ? 'pl-2 font-medium' : ''}>
                                {isSubLine ? line : `- ${line}`}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>

                    {isOpening && (
                      <div className="pt-2 border-t border-stone-100 flex items-center justify-between">
                        <span className="text-xs text-stone-500">
                          Repositori berkas otomatis tersimpan ke Google Drive
                        </span>
                        <button
                          type="button"
                          onClick={() => setModalMode('pendaftaran')}
                          className="text-xs font-bold text-[#0B4F32] hover:underline cursor-pointer"
                        >
                          Isi Formulir Sekarang →
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* SECTION: ALUR PENDAFTARAN (5 TAHAP TIMELINE) */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="inline-block w-3.5 h-3.5 rotate-45 bg-[#C59B27] rounded-[2px]" />
              <h3 className="text-lg sm:text-xl font-extrabold text-[#0B4F32]">
                Alur Pendaftaran
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setModalMode('cek')}
              className="text-xs font-bold text-[#0B4F32] hover:underline cursor-pointer"
            >
              Cek Tahap Pendaftaran Santri →
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {config.timeline.map((stage) => (
              <div
                key={stage.id}
                onClick={() => setModalMode('cek')}
                className={`group rounded-2xl bg-white p-5 border transition-all cursor-pointer flex flex-col justify-between ${
                  stage.isActive
                    ? 'border-[#0B4F32]/40 shadow-xs hover:border-[#0B4F32]'
                    : 'border-stone-200/90 hover:border-stone-300'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-xl bg-[#FDF8E7] border border-[#E5C158]/50 flex items-center justify-center">
                      {renderTimelineIcon(stage.iconName)}
                    </div>
                    {stage.isActive && (
                      <span className="text-[11px] font-bold text-[#0B4F32]">
                        Tahap Berjalan
                      </span>
                    )}
                  </div>

                  <h4 className="text-base font-extrabold text-[#0B4F32] pt-1">
                    {stage.title}
                  </h4>

                  <div className="space-y-1 text-xs text-stone-600 leading-relaxed">
                    <p>{stage.dateRange}</p>
                    {stage.description && <p>{stage.description}</p>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* 4. FOOTER WITH ISLAMIC GEOMETRIC PATTERN & INTERACTIVE GOOGLE MAPS */}
      <footer className="bg-islamic-pattern-dark text-white border-t-4 border-[#C59B27] mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left Contact Info */}
            <div className="lg:col-span-5 space-y-4">
              <h3 className="text-lg sm:text-xl font-extrabold text-white">
                {config.institutionName}
              </h3>

              <ul className="space-y-3 text-xs sm:text-sm text-emerald-50/90">
                <li className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#E5C158] shrink-0 mt-0.5" />
                  <span>{config.contact.address}</span>
                </li>
                <li className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-[#E5C158] shrink-0" />
                  <a
                    href={`mailto:${config.contact.email}`}
                    className="hover:text-[#E5C158] transition-colors"
                  >
                    {config.contact.email}
                  </a>
                </li>
                <li className="flex items-center gap-3">
                  <Phone className="w-4 h-4 text-[#E5C158] shrink-0" />
                  <a
                    href={`tel:${config.contact.phone}`}
                    className="font-mono-tabular hover:text-[#E5C158] transition-colors"
                  >
                    {config.contact.phone}
                  </a>
                </li>
                <li className="flex items-center gap-3">
                  <MessageCircle className="w-4 h-4 text-[#E5C158] shrink-0" />
                  <a
                    href={`https://wa.me/62${config.contact.whatsapp.replace(/^0/, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#E5C158] font-medium hover:underline"
                  >
                    WhatsApp Admin PSB: {config.contact.whatsapp}
                  </a>
                </li>
                <li className="flex items-center gap-3">
                  <Globe className="w-4 h-4 text-[#E5C158] shrink-0" />
                  <a
                    href={`https://${config.contact.website}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#E5C158] font-medium hover:underline"
                  >
                    {config.contact.website}
                  </a>
                </li>
              </ul>
            </div>

            {/* Right Interactive Google Maps Card */}
            <div className="lg:col-span-7">
              <div className="relative rounded-2xl overflow-hidden border-2 border-white/20 shadow-xl bg-stone-200 h-64 sm:h-72">
                <iframe
                  title={`Peta Lokasi ${config.institutionName}`}
                  src={config.contact.mapsEmbedUrl}
                  className="w-full h-full border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
                <a
                  href={config.contact.mapsExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="absolute top-3 left-3 px-3.5 py-2 rounded-lg bg-white text-[#0B4F32] text-xs font-bold shadow-md hover:bg-stone-50 transition-colors inline-flex items-center gap-1.5"
                >
                  <span>Buka di Maps</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="border-t border-white/10 py-4 text-center text-xs text-emerald-100/70 px-4">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>
              © {new Date().getFullYear()} {config.institutionName} · Tahun Ajaran{' '}
              {config.academicYear}
            </span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => {
                  setIsBlueprintOpen(true);
                  setIsAdminModalOpen(true);
                }}
                className="hover:text-[#E5C158] underline cursor-pointer"
              >
                Dokumentasi Arsitektur & Blueprint
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={() => {
                  setIsBlueprintOpen(false);
                  setIsAdminModalOpen(true);
                }}
                className="hover:text-[#E5C158] cursor-pointer"
              >
                Klik Logo untuk Panel Admin (2011)
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* 5. FLOATING SOCIAL BUTTONS (RIGHT SIDE) + FLOATING AI ASSISTANT */}
      <div className="fixed right-3.5 top-1/2 -translate-y-1/2 z-40 flex flex-col items-center gap-2.5">
        {/* WhatsApp */}
        <a
          href={`https://wa.me/62${config.contact.whatsapp.replace(/^0/, '')}`}
          target="_blank"
          rel="noopener noreferrer"
          title="Hubungi WhatsApp Admin PSB"
          className="w-10 h-10 rounded-full bg-[#25D366] text-white shadow-lg hover:scale-105 transition-transform flex items-center justify-center"
        >
          <MessageCircle className="w-5 h-5" />
        </a>

        {/* Instagram */}
        <a
          href="https://instagram.com"
          target="_blank"
          rel="noopener noreferrer"
          title="Instagram Resmi Pondok Pesantren Trubus Iman"
          className="w-10 h-10 rounded-full bg-[#E1306C] text-white shadow-lg hover:scale-105 transition-transform flex items-center justify-center"
        >
          <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
            <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
          </svg>
        </a>

        {/* YouTube */}
        <a
          href="https://youtube.com"
          target="_blank"
          rel="noopener noreferrer"
          title="YouTube Resmi Pondok Pesantren Trubus Iman"
          className="w-10 h-10 rounded-full bg-[#FF0000] text-white shadow-lg hover:scale-105 transition-transform flex items-center justify-center"
        >
          <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
            <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
          </svg>
        </a>

        {/* Facebook */}
        <a
          href="https://facebook.com"
          target="_blank"
          rel="noopener noreferrer"
          title="Facebook Resmi Pondok Pesantren Trubus Iman"
          className="w-10 h-10 rounded-full bg-[#1877F2] text-white shadow-lg hover:scale-105 transition-transform flex items-center justify-center"
        >
          <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
            <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
          </svg>
        </a>

        {/* Gemini AI Smart Assistant Trigger */}
        <button
          type="button"
          onClick={() => setIsAiAssistantOpen(true)}
          title="Tanya Asisten Cerdas PSB (Gemini AI)"
          className="w-10 h-10 rounded-full bg-[#0B4F32] border-2 border-[#C59B27] text-[#E5C158] shadow-lg hover:scale-105 transition-transform flex items-center justify-center cursor-pointer"
        >
          <Bot className="w-5 h-5" />
        </button>
      </div>

      {/* MODALS & DRAWERS */}
      <RegistrationModal
        mode={modalMode}
        onClose={() => setModalMode(null)}
        driveFolderName={config.driveConfig.folderName}
        onApplicantSaved={(app) => {
          setLastRegisteredNumber(app.registrationNumber);
          showToast(`Data pendaftaran ${app.registrationNumber} berhasil disimpan.`);
        }}
      />

      <AdminModal
        isOpen={isAdminModalOpen}
        onClose={() => {
          setIsAdminModalOpen(false);
          setIsBlueprintOpen(false);
        }}
        config={config}
        onConfigUpdated={(newCfg) => {
          setConfig(newCfg);
          showToast('Konfigurasi PSB Pondok Pesantren Trubus Iman berhasil diperbarui.');
        }}
        initialTab={isBlueprintOpen ? 'blueprint' : 'konten'}
        skipAuthForBlueprint={isBlueprintOpen}
      />

      <GeminiAssistantDrawer
        isOpen={isAiAssistantOpen}
        onClose={() => setIsAiAssistantOpen(false)}
        institutionName={config.institutionName}
      />
    </div>
  );
}
