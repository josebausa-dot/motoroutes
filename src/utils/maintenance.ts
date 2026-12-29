import { formatKilometres } from '../shared/lib/format';
import type { MaintenanceTask, MotorcyclePapers, PaperKind } from '../types/maintenance';

/** A task turns orange when less than this part of its interval is left. */
export const DUE_FRACTION = 0.1;
/** ITV and insurance turn orange this many days before they expire. */
export const PAPERS_DUE_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The default tasks (agreed with the rider): name, km and months. */
const DEFAULT_TASKS: { name: string; intervalKm: number | null; intervalMonths: number | null }[] = [
  { name: 'Aceite y filtro', intervalKm: 6000, intervalMonths: 12 },
  { name: 'Engrase de cadena', intervalKm: 800, intervalMonths: null },
  { name: 'Neumático delantero', intervalKm: 5000, intervalMonths: null },
  { name: 'Neumático trasero', intervalKm: 3000, intervalMonths: null },
  { name: 'Pastillas de freno', intervalKm: 10000, intervalMonths: null },
  { name: 'Líquido de frenos', intervalKm: null, intervalMonths: 24 },
  { name: 'Filtro de aire', intervalKm: 12000, intervalMonths: null },
];

/** The default tasks of a motorcycle, all counted from today and its current odometer. */
export function defaultTasks(
  motorcycleId: string,
  odometerKm: number,
  now: Date,
  makeId: () => string,
): MaintenanceTask[] {
  return DEFAULT_TASKS.map((task) => ({
    ...task,
    id: makeId(),
    motorcycleId,
    lastDoneKm: odometerKm,
    lastDoneDate: now.toISOString(),
  }));
}

/** `months` after `date`, on the same day or the last day of a shorter month (31 jan + 1 → 28 feb). */
export function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(day, lastDay));
  return result;
}

/** Whole calendar days from `from` to `to` (negative if `to` is before). */
export function daysBetween(from: Date, to: Date): number {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((end.getTime() - start.getTime()) / DAY_MS);
}

export interface TaskStatus {
  /** Part of the interval already used, 0 to 1: how full the bar is. */
  usedFraction: number;
  /** Part of the interval still left (below 0 when overdue); the lower of km and time. */
  leftFraction: number;
  /** Less than 10 % left, or overdue: orange and in the notice. */
  due: boolean;
  overdue: boolean;
  /** The figure on the right: "480 km", "45 días". */
  figure: string;
  /** Under the figure: "faltan" or "pasado". */
  caption: 'faltan' | 'pasado';
  /** For the notice: "Aceite y filtro: faltan 480 km". */
  summary: string;
}

function daysText(days: number): string {
  return days === 1 ? '1 día' : `${days} días`;
}

/**
 * Where a task stands with the motorcycle's odometer and today's date. With both
 * km and months, the one that runs out first counts.
 */
export function taskStatus(task: MaintenanceTask, odometerKm: number, now: Date): TaskStatus {
  const options: { left: number; figure: string; leftValue: number }[] = [];
  if (task.intervalKm !== null && task.intervalKm > 0) {
    const leftKm = task.intervalKm - (odometerKm - task.lastDoneKm);
    options.push({ left: leftKm / task.intervalKm, leftValue: leftKm, figure: `${formatKilometres(Math.abs(leftKm))} km` });
  }
  if (task.intervalMonths !== null && task.intervalMonths > 0) {
    const last = new Date(task.lastDoneDate);
    const dueDate = addMonths(last, task.intervalMonths);
    const leftDays = daysBetween(now, dueDate);
    const totalDays = Math.max(1, daysBetween(last, dueDate));
    options.push({ left: leftDays / totalDays, leftValue: leftDays, figure: daysText(Math.abs(leftDays)) });
  }
  const limiting = options.reduce<(typeof options)[number] | null>(
    (worst, option) => (worst === null || option.left < worst.left ? option : worst),
    null,
  );
  if (!limiting) {
    return { usedFraction: 0, leftFraction: 1, due: false, overdue: false, figure: '--', caption: 'faltan', summary: task.name };
  }
  const overdue = limiting.leftValue < 0;
  const caption = overdue ? 'pasado' : 'faltan';
  return {
    usedFraction: Math.min(1, Math.max(0, 1 - limiting.left)),
    leftFraction: limiting.left,
    due: limiting.left < DUE_FRACTION,
    overdue,
    figure: limiting.figure,
    caption,
    summary: overdue ? `${task.name}: pasado por ${limiting.figure}` : `${task.name}: faltan ${limiting.figure}`,
  };
}

export const PAPER_NAMES: Record<PaperKind, string> = { itv: 'ITV', insurance: 'Seguro' };

export interface PaperStatus {
  /** Days until it expires (negative once expired). */
  daysLeft: number;
  /** Fewer than 30 days left, or expired. */
  due: boolean;
  expired: boolean;
  /** Under the date: "en 95 días", "hoy", "caducó hace 3 días". */
  caption: string;
  /** For the notice: "ITV: caduca en 24 días". */
  summary: string;
}

export function paperStatus(kind: PaperKind, expires: string, now: Date): PaperStatus {
  const daysLeft = daysBetween(now, new Date(expires));
  const expired = daysLeft < 0;
  const caption = expired ? `caducó hace ${daysText(-daysLeft)}` : daysLeft === 0 ? 'hoy' : `en ${daysText(daysLeft)}`;
  const name = PAPER_NAMES[kind];
  return {
    daysLeft,
    due: daysLeft < PAPERS_DUE_DAYS,
    expired,
    caption,
    summary: expired ? `${name}: caducada hace ${daysText(-daysLeft)}` : daysLeft === 0 ? `${name}: caduca hoy` : `${name}: caduca en ${daysText(daysLeft)}`,
  };
}

/**
 * What needs attention, most urgent first: due or overdue tasks and papers about
 * to expire. Each with its text for the notice ("Aceite y filtro: faltan 480 km").
 */
export function maintenanceAlerts(
  tasks: MaintenanceTask[],
  papers: MotorcyclePapers | null,
  odometerKm: number,
  now: Date,
): string[] {
  const alerts: { urgency: number; text: string }[] = [];
  for (const task of tasks) {
    const status = taskStatus(task, odometerKm, now);
    if (status.due) alerts.push({ urgency: status.leftFraction, text: status.summary });
  }
  for (const kind of ['itv', 'insurance'] as const) {
    const expires = kind === 'itv' ? papers?.itvExpires : papers?.insuranceExpires;
    if (!expires) continue;
    const status = paperStatus(kind, expires, now);
    // 30 days left counts like 10 % of an interval, so both sort together.
    if (status.due) alerts.push({ urgency: (status.daysLeft / PAPERS_DUE_DAYS) * DUE_FRACTION, text: status.summary });
  }
  return alerts.sort((first, second) => first.urgency - second.urgency).map((alert) => alert.text);
}
