import { PSBConfig } from '../types';

export type RegistrationPhase = 'upcoming' | 'open' | 'ended';

export interface RegistrationCountdownState {
  phase: RegistrationPhase;
  canPublicInput: boolean;
  badgeLabel: string;
  countdownLabel: string;
  countdownText: string;
  openDateFormattedWita: string;
  closeDateFormattedWita: string;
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

  if (!config.isRegistrationOpen) {
    return {
      phase: 'ended',
      canPublicInput: false,
      badgeLabel: 'Berakhir',
      countdownLabel: 'Status Pendaftaran',
      countdownText: 'Pendaftaran Berakhir',
      openDateFormattedWita,
      closeDateFormattedWita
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
      closeDateFormattedWita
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
      closeDateFormattedWita
    };
  }

  return {
    phase: 'ended',
    canPublicInput: false,
    badgeLabel: 'Berakhir',
    countdownLabel: 'Status Pendaftaran',
    countdownText: 'Pendaftaran Berakhir',
    openDateFormattedWita,
    closeDateFormattedWita
  };
}
