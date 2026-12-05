import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  SquarePen,
  Pencil,
  Search,
  Calendar,
  Inbox,
  BadgeCheck,
  CreditCard,
  Hourglass,
  ClipboardList,
  Megaphone,
  MapPin,
  Mail,
  Phone,
  Globe,
  ExternalLink,
  CheckCircle2,
  MessageCircle,
  Lock,
  Clock,
  Image as ImageIcon,
  X,
  PlayCircle
} from 'lucide-react';
import { GalleryItem, PersistenceMetaSummary, PSBConfig, TimelineStage } from './types';
import { RegistrationModal, ModalMode } from './components/RegistrationModal';
import { AdminModal } from './components/AdminModal';
import { AudioVisualGuideModal } from './components/AudioVisualGuideModal';
import {
  initSupabaseConnection,
  subscribeToCloudLiveSync
} from './services/supabaseStorageService';
import { subscribeFirestorePSBConfig } from './services/firebasePsbService';
import {
  fetchPSBConfigBundle,
  DEFAULT_PSB_CONFIG,
  normalizeConfig
} from './services/psbApiService';
import { getRegistrationCountdownState } from './utils/registrationSchedule';
import {
  buildDynamicGuideChapters,
  hasGuideUpdate,
  markGuideSeen
} from './utils/guideEngine';

export default function App() {
  const [config, setConfig] = useState<PSBConfig>(DEFAULT_PSB_CONFIG);
  const [persistenceMeta, setPersistenceMeta] = useState<PersistenceMetaSummary | undefined>(
    undefined
  );
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [isGuideModalOpen, setIsGuideModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [lastRegisteredNumber, setLastRegisteredNumber] = useState<string | null>(null);
  const [logoImgError, setLogoImgError] = useState(false);
  const [selectedGalleryItem, setSelectedGalleryItem] = useState<GalleryItem | null>(null);
  const [seenGuideTick, setSeenGuideTick] = useState(0);

  // Real-Time WITA Clock & Countdown State
  const [nowTime, setNowTime] = useState<Date>(() => new Date());

  const syncLiveConfig = useCallback(async () => {
    try {
      const { config: cfg, persistenceMeta: meta } = await fetchPSBConfigBundle();
      setConfig(cfg);
      if (meta) setPersistenceMeta(meta);
    } catch {
      // Keep current config cleanly if offline
    }
  }, []);

  useEffect(() => {
    initSupabaseConnection();
    void syncLiveConfig();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void syncLiveConfig();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('online', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const unsubscribeFirebase = subscribeFirestorePSBConfig(
      (cloudCfg, currentWebVersion) => {
        setConfig((prev) => {
          const prevTs = prev.updatedAt ? new Date(prev.updatedAt).getTime() : 0;
          const nextTs = cloudCfg.updatedAt ? new Date(cloudCfg.updatedAt).getTime() : 0;
          if (nextTs >= prevTs) {
            return normalizeConfig({ ...prev, ...cloudCfg });
          }
          return prev;
        });
        if (currentWebVersion) {
          setPersistenceMeta((prev) => ({
            ...(prev || {}),
            currentWebVersion
          }));
        }
      }
    );

    const unsubscribeRealtime = subscribeToCloudLiveSync((eventType) => {
      if (eventType === 'config' || eventType === 'versions') {
        void syncLiveConfig();
      }
    });

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('online', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      unsubscribeFirebase();
      unsubscribeRealtime();
    };
  }, [syncLiveConfig]);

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

  // Format current WITA Time (HH:mm:ss)
  const witaTimeString = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  })
    .format(nowTime)
    .replace(/\./g, ':');

  // Format current WITA Date (e.g., Jumat, 04 Desember 2026)
  const witaDateString = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  }).format(nowTime);

  // Compute 3-phase registration schedule & countdown state (upcoming -> open -> ended)
  const scheduleState = getRegistrationCountdownState(config, nowTime);

  // Automatically synchronize Audio-Visual Guide whenever app code or config updates
  const guideBundle = useMemo(
    () => buildDynamicGuideChapters(config, scheduleState, persistenceMeta),
    [
      config,
      scheduleState.phase,
      scheduleState.openDateFormattedWita,
      scheduleState.closeDateFormattedWita,
      scheduleState.badgeLabel,
      persistenceMeta
    ]
  );

  const guideHasUpdate = useMemo(
    () => hasGuideUpdate(guideBundle.guideSignature),
    [guideBundle.guideSignature, seenGuideTick]
  );

  const handleGuideSeen = useCallback((sig: string) => {
    markGuideSeen(sig);
    setSeenGuideTick((prev) => prev + 1);
  }, []);

  const renderTimelineIcon = (iconName: TimelineStage['iconName']) => {
    const iconProps = { className: 'w-5 h-5 text-[#B68D1C]' };
    switch (iconName) {
      case 'inbox':
        return <Inbox {...iconProps} />;
      case 'badge-check':
        return <BadgeCheck {...iconProps} />;
      case 'credit-card':
        return <CreditCard {...iconProps} />;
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
                setIsAdminModalOpen(true);
              }}
              title="Klik Logo untuk Otorisasi Admin PSB Trubus Iman"
              className="group relative flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-white border border-stone-200/80 shadow-2xs hover:border-[#C59B27] transition-all focus:outline-none shrink-0"
            >
              {!logoImgError &&
              (config.logoUrl ||
                'https://trubusiman.sch.id/wp-content/uploads/2023/02/Desain-tanpa-judul.png') ? (
                <img
                  src={
                    config.logoUrl ||
                    'https://trubusiman.sch.id/wp-content/uploads/2023/02/Desain-tanpa-judul.png'
                  }
                  alt={config.institutionName}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoImgError(true)}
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
            {/* Button 1: Pendaftaran PSB with Dynamic Status Tag (Belum Dibuka / Dibuka / Berakhir) */}
            <div className="relative pt-1.5">
              <span
                className={`absolute -top-1 left-3 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shadow-2xs ${
                  scheduleState.phase === 'open'
                    ? 'bg-[#E5C158] text-[#112218]'
                    : scheduleState.phase === 'upcoming'
                    ? 'bg-amber-500 text-white'
                    : 'bg-red-600 text-white'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    scheduleState.phase === 'open' ? 'bg-red-600' : 'bg-white'
                  }`}
                />
                <span>{scheduleState.badgeLabel}</span>
              </span>
              <button
                type="button"
                onClick={() => setModalMode('pendaftaran')}
                className={`px-4 py-2.5 rounded-xl text-white text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 shadow-xs whitespace-nowrap cursor-pointer ${
                  scheduleState.canPublicInput
                    ? 'bg-[#0B4F32] hover:bg-[#083b25]'
                    : 'bg-stone-600 hover:bg-stone-700'
                }`}
              >
                {scheduleState.canPublicInput ? (
                  <SquarePen className="w-4 h-4 text-[#E5C158]" />
                ) : (
                  <Lock className="w-4 h-4 text-[#E5C158]" />
                )}
                <span>Pendaftaran PSB</span>
              </button>
            </div>

            {/* Button 2: Edit Formulir */}
            <div className="pt-1.5">
              <button
                type="button"
                onClick={() => setModalMode('edit')}
                className={`px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  scheduleState.canPublicInput
                    ? 'bg-white hover:bg-emerald-50/70 text-[#0B4F32] border-[#0B4F32]/60'
                    : 'bg-stone-100 hover:bg-stone-200/80 text-stone-600 border-stone-300'
                }`}
              >
                {scheduleState.canPublicInput ? (
                  <Pencil className="w-3.5 h-3.5" />
                ) : (
                  <Lock className="w-3.5 h-3.5" />
                )}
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

            {/* Button 4: Petunjuk Penggunaan Aplikasi (Audio-Visual Animatif) */}
            <div className="relative pt-1.5">
              {guideHasUpdate && (
                <span className="absolute -top-1 right-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-[#0B4F32] text-[#E5C158] border border-[#E5C158] shadow-2xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-300 animate-pulse" />
                  Diperbarui
                </span>
              )}
              <button
                type="button"
                onClick={() => setIsGuideModalOpen(true)}
                className="px-3.5 py-2.5 rounded-xl bg-[#FDF8E7] hover:bg-[#f7ecc6] text-[#06301E] border border-[#C59B27] text-xs sm:text-sm font-extrabold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-2xs"
                title="Petunjuk Penggunaan Aplikasi Secara Audio-Visual Animatif (Otomatis Tersinkronisasi)"
              >
                <PlayCircle className="w-4 h-4 text-[#0B4F32]" />
                <span>Petunjuk Audio-Visual</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* 2. HERO BANNER WITH ISLAMIC GEOMETRIC PATTERN & REAL-TIME WITA COUNTDOWN */}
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

              <div className="pt-1 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsGuideModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#E5C158] hover:bg-[#d8b247] text-[#06301E] text-xs sm:text-sm font-extrabold shadow-md transition cursor-pointer"
                >
                  <PlayCircle className="w-4 h-4 text-[#0B4F32]" />
                  <span>Panduan Audio-Visual Animatif Penggunaan Aplikasi</span>
                  {guideHasUpdate && (
                    <span className="px-2 py-0.5 rounded-full bg-[#0B4F32] text-[#E5C158] text-[10px] font-extrabold">
                      Update v{guideBundle.guideSignature}
                    </span>
                  )}
                </button>

                {lastRegisteredNumber && (
                  <span className="text-xs font-mono-tabular text-[#E5C158]">
                    No. PSB Terakhir: <strong>{lastRegisteredNumber}</strong>
                  </span>
                )}
              </div>
            </div>

            {/* Right Real-Time Clock & Dynamic 3-Phase Countdown Glass Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-white/12 backdrop-blur-xs border border-white/25 px-6 py-6 text-center shadow-lg space-y-2">
                <div className="text-2xl sm:text-3xl font-extrabold font-mono-tabular tracking-tight text-white">
                  {witaTimeString}{' '}
                  <span className="text-base sm:text-lg font-bold text-emerald-100">WITA</span>
                </div>
                <div className="text-sm sm:text-base font-bold text-white">
                  {witaDateString}
                </div>

                {/* Phase-Aware Countdown Box */}
                <div
                  className={`mt-2 rounded-xl px-4 py-3 border ${
                    scheduleState.phase === 'ended'
                      ? 'bg-red-950/60 border-red-400/50'
                      : scheduleState.phase === 'upcoming'
                      ? 'bg-amber-950/55 border-[#E5C158]/60'
                      : 'bg-black/20 border-white/20'
                  }`}
                >
                  <div className="inline-flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-100/90">
                    {scheduleState.phase === 'open' ? (
                      <Clock className="w-3.5 h-3.5 text-[#E5C158]" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-[#E5C158]" />
                    )}
                    <span>{scheduleState.countdownLabel}</span>
                  </div>

                  <div
                    className={`pt-1 font-extrabold font-mono-tabular ${
                      scheduleState.phase === 'ended'
                        ? 'text-lg sm:text-xl text-red-200 tracking-wide'
                        : 'text-xs sm:text-sm text-[#E5C158]'
                    }`}
                  >
                    {scheduleState.countdownText}
                  </div>

                  {scheduleState.phase === 'upcoming' && (
                    <div className="pt-1.5 text-[11px] text-amber-100/95 leading-snug">
                      Dibuka: <strong>{scheduleState.openDateFormattedWita}</strong>
                      <br />
                      <span className="text-amber-200/90">
                        Mode Publik Hanya-Baca · Input data belum dibuka (kecuali Admin)
                      </span>
                    </div>
                  )}

                  {scheduleState.phase === 'open' && (
                    <div className="pt-1 text-[11px] text-emerald-100/85">
                      Batas Akhir: <strong>{scheduleState.closeDateFormattedWita}</strong>
                    </div>
                  )}

                  {scheduleState.phase === 'ended' && (
                    <div className="pt-1 text-[11px] text-red-100/90">
                      Jadwal Berakhir: <strong>{scheduleState.closeDateFormattedWita}</strong> ·
                      Input publik ditutup
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. MAIN CONTENT: GALERI, PENGUMUMAN & ALUR PENDAFTARAN */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-10">
        {/* SECTION: GALERI (DI ATAS PENGUMUMAN) */}
        {config.gallery && config.gallery.filter((g) => Boolean(g.imageUrl)).length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-block w-3.5 h-3.5 rotate-45 bg-[#C59B27] rounded-[2px]" />
                <h3 className="text-lg sm:text-xl font-extrabold text-[#0B4F32]">Galeri</h3>
              </div>
              <span className="text-xs font-semibold text-stone-500">
                Dokumentasi & Kegiatan {config.institutionName}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {config.gallery
                .filter((g) => Boolean(g.imageUrl))
                .map((item, idx) => {
                  const hasDescription = Boolean(item.description && item.description.trim());
                  return (
                    <div
                      key={item.id || idx}
                      onClick={() => setSelectedGalleryItem(item)}
                      className="group rounded-2xl bg-white border border-stone-200/90 shadow-2xs hover:border-[#0B4F32] hover:shadow-md transition-all overflow-hidden flex flex-col cursor-pointer"
                    >
                      <div className="relative w-full h-52 sm:h-56 bg-stone-100 overflow-hidden">
                        <img
                          src={item.imageUrl}
                          alt={
                            hasDescription
                              ? item.description
                              : `Galeri ${config.institutionName} #${idx + 1}`
                          }
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-black/55 backdrop-blur-2xs text-white text-[10px] font-bold flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <ImageIcon className="w-3 h-3 text-[#E5C158]" />
                          <span>Perbesar</span>
                        </div>
                      </div>

                      {hasDescription && (
                        <div className="p-4 border-t border-stone-100 bg-white flex-1 flex items-center">
                          <p className="text-xs sm:text-sm font-medium text-stone-700 leading-relaxed">
                            {item.description}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </section>
        )}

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
                      <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-2">
                        <span className="text-xs text-stone-500">
                          {scheduleState.canPublicInput
                            ? 'Seluruh data & berkas otomatis tersimpan di Supabase'
                            : scheduleState.phase === 'upcoming'
                            ? `Input formulir dibuka pada ${scheduleState.openDateFormattedWita}`
                            : 'Pendaftaran Berakhir · Penginputan publik ditutup'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setModalMode('pendaftaran')}
                          className={`text-xs font-bold hover:underline cursor-pointer shrink-0 inline-flex items-center gap-1 ${
                            scheduleState.canPublicInput ? 'text-[#0B4F32]' : 'text-stone-500'
                          }`}
                        >
                          {!scheduleState.canPublicInput && <Lock className="w-3 h-3" />}
                          <span>
                            {scheduleState.canPublicInput
                              ? 'Isi Formulir Sekarang →'
                              : scheduleState.phase === 'upcoming'
                              ? 'Belum Dibuka'
                              : 'Pendaftaran Berakhir'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* SECTION: ALUR PENDAFTARAN (6 TAHAP TIMELINE TERMASUK 3. UPLOAD ADM. PSB 300) */}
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
              Cek Tahap Pendaftaran & Upload adm. PSB 300 →
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            {config.timeline.map((stage) => {
              const isAdmStage =
                stage.id === 3 ||
                stage.title.toLowerCase().includes('adm. psb 300') ||
                stage.title.toLowerCase().includes('upload adm');
              return (
                <div
                  key={stage.id}
                  onClick={() => setModalMode('cek')}
                  className={`group rounded-2xl bg-white p-5 border transition-all cursor-pointer flex flex-col justify-between ${
                    isAdmStage
                      ? 'border-[#C59B27] bg-[#FDF8E7]/40 shadow-xs hover:border-[#0B4F32]'
                      : stage.isActive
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

                  {isAdmStage && (
                    <div className="pt-3 mt-3 border-t border-[#E5C158]/50 flex items-center justify-between text-[11px] font-extrabold text-[#0B4F32] group-hover:underline">
                      <span>Upload di Cek PSB →</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* SECTION: SYARAT, MEKANISME & BIAYA PENDAFTARAN (BROSUR RESMI TA 2027-2028) */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="inline-block w-3.5 h-3.5 rotate-45 bg-[#C59B27] rounded-[2px]" />
              <h3 className="text-lg sm:text-xl font-extrabold text-[#0B4F32]">
                Syarat, Mekanisme & Biaya Pendaftaran TA 2027–2028
              </h3>
            </div>
            <span className="text-xs font-bold text-[#06301E] bg-[#FDF8E7] border border-[#C59B27]/70 px-3 py-1 rounded-lg">
              Pondok Pesantren Trubus Iman · Berfikir Modern, Berakhlak Al-Qur&apos;an
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Syarat & Mekanisme Pendaftaran */}
            <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Syarat Pendaftaran */}
              <div className="rounded-2xl bg-white border border-stone-200/90 shadow-2xs p-5 sm:p-6 space-y-3">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#0B4F32] text-[#E5C158] text-xs font-extrabold tracking-wide">
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span>Syarat Pendaftaran</span>
                </div>
                <ul className="space-y-2 text-xs sm:text-sm text-stone-700 leading-relaxed pt-1">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#0B4F32] shrink-0 mt-0.5" />
                    <span>
                      Biaya Pendaftaran <strong>Rp. 300.000</strong>
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#0B4F32] shrink-0 mt-0.5" />
                    <span>Fotokopi Akta Kelahiran anak (1 lembar)</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#0B4F32] shrink-0 mt-0.5" />
                    <span>Fotokopi KTP (orang tua/wali), KK dan KIA (1 lembar)</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#0B4F32] shrink-0 mt-0.5" />
                    <span>Pas Foto 3x4 (2 lembar)</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#0B4F32] shrink-0 mt-0.5" />
                    <span>Surat Keterangan Lulus dari Sekolah Sebelumnya</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#0B4F32] shrink-0 mt-0.5" />
                    <span>Surat Kesehatan (Rumah Sakit, Klinik atau dari Puskesmas)</span>
                  </li>
                </ul>
              </div>

              {/* Mekanisme Pendaftaran */}
              <div className="rounded-2xl bg-white border border-stone-200/90 shadow-2xs p-5 sm:p-6 space-y-3">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#0B4F32] text-[#E5C158] text-xs font-extrabold tracking-wide">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Mekanisme Pendaftaran</span>
                </div>
                <ol className="space-y-2.5 text-xs sm:text-sm text-stone-700 leading-relaxed pt-1">
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#FDF8E7] border border-[#C59B27] text-[#0B4F32] text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      Pengambilan dan penyerahan formulir pendaftaran dimulai pada tanggal{' '}
                      <strong className="text-[#0B4F32]">04 Januari 2027 – 28 Februari 2027</strong>{' '}
                      di kantor Al-Fatihah Pondok Pesantren Trubus Iman.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#FDF8E7] border border-[#C59B27] text-[#0B4F32] text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      Mengikuti sosialisasi calon wali santri dan santriwati bersama pimpinan pondok
                      dan wawancara calon santri-santriwati pada tanggal{' '}
                      <strong className="text-[#0B4F32]">27 Maret 2027</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#FDF8E7] border border-[#C59B27] text-[#0B4F32] text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <span>
                      Pelunasan biaya pendaftaran dimulai pada tanggal{' '}
                      <strong className="text-[#0B4F32]">27 Maret 2027 – 10 April 2027</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#FDF8E7] border border-[#C59B27] text-[#0B4F32] text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                      4
                    </span>
                    <span>
                      Awal masuk tahun ajaran baru untuk santri-santriwati baru tanggal{' '}
                      <strong className="text-[#0B4F32]">11 Juli 2027</strong>.
                    </span>
                  </li>
                </ol>
              </div>
            </div>

            {/* Clickable Brosur Resmi Preview Card */}
            <div className="lg:col-span-4">
              <div
                onClick={() =>
                  setSelectedGalleryItem({
                    id: 'brosur-resmi-2027-2028',
                    imageUrl: '/assets/aistudio/IMG-20261121-WA0033_1__559b46ca.jpg',
                    description:
                      'Brosur Resmi Penerimaan Santri & Santriwati Baru Pondok Pesantren Trubus Iman TA 2027–2028 (Syarat, Mekanisme & Biaya MTs / MA)'
                  })
                }
                className="group h-full rounded-2xl bg-white border-2 border-[#C59B27]/80 hover:border-[#0B4F32] shadow-xs hover:shadow-md transition-all overflow-hidden flex flex-col cursor-pointer"
              >
                <div className="relative h-56 sm:h-64 bg-stone-100 overflow-hidden">
                  <img
                    src="/assets/aistudio/IMG-20261121-WA0033_1__559b46ca.jpg"
                    alt="Brosur Resmi PSB Pondok Pesantren Trubus Iman TA 2027-2028"
                    className="w-full h-full object-cover object-top group-hover:scale-103 transition-transform duration-300"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#06301E]/90 via-[#06301E]/45 to-transparent p-3.5 text-white flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#E5C158]">
                      Brosur Resmi PSB 2027–2028
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 border border-white/25 text-[11px] font-bold">
                      <ImageIcon className="w-3.5 h-3.5 text-[#E5C158]" />
                      <span>Lihat Brosur Penuh</span>
                    </span>
                  </div>
                </div>
                <div className="p-4 bg-[#FDF8E7]/60 border-t border-[#E5C158]/40 text-xs text-stone-700 leading-relaxed flex-1 flex flex-col justify-center">
                  <div className="font-bold text-[#0B4F32]">
                    Klik untuk memperbesar brosur resmi TA 2027–2028
                  </div>
                  <p className="text-[11px] text-stone-600 mt-0.5">
                    Data pendaftaran calon santri baru otomatis tersimpan di Supabase (kaizura01@gmail.com).
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 9-Row Daftar Administrasi Pembayaran PSB Table (Biaya MTs vs Biaya MA) */}
          <div className="rounded-2xl bg-[#06301E] text-white border-2 border-[#C59B27] shadow-md overflow-hidden">
            <div className="bg-islamic-pattern px-5 sm:px-6 py-4 border-b border-[#C59B27]/50 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#E5C158]">
                  Biaya Pendaftaran
                </div>
                <h4 className="text-base sm:text-lg font-extrabold text-white">
                  Daftar Administrasi Pembayaran PSB Pondok Pesantren Trubus Iman TA 2027–2028
                </h4>
              </div>
              <span className="px-3 py-1 rounded-lg bg-[#E5C158] text-[#06301E] text-xs font-extrabold">
                Pelunasan: 27 Maret – 10 April 2027
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-white/15 bg-black/20 text-[#E5C158]">
                    <th className="py-3 px-4 sm:px-6 font-extrabold">
                      Rincian Daftar Administrasi Pembayaran PSB
                    </th>
                    <th className="py-3 px-4 sm:px-6 font-extrabold text-right whitespace-nowrap">
                      Biaya MTs
                    </th>
                    <th className="py-3 px-4 sm:px-6 font-extrabold text-right whitespace-nowrap">
                      Biaya MA
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-emerald-50/95">
                  {[
                    ['1. Infaq Gedung', 'Rp. 2.500.000', 'Rp. 2.500.000'],
                    ['2. Seragam pondok dan olahraga', 'Rp. 1.000.000', 'Rp. 1.000.000'],
                    ['3. Biaya Kesehatan (1 Tahun)', 'Rp. 300.000', 'Rp. 300.000'],
                    ['4. Biaya Kertas (1 Tahun)', 'Rp. 500.000', 'Rp. 500.000'],
                    ['5. Biaya Makan & SPP Juli 2027 (Setiap Bulan)', 'Rp. 1.000.000', 'Rp. 1.000.000'],
                    [
                      '6. Biaya Perpustakaan Digital (1 tahun) | VA Santri-Santriwati | Kartu Pelajar | Sampul Rapor',
                      'Rp. 500.000',
                      'Rp. 500.000'
                    ],
                    ['7. Biaya Kegiatan (1 Tahun)', 'Rp. 500.000', 'Rp. 500.000'],
                    ['8. Buku Paket MTs | MA', 'Rp. 1.910.000', 'Rp. 2.410.000'],
                    ['9. Kasur, Tas Sandal, Rompi Sholat (Putra)', 'Rp. 790.000', 'Rp. 790.000']
                  ].map(([label, biayaMts, biayaMa], idx) => (
                    <tr key={idx} className="hover:bg-white/5 transition-colors">
                      <td className="py-2.5 px-4 sm:px-6 font-medium">{label}</td>
                      <td className="py-2.5 px-4 sm:px-6 text-right font-mono-tabular font-semibold whitespace-nowrap">
                        {biayaMts}
                      </td>
                      <td className="py-2.5 px-4 sm:px-6 text-right font-mono-tabular font-semibold whitespace-nowrap">
                        {biayaMa}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-[#0B4F32] border-t-2 border-[#C59B27] text-sm sm:text-base font-extrabold">
                    <td className="py-3.5 px-4 sm:px-6 text-right text-white tracking-wide">
                      TOTAL
                    </td>
                    <td className="py-3.5 px-4 sm:px-6 text-right font-mono-tabular text-[#E5C158] whitespace-nowrap">
                      Rp. 9.000.000
                    </td>
                    <td className="py-3.5 px-4 sm:px-6 text-right font-mono-tabular text-[#E5C158] whitespace-nowrap">
                      Rp. 9.500.000
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </section>

        {/* SECTION: INFO TAUTAN (Managed from Admin Panel: Link/Tautan, Deskripsi & Thumbnail) */}
        {config.infoLinks && config.infoLinks.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-block w-3.5 h-3.5 rotate-45 bg-[#C59B27] rounded-[2px]" />
              <h3 className="text-lg sm:text-xl font-extrabold text-[#0B4F32]">
                Info Tautan & Informasi Resmi
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {config.infoLinks.map((linkItem) => (
                <a
                  key={linkItem.id}
                  href={linkItem.url || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group rounded-2xl bg-white p-4 border border-stone-200/90 shadow-2xs hover:border-[#0B4F32] hover:shadow-md transition-all flex items-start gap-4"
                >
                  {/* Small Thumbnail Image */}
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-[#F6F5F0] border border-[#C59B27]/40 overflow-hidden shrink-0 flex items-center justify-center p-1.5">
                    {linkItem.thumbnailUrl ? (
                      <img
                        src={linkItem.thumbnailUrl}
                        alt={linkItem.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <Globe className="w-7 h-7 text-[#0B4F32]" />
                    )}
                  </div>

                  {/* Link Title, Description & URL Indicator */}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm sm:text-base font-extrabold text-[#0B4F32] group-hover:text-[#06301E] leading-snug line-clamp-2">
                        {linkItem.title}
                      </h4>
                      <ExternalLink className="w-4 h-4 text-[#C59B27] shrink-0 mt-0.5 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                    <p className="text-xs text-stone-600 leading-relaxed line-clamp-3">
                      {linkItem.description}
                    </p>
                    <div className="pt-0.5 text-[11px] font-semibold text-[#0B6E4F] truncate">
                      {linkItem.url}
                    </div>
                  </div>
                </a>
              ))}
            </div>
          </section>
        )}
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
                {Boolean(config.contact.email && config.contact.email.trim()) && (
                  <li className="flex items-center gap-3">
                    <Mail className="w-4 h-4 text-[#E5C158] shrink-0" />
                    <a
                      href={`mailto:${config.contact.email}`}
                      className="hover:text-[#E5C158] transition-colors"
                    >
                      {config.contact.email}
                    </a>
                  </li>
                )}
                {Array.isArray(config.contact.contactPersons) &&
                config.contact.contactPersons.length > 0 ? (
                  <li className="flex items-start gap-3">
                    <Phone className="w-4 h-4 text-[#E5C158] shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-bold text-white">Informasi dan narahubung:</div>
                      <ul className="space-y-0.5 text-emerald-50/90">
                        {config.contact.contactPersons.map((cp, idx) => {
                          const digits = String(cp.phone || '').replace(/\D/g, '');
                          const waDigits = digits.startsWith('0')
                            ? `62${digits.slice(1)}`
                            : digits.startsWith('62')
                            ? digits
                            : `62${digits}`;
                          return (
                            <li key={`${cp.name}-${idx}`}>
                              <a
                                href={`https://wa.me/${waDigits}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="hover:text-[#E5C158] transition-colors"
                              >
                                - {cp.name}:{' '}
                                <span className="font-mono-tabular font-semibold">{cp.phone}</span>
                              </a>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </li>
                ) : (
                  Boolean(config.contact.phone && config.contact.phone.trim()) && (
                    <li className="flex items-center gap-3">
                      <Phone className="w-4 h-4 text-[#E5C158] shrink-0" />
                      <a
                        href={`tel:${config.contact.phone}`}
                        className="font-mono-tabular hover:text-[#E5C158] transition-colors"
                      >
                        {config.contact.phone}
                      </a>
                    </li>
                  )
                )}
                <li className="flex items-center gap-3">
                  <MessageCircle className="w-4 h-4 text-[#E5C158] shrink-0" />
                  <a
                    href={`https://wa.me/62${config.contact.whatsapp.replace(/\D/g, '').replace(/^0/, '')}`}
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
                    href={`https://${config.contact.website.replace(/^https?:\/\//, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#E5C158] font-medium hover:underline"
                  >
                    {config.contact.website}
                  </a>
                </li>
              </ul>

              {/* Official Social Media Accounts List in Footer */}
              <div className="pt-3 border-t border-white/15 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#E5C158]">
                  Media Sosial Resmi
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-emerald-50/95">
                  {(config.socialLinks?.showFacebook ?? true) && (
                    <a
                      href={
                        (config.socialLinks?.facebookUrl ||
                          'https://www.facebook.com/ponpestrubusiman'
                        ).startsWith('http')
                          ? config.socialLinks?.facebookUrl ||
                            'https://www.facebook.com/ponpestrubusiman'
                          : `https://${config.socialLinks?.facebookUrl}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 hover:text-[#E5C158] transition-colors"
                    >
                      <span className="w-6 h-6 rounded-full bg-[#1877F2] text-white flex items-center justify-center shrink-0">
                        <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                        </svg>
                      </span>
                      <span className="truncate">
                        Facebook:{' '}
                        <strong>
                          {config.socialLinks?.facebookLabel || 'Pesantren Trubus Iman Paser'}
                        </strong>
                      </span>
                    </a>
                  )}

                  {(config.socialLinks?.showInstagram ?? true) && (
                    <a
                      href={
                        (config.socialLinks?.instagramUrl ||
                          'https://www.instagram.com/trubus.iman'
                        ).startsWith('http')
                          ? config.socialLinks?.instagramUrl ||
                            'https://www.instagram.com/trubus.iman'
                          : `https://${config.socialLinks?.instagramUrl}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 hover:text-[#E5C158] transition-colors"
                    >
                      <span className="w-6 h-6 rounded-full bg-[#E1306C] text-white flex items-center justify-center shrink-0">
                        <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                          <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                        </svg>
                      </span>
                      <span className="truncate">
                        Instagram:{' '}
                        <strong>{config.socialLinks?.instagramLabel || '@trubus.iman'}</strong>
                      </span>
                    </a>
                  )}

                  {(config.socialLinks?.showYoutube ?? true) && (
                    <a
                      href={
                        (config.socialLinks?.youtubeUrl ||
                          'https://youtube.com/@ponpestrubusiman2'
                        ).startsWith('http')
                          ? config.socialLinks?.youtubeUrl ||
                            'https://youtube.com/@ponpestrubusiman2'
                          : `https://${config.socialLinks?.youtubeUrl}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 hover:text-[#E5C158] transition-colors"
                    >
                      <span className="w-6 h-6 rounded-full bg-[#FF0000] text-white flex items-center justify-center shrink-0">
                        <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                        </svg>
                      </span>
                      <span className="truncate">
                        YouTube:{' '}
                        <strong>
                          {config.socialLinks?.youtubeLabel || 'Ponpes Trubus Iman - Official'}
                        </strong>
                      </span>
                    </a>
                  )}

                  {(config.socialLinks?.showTiktok ?? true) && (
                    <a
                      href={
                        (config.socialLinks?.tiktokUrl ||
                          'https://www.tiktok.com/@ponpestrubusiman'
                        ).startsWith('http')
                          ? config.socialLinks?.tiktokUrl ||
                            'https://www.tiktok.com/@ponpestrubusiman'
                          : `https://${config.socialLinks?.tiktokUrl}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 hover:text-[#E5C158] transition-colors"
                    >
                      <span className="w-6 h-6 rounded-full bg-black border border-white/25 text-white flex items-center justify-center shrink-0">
                        <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
                        </svg>
                      </span>
                      <span className="truncate">
                        TikTok:{' '}
                        <strong>{config.socialLinks?.tiktokLabel || '@ponpestrubusiman'}</strong>
                      </span>
                    </a>
                  )}
                </div>
              </div>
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
            <span>Sistem Informasi Pendaftaran Santri Baru (PSB)</span>
          </div>
        </div>
      </footer>

      {/* 5. FLOATING SOCIAL BUTTONS (RIGHT SIDE) */}
      <div className="fixed right-3.5 top-1/2 -translate-y-1/2 z-40 flex flex-col items-center gap-2.5">
        {/* WhatsApp */}
        {(config.socialLinks?.showWhatsapp ?? true) && (
          <a
            href={
              config.socialLinks?.whatsappUrl ||
              `https://wa.me/62${config.contact.whatsapp.replace(/^0/, '')}`
            }
            target="_blank"
            rel="noopener noreferrer"
            title="Hubungi WhatsApp Admin PSB"
            className="w-10 h-10 rounded-full bg-[#25D366] text-white shadow-lg hover:scale-105 transition-transform flex items-center justify-center"
          >
            <MessageCircle className="w-5 h-5" />
          </a>
        )}

        {/* Facebook */}
        {(config.socialLinks?.showFacebook ?? true) && (
          <a
            href={
              (config.socialLinks?.facebookUrl ||
                'https://www.facebook.com/ponpestrubusiman'
              ).startsWith('http')
                ? config.socialLinks?.facebookUrl || 'https://www.facebook.com/ponpestrubusiman'
                : `https://${config.socialLinks?.facebookUrl}`
            }
            target="_blank"
            rel="noopener noreferrer"
            title={`Facebook: ${config.socialLinks?.facebookLabel || 'Pesantren Trubus Iman Paser'}`}
            className="w-10 h-10 rounded-full bg-[#1877F2] text-white shadow-lg hover:scale-105 transition-transform flex items-center justify-center"
          >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
              <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
            </svg>
          </a>
        )}

        {/* Instagram */}
        {(config.socialLinks?.showInstagram ?? true) && (
          <a
            href={
              (config.socialLinks?.instagramUrl ||
                'https://www.instagram.com/trubus.iman'
              ).startsWith('http')
                ? config.socialLinks?.instagramUrl || 'https://www.instagram.com/trubus.iman'
                : `https://${config.socialLinks?.instagramUrl}`
            }
            target="_blank"
            rel="noopener noreferrer"
            title={`Instagram: ${config.socialLinks?.instagramLabel || '@trubus.iman'}`}
            className="w-10 h-10 rounded-full bg-[#E1306C] text-white shadow-lg hover:scale-105 transition-transform flex items-center justify-center"
          >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
              <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
            </svg>
          </a>
        )}

        {/* YouTube */}
        {(config.socialLinks?.showYoutube ?? true) && (
          <a
            href={
              (config.socialLinks?.youtubeUrl ||
                'https://youtube.com/@ponpestrubusiman2'
              ).startsWith('http')
                ? config.socialLinks?.youtubeUrl || 'https://youtube.com/@ponpestrubusiman2'
                : `https://${config.socialLinks?.youtubeUrl}`
            }
            target="_blank"
            rel="noopener noreferrer"
            title={`YouTube: ${config.socialLinks?.youtubeLabel || 'Ponpes Trubus Iman - Official'}`}
            className="w-10 h-10 rounded-full bg-[#FF0000] text-white shadow-lg hover:scale-105 transition-transform flex items-center justify-center"
          >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
              <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
            </svg>
          </a>
        )}

        {/* TikTok */}
        {(config.socialLinks?.showTiktok ?? true) && (
          <a
            href={
              (config.socialLinks?.tiktokUrl ||
                'https://www.tiktok.com/@ponpestrubusiman'
              ).startsWith('http')
                ? config.socialLinks?.tiktokUrl || 'https://www.tiktok.com/@ponpestrubusiman'
                : `https://${config.socialLinks?.tiktokUrl}`
            }
            target="_blank"
            rel="noopener noreferrer"
            title={`TikTok: ${config.socialLinks?.tiktokLabel || '@ponpestrubusiman'}`}
            className="w-10 h-10 rounded-full bg-black text-white shadow-lg hover:scale-105 transition-transform flex items-center justify-center border border-white/20"
          >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
              <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
            </svg>
          </a>
        )}
      </div>

      {/* LIGHTBOX PREVIEW FOR GALERI */}
      {selectedGalleryItem && (
        <div
          onClick={() => setSelectedGalleryItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-3xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl border-2 border-[#C59B27]"
          >
            <button
              type="button"
              onClick={() => setSelectedGalleryItem(null)}
              className="absolute top-3 right-3 z-10 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="bg-stone-950 max-h-[75vh] flex items-center justify-center overflow-hidden">
              <img
                src={selectedGalleryItem.imageUrl}
                alt={selectedGalleryItem.description || 'Galeri Pondok Pesantren Trubus Iman'}
                referrerPolicy="no-referrer"
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
            {selectedGalleryItem.description && selectedGalleryItem.description.trim() && (
              <div className="p-4 sm:p-5 bg-white border-t border-stone-200">
                <p className="text-sm font-medium text-stone-800 leading-relaxed">
                  {selectedGalleryItem.description}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODALS */}
      <RegistrationModal
        mode={modalMode}
        onClose={() => setModalMode(null)}
        onSwitchMode={(nextMode) => setModalMode(nextMode)}
        driveFolderName={config.driveConfig.folderName}
        formConfig={config.formConfig}
        config={config}
        scheduleState={scheduleState}
        onConfigRefreshed={(freshCfg, freshMeta) => {
          setConfig(freshCfg);
          if (freshMeta) setPersistenceMeta(freshMeta);
        }}
        onApplicantSaved={(app) => {
          setLastRegisteredNumber(app.registrationNumber);
          showToast(`Data pendaftaran ${app.registrationNumber} berhasil disimpan otomatis ke Supabase.`);
        }}
      />

      <AdminModal
        isOpen={isAdminModalOpen}
        onClose={() => {
          setIsAdminModalOpen(false);
        }}
        config={config}
        persistenceMeta={persistenceMeta}
        onPersistenceMetaUpdated={(meta) => setPersistenceMeta(meta)}
        onConfigUpdated={(newCfg) => {
          setConfig(newCfg);
          showToast('Konfigurasi PSB & Panduan Audio-Visual otomatis diperbarui.');
        }}
      />

      <AudioVisualGuideModal
        isOpen={isGuideModalOpen}
        onClose={() => setIsGuideModalOpen(false)}
        config={config}
        scheduleState={scheduleState}
        persistenceMeta={persistenceMeta}
        guideBundle={guideBundle}
        onGuideSeen={handleGuideSeen}
        onOpenFeatureModal={(nextMode) => setModalMode(nextMode)}
        onOpenAdminModal={() => setIsAdminModalOpen(true)}
      />
    </div>
  );
}
