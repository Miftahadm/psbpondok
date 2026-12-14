import { PSBConfig, TimelineStage } from '../types';

export type RegistrationPhase = 'upcoming' | 'open' | 'ended';

export interface RegistrationCountdownState {
  phase: RegistrationPhase;
  canPublicInput: boolean;
  badgeLabel: string;
  countdownLabel: string;
  countdownText: string;
  openDateFormattedWita: string;
  closeDateFormattedWita: string;
  openDateOnlyWita: string;
  closeDateOnlyWita: string;
  dateRangeReadableWita: string;
  shortDateRangeWita: string;
}

export interface ScheduleAccessTermsSummary {
  periodText: string;
  modeBadge: string;
  modeTitle: string;
  modeDescription: string;
  isPublicLocked: boolean;
}

/**
 * Converts an ISO timestamp into a `YYYY-MM-DDTHH:mm` string in WITA (Asia/Makassar, UTC+8)
 * for use inside `<input type="datetime-local" />`.
 */
export function toWitaDateTimeLocal(isoStr?: string): string {
  if (!isoStr) return '';
  const date = new Date(isoStr);
  if (isNaN(date.getTime())) return '';

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
}

/**
 * Converts a `<input type="datetime-local" />` value (`YYYY-MM-DDTHH:mm`)
 * into an explicit WITA ISO timestamp (`YYYY-MM-DDTHH:mm:00+08:00`).
 */
export function fromWitaDateTimeLocal(localVal: string): string {
  const cleaned = String(localVal || '').trim();
  if (!cleaned) return '';
  if (cleaned.length === 16) {
    return `${cleaned}:00+08:00`;
  }
  if (cleaned.length === 19 && !cleaned.includes('+') && !cleaned.endsWith('Z')) {
    return `${cleaned}+08:00`;
  }
  return cleaned;
}

/**
 * Formats an ISO timestamp into a human-readable Indonesian WITA date & time string.
 */
export function formatWitaDateTimeReadable(isoStr?: string): string {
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

export function formatWitaDateOnly(isoStr?: string): string {
  if (!isoStr) return '-';
  const date = new Date(isoStr);
  if (isNaN(date.getTime())) return '-';

  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  }).format(date);
}

export function formatWitaShortDateOnly(isoStr?: string): string {
  if (!isoStr) return '-';
  const date = new Date(isoStr);
  if (isNaN(date.getTime())) return '-';

  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(date);
}

function getWitaYear(isoStr?: string): string {
  if (!isoStr) return '';
  const date = new Date(isoStr);
  if (isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Makassar',
    year: 'numeric'
  }).format(date);
}

export function formatWitaDateRange(openIso?: string, closeIso?: string): string {
  const openFull = formatWitaDateOnly(openIso);
  const closeFull = formatWitaDateOnly(closeIso);
  if (openFull === '-' && closeFull === '-') return '-';
  if (openFull === '-') return closeFull;
  if (closeFull === '-') return openFull;
  if (openFull === closeFull) return openFull;
  return `${openFull} – ${closeFull}`;
}

export function formatWitaShortDateRange(openIso?: string, closeIso?: string): string {
  const openDate = openIso ? new Date(openIso) : null;
  const closeDate = closeIso ? new Date(closeIso) : null;
  if (!openDate || isNaN(openDate.getTime())) return formatWitaShortDateOnly(closeIso);
  if (!closeDate || isNaN(closeDate.getTime())) return formatWitaShortDateOnly(openIso);

  const openYear = getWitaYear(openIso);
  const closeYear = getWitaYear(closeIso);
  const closeShort = formatWitaShortDateOnly(closeIso);
  if (openYear && closeYear && openYear === closeYear) {
    const openDayMonth = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Makassar',
      day: '2-digit',
      month: 'short'
    }).format(openDate);
    const fullShortOpen = formatWitaShortDateOnly(openIso);
    if (fullShortOpen === closeShort) return closeShort;
    return `${openDayMonth} – ${closeShort}`;
  }
  return `${formatWitaShortDateOnly(openIso)} – ${closeShort}`;
}

export function formatDurationCountdown(diffMs: number): string {
  const safeMs = Math.max(0, diffMs);
  const days = Math.floor(safeMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((safeMs / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((safeMs / (1000 * 60)) % 60);
  const seconds = Math.floor((safeMs / 1000) % 60);

  const pad = (n: number) => String(n).padStart(2, '0');
  return `${days} hari ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Computes the 3-phase registration schedule & countdown state:
 * 1. `upcoming`: now < registrationOpenDate -> shows countdown to Mulai Pendaftaran; public CANNOT input data (Admin only).
 * 2. `open`: registrationOpenDate <= now < registrationCloseDate -> replaces start countdown with Berakhir Pendaftaran countdown; public CAN input data.
 * 3. `ended`: now >= registrationCloseDate or manually closed -> displays "Pendaftaran Berakhir"; public CANNOT input data (Admin only).
 */
export function getRegistrationCountdownState(
  config: Pick<PSBConfig, 'registrationOpenDate' | 'registrationCloseDate' | 'isRegistrationOpen'>,
  nowDate: Date = new Date()
): RegistrationCountdownState {
  const nowMs = nowDate.getTime();
  const openMs = config.registrationOpenDate
    ? new Date(config.registrationOpenDate).getTime()
    : NaN;
  const closeMs = config.registrationCloseDate
    ? new Date(config.registrationCloseDate).getTime()
    : NaN;

  const openDateFormattedWita = formatWitaDateTimeReadable(config.registrationOpenDate);
  const closeDateFormattedWita = formatWitaDateTimeReadable(config.registrationCloseDate);
  const openDateOnlyWita = formatWitaDateOnly(config.registrationOpenDate);
  const closeDateOnlyWita = formatWitaDateOnly(config.registrationCloseDate);
  const dateRangeReadableWita = formatWitaDateRange(
    config.registrationOpenDate,
    config.registrationCloseDate
  );
  const shortDateRangeWita = formatWitaShortDateRange(
    config.registrationOpenDate,
    config.registrationCloseDate
  );

  if (!config.isRegistrationOpen) {
    return {
      phase: 'ended',
      canPublicInput: false,
      badgeLabel: 'Berakhir',
      countdownLabel: 'Status Pendaftaran',
      countdownText: 'Pendaftaran Berakhir',
      openDateFormattedWita,
      closeDateFormattedWita,
      openDateOnlyWita,
      closeDateOnlyWita,
      dateRangeReadableWita,
      shortDateRangeWita
    };
  }

  if (!isNaN(openMs) && nowMs < openMs) {
    const diff = openMs - nowMs;
    return {
      phase: 'upcoming',
      canPublicInput: false,
      badgeLabel: 'Belum Dibuka',
      countdownLabel: 'Hitung Mundur Mulai Pendaftaran',
      countdownText: `Pendaftaran dimulai dalam ${formatDurationCountdown(diff)}`,
      openDateFormattedWita,
      closeDateFormattedWita,
      openDateOnlyWita,
      closeDateOnlyWita,
      dateRangeReadableWita,
      shortDateRangeWita
    };
  }

  if (isNaN(closeMs) || nowMs < closeMs) {
    const diff = isNaN(closeMs) ? 0 : closeMs - nowMs;
    return {
      phase: 'open',
      canPublicInput: true,
      badgeLabel: 'Dibuka',
      countdownLabel: 'Hitung Mundur Berakhir Pendaftaran',
      countdownText: isNaN(closeMs)
        ? 'Pendaftaran Sedang Berlangsung'
        : `Pendaftaran berakhir dalam ${formatDurationCountdown(diff)}`,
      openDateFormattedWita,
      closeDateFormattedWita,
      openDateOnlyWita,
      closeDateOnlyWita,
      dateRangeReadableWita,
      shortDateRangeWita
    };
  }

  return {
    phase: 'ended',
    canPublicInput: false,
    badgeLabel: 'Berakhir',
    countdownLabel: 'Status Pendaftaran',
    countdownText: 'Pendaftaran Berakhir',
    openDateFormattedWita,
    closeDateFormattedWita,
    openDateOnlyWita,
    closeDateOnlyWita,
    dateRangeReadableWita,
    shortDateRangeWita
  };
}

/**
 * Unified technical restriction message returned whenever a public (non-Admin)
 * request or action is blocked by the current countdown schedule.
 */
export function getPublicInputRestrictionReason(
  config: Pick<PSBConfig, 'registrationOpenDate' | 'registrationCloseDate' | 'isRegistrationOpen'>,
  nowDate: Date = new Date()
): string | null {
  const schedule = getRegistrationCountdownState(config, nowDate);
  if (schedule.canPublicInput) return null;

  if (!config.isRegistrationOpen) {
    return 'Pendaftaran Berakhir. Penginputan dan perubahan data oleh publik saat ini ditutup oleh Panitia (kecuali Admin).';
  }
  if (schedule.phase === 'upcoming') {
    return `Waktu mulai pendaftaran belum tiba (dibuka mulai ${schedule.openDateFormattedWita}). Aplikasi saat ini hanya dapat dilihat oleh publik dan belum dapat menerima input data (kecuali Admin).`;
  }
  return `Pendaftaran Berakhir pada ${schedule.closeDateFormattedWita}. Waktu pendaftaran telah selesai sehingga publik tidak dapat lagi menginput atau mengubah data (kecuali Admin).`;
}

/**
 * Informational terms & current access rules summary synchronized with countdown dates.
 */
export function getScheduleAccessTermsSummary(
  config: Pick<PSBConfig, 'registrationOpenDate' | 'registrationCloseDate' | 'isRegistrationOpen'>,
  scheduleState?: RegistrationCountdownState
): ScheduleAccessTermsSummary {
  const state = scheduleState || getRegistrationCountdownState(config, new Date());
  const periodText = `${state.openDateFormattedWita} s.d. ${state.closeDateFormattedWita}`;

  if (!config.isRegistrationOpen) {
    return {
      periodText,
      modeBadge: 'Ditutup Manual',
      modeTitle: 'Ketentuan Saat Ini: Pendaftaran Ditutup Sementara (Admin Only)',
      modeDescription:
        'Publik hanya dapat melihat informasi dan mengecek status pendaftaran di menu Cek PSB. Penginputan/edit formulir oleh publik dinonaktifkan (kecuali Admin).',
      isPublicLocked: true
    };
  }

  if (state.phase === 'upcoming') {
    return {
      periodText,
      modeBadge: 'Belum Dibuka · Hanya Lihat',
      modeTitle: 'Ketentuan Saat Ini: Hanya Lihat oleh Publik (Kecuali Admin)',
      modeDescription: `Selama masa hitung mundur menuju ${state.openDateFormattedWita}, aplikasi dapat dilihat oleh publik namun belum menerima pengisian formulir, edit data, atau unggah adm. PSB 300 (kecuali Admin).`,
      isPublicLocked: true
    };
  }

  if (state.phase === 'open') {
    return {
      periodText,
      modeBadge: 'Pendaftaran Dibuka',
      modeTitle: 'Ketentuan Saat Ini: Pendaftaran & Edit Formulir Dibuka untuk Publik',
      modeDescription: `Calon santri dan wali santri dapat mengisi Formulir Pendaftaran, Edit Formulir, dan Upload adm. PSB 300 secara online hingga ${state.closeDateFormattedWita}.`,
      isPublicLocked: false
    };
  }

  return {
    periodText,
    modeBadge: 'Pendaftaran Berakhir',
    modeTitle: 'Ketentuan Saat Ini: Periode Pendaftaran Telah Berakhir',
    modeDescription: `Waktu pendaftaran telah berakhir pada ${state.closeDateFormattedWita}. Penginputan dan edit formulir oleh publik ditutup (kecuali Admin), sedangkan Cek Status PSB & Daftar Ulang tetap dapat diakses.`,
    isPublicLocked: true
  };
}

export function isIntakeTimelineStage(stage: Pick<TimelineStage, 'id' | 'title'>): boolean {
  const titleLower = String(stage.title || '').toLowerCase();
  return (
    stage.id === 1 ||
    stage.id === 2 ||
    stage.id === 3 ||
    titleLower.includes('data masuk') ||
    titleLower.includes('verifikasi') ||
    titleLower.includes('adm. psb 300') ||
    titleLower.includes('upload adm')
  );
}

/**
 * Computes real-time active badge state for each timeline stage based on the live countdown phase.
 */
export function getEffectiveTimelineStageStatus(
  stage: TimelineStage,
  scheduleState: RegistrationCountdownState
): { isEffectiveActive: boolean; statusLabel: string } {
  const titleLower = String(stage.title || '').toLowerCase();
  const isStage1 = stage.id === 1 || titleLower.includes('data masuk');
  const isStage2 = stage.id === 2 || titleLower.includes('verifikasi');
  const isStage3 =
    stage.id === 3 || titleLower.includes('adm. psb 300') || titleLower.includes('upload adm');

  if (isStage1 || isStage2 || isStage3) {
    if (scheduleState.phase === 'upcoming') {
      return { isEffectiveActive: false, statusLabel: 'Belum Dibuka' };
    }
    if (scheduleState.phase === 'open') {
      return { isEffectiveActive: true, statusLabel: 'Tahap Berjalan' };
    }
    return { isEffectiveActive: false, statusLabel: 'Periode Selesai' };
  }

  return {
    isEffectiveActive: Boolean(stage.isActive),
    statusLabel: stage.isActive ? 'Tahap Berjalan' : ''
  };
}

/**
 * Automatically updates informational dates and active timeline flags across `announcements`
 * and `timeline` whenever Admin updates `registrationOpenDate`, `registrationCloseDate`, or `isRegistrationOpen`.
 */
export function syncConfigWithScheduleDates(
  prevConfig: PSBConfig,
  nextConfig: PSBConfig,
  nowDate: Date = new Date(),
  options: { forceSyncText?: boolean } = {}
): PSBConfig {
  const force = Boolean(options.forceSyncText);
  const prevOpenRange = formatWitaDateRange(
    prevConfig.registrationOpenDate,
    prevConfig.registrationCloseDate
  );
  const nextOpenRange = formatWitaDateRange(
    nextConfig.registrationOpenDate,
    nextConfig.registrationCloseDate
  );

  const prevShortRange = formatWitaShortDateRange(
    prevConfig.registrationOpenDate,
    prevConfig.registrationCloseDate
  );
  const nextShortRange = formatWitaShortDateRange(
    nextConfig.registrationOpenDate,
    nextConfig.registrationCloseDate
  );

  const prevCloseOnly = formatWitaDateOnly(prevConfig.registrationCloseDate);
  const nextCloseOnly = formatWitaDateOnly(nextConfig.registrationCloseDate);

  const nextSchedule = getRegistrationCountdownState(nextConfig, nowDate);

  const nextAnnouncements = (nextConfig.announcements || []).map((ann) => {
    const isOpening = ann.variant === 'opening' || ann.id === 'open-announcement';
    const isClosing = ann.variant === 'closing' || ann.id === 'close-announcement';

    if (isOpening) {
      let nextDateText = ann.dateText || nextOpenRange;
      const shouldReplaceDateText =
        force ||
        !ann.dateText ||
        ann.dateText === prevOpenRange ||
        ann.dateText === '04 Januari 2027 – 28 Februari 2027' ||
        ann.dateText === '16 November 2026';

      if (shouldReplaceDateText) {
        nextDateText = nextOpenRange;
      } else if (prevOpenRange !== '-' && ann.dateText.includes(prevOpenRange)) {
        nextDateText = ann.dateText.replace(prevOpenRange, nextOpenRange);
      }

      let nextContent = ann.content || '';
      if (prevOpenRange !== '-' && nextContent.includes(prevOpenRange)) {
        nextContent = nextContent.split(prevOpenRange).join(nextOpenRange);
      } else if (nextContent.includes('04 Januari 2027 – 28 Februari 2027')) {
        nextContent = nextContent
          .split('04 Januari 2027 – 28 Februari 2027')
          .join(nextOpenRange);
      } else if (
        force &&
        /dimulai\s+[^.]+\s+secara online/i.test(nextContent)
      ) {
        nextContent = nextContent.replace(
          /dimulai\s+[^.]+\s+secara online/i,
          `dimulai ${nextOpenRange} secara online`
        );
      }

      return {
        ...ann,
        dateText: nextDateText,
        content: nextContent
      };
    }

    if (isClosing) {
      let nextContent = ann.content || '';
      if (prevCloseOnly !== '-' && nextContent.includes(`(${prevCloseOnly})`)) {
        nextContent = nextContent.split(`(${prevCloseOnly})`).join(`(${nextCloseOnly})`);
      } else if (nextContent.includes('(28 Februari 2027)')) {
        nextContent = nextContent.split('(28 Februari 2027)').join(`(${nextCloseOnly})`);
      } else if (force && /\([^)]*\)\s*:?\s*$/.test(nextContent)) {
        nextContent = nextContent.replace(/\([^)]*\)(\s*:?\s*)$/, `(${nextCloseOnly})$1`);
      }

      return {
        ...ann,
        content: nextContent
      };
    }

    return ann;
  });

  const nextTimeline = (nextConfig.timeline || []).map((stage) => {
    const titleLower = String(stage.title || '').toLowerCase();
    const isStage1 = stage.id === 1 || titleLower.includes('data masuk');
    const isStage2 = stage.id === 2 || titleLower.includes('verifikasi');
    const isStage3 =
      stage.id === 3 || titleLower.includes('adm. psb 300') || titleLower.includes('upload adm');

    if (isStage1) {
      const shouldReplaceRange =
        force ||
        !stage.dateRange ||
        stage.dateRange === prevOpenRange ||
        stage.dateRange === '04 Januari – 28 Februari 2027' ||
        stage.dateRange === '04 Januari 2027 – 28 Februari 2027';

      return {
        ...stage,
        dateRange: shouldReplaceRange ? nextOpenRange : stage.dateRange,
        isActive: nextSchedule.phase === 'open'
      };
    }

    if (isStage2) {
      const shouldReplaceRange =
        force ||
        !stage.dateRange ||
        stage.dateRange === prevShortRange ||
        stage.dateRange === '04 Jan – 28 Feb 2027';

      return {
        ...stage,
        dateRange: shouldReplaceRange ? nextShortRange : stage.dateRange,
        isActive: nextSchedule.phase === 'open'
      };
    }

    if (isStage3) {
      return {
        ...stage,
        isActive: nextSchedule.phase === 'open'
      };
    }

    return stage;
  });

  return {
    ...nextConfig,
    announcements: nextAnnouncements,
    timeline: nextTimeline
  };
}
