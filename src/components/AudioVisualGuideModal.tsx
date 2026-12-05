import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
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
  MessageCircle,
  Filter,
  FileSpreadsheet,
  Send,
  Database,
  RefreshCw
} from 'lucide-react';
import { PersistenceMetaSummary, PSBConfig } from '../types';
import { RegistrationCountdownState } from '../utils/registrationSchedule';
import { ModalMode } from './RegistrationModal';
import {
  PONDOK_ADM_BSI_NUMBER,
  PONDOK_ADM_BSI_HOLDER
} from '../services/documentGeneratorService';
import {
  DynamicGuideBundle,
  GuideChapter,
  buildDynamicGuideChapters,
  hasGuideUpdate,
  markGuideSeen
} from '../utils/guideEngine';

export type { GuideChapter };

interface AudioVisualGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: PSBConfig;
  scheduleState: RegistrationCountdownState;
  persistenceMeta?: PersistenceMetaSummary;
  guideBundle?: DynamicGuideBundle;
  onGuideSeen?: (signature: string) => void;
  onOpenFeatureModal: (mode: ModalMode) => void;
  onOpenAdminModal: () => void;
}

export const AudioVisualGuideModal: React.FC<AudioVisualGuideModalProps> = ({
  isOpen,
  onClose,
  config,
  scheduleState,
  persistenceMeta,
  guideBundle: externalBundle,
  onGuideSeen,
  onOpenFeatureModal,
  onOpenAdminModal
}) => {
  const internalBundle = useMemo(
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

  const guideBundle = externalBundle || internalBundle;
  const chapters = guideBundle.chapters;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [playMode, setPlayMode] = useState<'sequential' | 'single'>('sequential');
  const [isMuted, setIsMuted] = useState(false);
  const [speechRate, setSpeechRate] = useState<1 | 1.15>(1);
  const [progressPercent, setProgressPercent] = useState(0);
  const [animTick, setAnimTick] = useState(0);
  const [justUpdatedNotice, setJustUpdatedNotice] = useState(false);

  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const safeIndex = Math.min(currentIndex, Math.max(0, chapters.length - 1));
  const currentChapter = chapters[safeIndex] || chapters[0];

  // Detect auto-updates and mark signature seen when modal is opened
  useEffect(() => {
    if (!isOpen) return;
    if (hasGuideUpdate(guideBundle.guideSignature)) {
      setJustUpdatedNotice(true);
    }
    markGuideSeen(guideBundle.guideSignature);
    onGuideSeen?.(guideBundle.guideSignature);
  }, [isOpen, guideBundle.guideSignature, onGuideSeen]);

  const playTransitionChime = useCallback(
    (freq1 = 523.25, freq2 = 659.25) => {
      if (isMuted) return;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

  useEffect(() => {
    if (!isOpen || !currentChapter) {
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

    const totalMs = (currentChapter.durationSec / speechRate) * 1000;
    const startTime = Date.now();
    let speechFinished = false;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window && !isMuted) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(currentChapter.narrationText);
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
    safeIndex,
    currentChapter?.narrationText,
    currentChapter?.durationSec,
    isPlaying,
    isMuted,
    speechRate,
    advanceToNext,
    playTransitionChime,
    stopSpeech
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const animInterval = window.setInterval(() => {
      setAnimTick((prev) => (prev + 1) % 4);
    }, 1200);
    return () => window.clearInterval(animInterval);
  }, [isOpen]);

  if (!isOpen || !currentChapter) return null;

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

  const activeLevels =
    config.formConfig?.availableLevels && config.formConfig.availableLevels.length > 0
      ? config.formConfig.availableLevels
      : ['SD / MI', 'SMP / MTs', 'SMA / MA'];
  const galleryCount = (config.gallery || []).filter((g) => Boolean(g.imageUrl)).length;
  const requiredDocsCount = config.formConfig?.requiredDocuments?.length || 5;
  const timelineStages = config.timeline || [];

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
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-widest px-2 py-0.5 rounded-full bg-[#E5C158] text-[#06301E]">
                  Audio - Visual Animatif
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-300/40 text-emerald-100">
                  <RefreshCw className="w-3 h-3 text-[#E5C158]" />
                  Sinkron Otomatis · v{guideBundle.guideSignature}
                </span>
                {justUpdatedNotice && (
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-400 text-[#06301E] animate-pulse">
                    Panduan Diperbarui Otomatis
                  </span>
                )}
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

        {/* Auto-Update Synchronization Strip */}
        <div className="px-5 py-2 bg-[#FDF8E7] border-b border-[#E5C158]/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#06301E] shrink-0">
          <div className="flex items-center gap-1.5 font-bold">
            <RefreshCw className="w-3.5 h-3.5 text-[#0B4F32]" />
            <span>
              Panduan otomatis menyesuaikan pembaruan fitur & pengaturan terbaru ({guideBundle.activeCapabilityCount} modul aktif)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {guideBundle.updatedFeaturesSummary.slice(0, 3).map((item, idx) => (
              <span
                key={idx}
                className="px-2 py-0.5 rounded-md bg-white border border-[#C59B27]/50 text-[10px] font-semibold text-[#0B4F32]"
              >
                {item}
              </span>
            ))}
          </div>
        </div>

        {/* Main Split Layout: Left Chapter List & Right Animated Audio-Visual Stage */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
          {/* LEFT SIDEBAR: PILIHAN PENJELASAN FITUR */}
          <div className="lg:col-span-4 bg-[#F6F5F0] p-4 space-y-3 overflow-y-auto max-h-[38vh] lg:max-h-[70vh]">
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
                const isActive = idx === safeIndex;
                const isCompleted = idx < safeIndex;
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
                            animTick % 2 === 1 ? 'h-3' : 'h-1.5'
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
              <div className="relative rounded-2xl bg-gradient-to-br from-[#06301E] via-[#0B4F32] to-[#083B25] text-white p-5 sm:p-6 border-2 border-[#C59B27] shadow-lg overflow-hidden min-h-[235px] flex flex-col justify-center">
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
                            Publik hanya-baca · Mulai: {scheduleState.openDateFormattedWita}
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
                            Input formulir dibuka · Batas: {scheduleState.closeDateFormattedWita}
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
                            Tampil otomatis saat jadwal selesai · Input publik ditutup kembali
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
                          🖼️ {galleryCount} Galeri di atas Pengumuman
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
                          Auto-Save Permanen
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
                          <div className="text-[10px] text-stone-500">Jenjang Tersedia</div>
                          <div className="font-bold text-[#0B4F32] truncate">
                            {activeLevels.join(' · ')}
                          </div>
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
                          (contoh: <strong>PSB-TI-2027-0001</strong>) dan Rekening BSI-VA.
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
                        Terdapat <strong>{requiredDocsCount} jenis berkas aktif</strong> dengan
                        tombol <strong>Pilih File</strong> dan <strong>Kamera</strong>. Foto dari
                        kamera otomatis disesuaikan ukurannya agar cepat diunggah.
                      </p>
                      <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                        <div className="p-2 rounded-lg bg-white/10 border border-white/15">
                          📸 <strong>Pas Foto Santri:</strong> Latar Merah / Biru otomatis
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
                        <span className="text-xs font-extrabold text-[#0B4F32]">Rp 300.000</span>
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

                {/* Step 6 Visual: Cek Status PSB & Dynamic Timeline Stages */}
                {currentChapter.stepNumber === 6 && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#E5C158] flex items-center gap-1.5">
                        <Search className="w-4 h-4" />
                        Sinkronisasi {timelineStages.length} Tahapan Seleksi Calon Santri
                      </span>
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/15 text-white">
                        BSI-VA & Surat Kelulusan PDF
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                      {timelineStages.map((st, idx) => {
                        const highlighted = idx <= animTick + 2;
                        return (
                          <div
                            key={st.id}
                            className={`p-2.5 rounded-xl border text-center transition-all ${
                              highlighted
                                ? 'bg-[#E5C158] text-[#06301E] border-white font-extrabold shadow-sm'
                                : 'bg-white/10 text-white/75 border-white/15 font-semibold'
                            }`}
                          >
                            <div className="text-[11px] leading-tight line-clamp-2">{st.title}</div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-emerald-100">
                      <span>
                        ✓ Ceklis pada tahap <strong>Ujian</strong> aktif otomatis saat bukti
                        transfer adm. PSB 300 diverifikasi Admin.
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
                        sebelum menyimpan ulang ke server & Supabase.
                      </div>
                    </div>
                    <div className="sm:col-span-6 space-y-2 text-xs">
                      <div className="p-3 rounded-xl bg-white/10 border border-white/20 space-y-1">
                        <div className="font-extrabold text-[#E5C158]">
                          Tersinkronisasi dengan Jadwal Hitung Mundur
                        </div>
                        <p className="text-[11px] text-emerald-50 leading-relaxed">
                          Fitur Edit Formulir dapat digunakan oleh pendaftar selama masa pendaftaran
                          dibuka, dan otomatis terkunci saat waktu pendaftaran berakhir.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 8 Visual: Panel Admin PSB + Search, Filter, Pagination & Bulk Export Excel/PDF */}
                {currentChapter.stepNumber === 8 && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    <div className="sm:col-span-7 space-y-2">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E5C158] text-[#06301E] text-xs font-extrabold">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Klik Logo Pesantren di Header → Otorisasi Panel Admin</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                        <div
                          className={`p-2 rounded-lg border transition-all ${
                            animTick === 0
                              ? 'bg-emerald-500/30 border-[#E5C158]'
                              : 'bg-white/10 border-white/15'
                          }`}
                        >
                          <Search className="w-3 h-3 inline mr-1 text-[#E5C158]" />
                          Pencarian Cepat & Filter Multi-Kriteria
                        </div>
                        <div
                          className={`p-2 rounded-lg border transition-all ${
                            animTick === 1
                              ? 'bg-emerald-500/30 border-[#E5C158]'
                              : 'bg-white/10 border-white/15'
                          }`}
                        >
                          <Filter className="w-3 h-3 inline mr-1 text-[#E5C158]" />
                          Paginasi Tabel (10 / 25 / 50 baris)
                        </div>
                        <div className="p-2 rounded-lg bg-white/10 border border-white/15">
                          ⏱️ Hitung Mundur WITA, Galeri, Tautan & Maps
                        </div>
                        <div className="p-2 rounded-lg bg-white/10 border border-white/15">
                          🏦 Input BSI-VA & Ceklis Adm. PSB 300
                        </div>
                      </div>
                    </div>

                    <div className="sm:col-span-5 bg-white text-stone-800 rounded-xl p-3.5 border-2 border-[#E5C158] space-y-2.5">
                      <div className="text-[11px] font-extrabold text-[#0B4F32]">
                        Ekspor Massal & Aksi Baris Santri:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <span
                          className={`px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-[11px] font-extrabold flex items-center gap-1 transition-all ${
                            animTick === 2 ? 'ring-2 ring-[#C59B27] scale-105' : ''
                          }`}
                        >
                          <FileSpreadsheet className="w-3 h-3" /> Excel (.xls)
                        </span>
                        <span
                          className={`px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-extrabold flex items-center gap-1 transition-all ${
                            animTick === 3 ? 'ring-2 ring-[#C59B27] scale-105' : ''
                          }`}
                        >
                          <FileDown className="w-3 h-3" /> PDF Massal
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-[#0B4F32] text-white text-[11px] font-extrabold flex items-center gap-1">
                          <ImageIcon className="w-3 h-3 text-[#E5C158]" /> 2 JPEG
                        </span>
                      </div>
                      <p className="text-[10px] text-stone-600 leading-snug">
                        Ekspor seluruh hasil filter atau pendaftar terpilih ke Microsoft Excel dan
                        dokumen rekap PDF multi-halaman secara instan.
                      </p>
                    </div>
                  </div>
                )}

                {/* Step 9 Visual: Antrean WhatsApp API Resmi, Status "Sudah Dikirim" & Ketahanan Data */}
                {currentChapter.stepNumber === 9 && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    <div className="sm:col-span-6 bg-white text-stone-800 rounded-xl p-3.5 border-2 border-[#E5C158] space-y-2">
                      <div className="flex items-center justify-between border-b border-stone-200 pb-1.5">
                        <span className="text-xs font-extrabold text-[#0B4F32] flex items-center gap-1.5">
                          <Send className="w-3.5 h-3.5 text-[#25D366]" />
                          Antrean WhatsApp API Resmi
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-[#0B4F32]">
                          Meta / Gateway
                        </span>
                      </div>
                      <div className="space-y-1.5 text-[11px]">
                        <div className="flex items-center justify-between p-1.5 rounded bg-stone-50 border border-stone-200">
                          <span className="font-semibold">Aisyah Humaira Zahra</span>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[10px]">
                            ✓ Sudah Dikirim
                          </span>
                        </div>
                        <div className="flex items-center justify-between p-1.5 rounded bg-stone-50 border border-stone-200">
                          <span className="font-semibold">Muhammad Azzam Al-Fatih</span>
                          <span
                            className={`px-2 py-0.5 rounded-full font-extrabold text-[10px] transition-all ${
                              animTick >= 2
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {animTick >= 2 ? '✓ Sudah Dikirim' : '⏳ Dalam Antrean'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="sm:col-span-6 space-y-2 text-xs">
                      <div className="p-3 rounded-xl bg-white/10 border border-white/25 space-y-1.5">
                        <div className="font-extrabold text-[#E5C158] flex items-center gap-1.5">
                          <Database className="w-4 h-4" />
                          <span>Ketahanan Data Tetap Saat Update</span>
                        </div>
                        <p className="text-[11px] text-emerald-50 leading-relaxed">
                          Seluruh data pendaftar, antrean WhatsApp, dan pengaturan disimpan dengan
                          penulisan atomik server, cadangan bergulir otomatis (
                          <strong>{persistenceMeta?.backupCount ?? 1}+ snapshot</strong>), serta
                          fitur Unduh &amp; Pulihkan Database <code>.json</code> di Panel Admin.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Narration Subtitle Box & Key Points */}
              <div className="p-4 rounded-xl bg-[#FDF8E7] border border-[#E5C158] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0B4F32]">
                    Teks Narasi Audio-Visual (Tersinkronisasi Otomatis)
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
                  onClick={() => handleSelectChapter(Math.max(0, safeIndex - 1))}
                  disabled={safeIndex === 0}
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
                    handleSelectChapter(Math.min(chapters.length - 1, safeIndex + 1))
                  }
                  disabled={safeIndex === chapters.length - 1}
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
