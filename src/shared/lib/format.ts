/** Formatting helpers shared by every screen. */

/** A recorded ride's duration as "hh:mm:ss" (e.g. 3725 → "01:02:05"). */
export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  return [hours, minutes, seconds % 60]
    .map((part) => part.toString().padStart(2, '0'))
    .join(':');
}

/** An estimated time in minutes as "1 h 5 min" or "45 min". */
export function formatMinutes(minutes: number): string {
  const roundedMinutes = Math.max(0, Math.round(minutes));
  const hours = Math.floor(roundedMinutes / 60);
  const remainingMinutes = roundedMinutes % 60;
  return hours > 0 ? `${hours} h ${remainingMinutes} min` : `${remainingMinutes} min`;
}

/** Whole kilometres with Spanish thousands dots, also for four digits (6150 → "6.150"). */
export function formatKilometres(km: number): string {
  const rounded = Math.max(0, Math.round(km));
  return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

/**
 * A ride's date, with the year only when it is not this year:
 * short "sáb 29 nov" (lists) or long "Sábado 29 de noviembre" (detail).
 */
export function formatRideDate(isoDate: string, style: 'short' | 'long', now: Date = new Date()): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const weekday = WEEKDAYS[date.getDay()];
  const month = MONTHS[date.getMonth()];
  const otherYear = date.getFullYear() !== now.getFullYear();
  if (style === 'short') {
    return `${weekday.slice(0, 3)} ${date.getDate()} ${month.slice(0, 3)}${otherYear ? ` ${date.getFullYear()}` : ''}`;
  }
  const long = `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${date.getDate()} de ${month}`;
  return otherYear ? `${long} de ${date.getFullYear()}` : long;
}

/** A ride's distance without the unit: one decimal below 10 km ("4,2"), whole km above ("1.284"). */
export function formatRideDistance(km: number): string {
  const safeKm = Math.max(0, km);
  return safeKm < 9.95 ? safeKm.toFixed(1).replace('.', ',') : formatKilometres(safeKm);
}

/** A number with Spanish decimals: `digits` decimals and a comma (13.2 → "13,2"). */
export function formatDecimal(value: number, digits: number): string {
  return value.toFixed(digits).replace('.', ',');
}

/** Euros with two decimals and the sign after, as in Spain ("21,40 €"). */
export function formatEuros(value: number): string {
  return `${formatDecimal(value, 2)} €`;
}

/** A decimal typed by the rider, with comma or dot ("13,2" or "13.2"); null if it is not one. */
export function parseDecimal(text: string): number | null {
  const normalized = text.trim().replace(',', '.');
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/** A day with its month and year, for expiry dates: "14 mar 2027". */
export function formatDayMonthYear(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3)} ${date.getFullYear()}`;
}

/** A day with its month, for lists: "12 dic" (with the year when it is not this year). */
export function formatDayMonth(isoDate: string, now: Date = new Date()): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const base = `${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3)}`;
  return date.getFullYear() === now.getFullYear() ? base : `${base} ${date.getFullYear()}`;
}
