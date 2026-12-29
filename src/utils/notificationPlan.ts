import type { GroupRide } from '../types/groupRide';
import type { MaintenanceTask, MotorcyclePapers, PaperKind } from '../types/maintenance';
import type { Motorcycle } from '../types/motorcycle';
import { formatDayMonthYear, formatKilometres } from '../shared/lib/format';
import { addMonths, DUE_FRACTION, PAPER_NAMES } from './maintenance';

/**
 * Which local notifications should exist right now, worked out from the saved
 * data alone: the scheduler compares this list with what iOS has and fixes the
 * difference, so deleting a motorcycle or moving a date never leaves an old
 * notice behind.
 */
export interface PlannedNotification {
  /** Starts with "mr:" and carries the date: a changed date is a new notice. */
  id: string;
  title: string;
  body: string;
  date: Date;
}

export interface NotificationSettings {
  enabled: boolean;
  /** At saving a ride: a task by km gets close or goes overdue. */
  maintenanceKm: boolean;
  /** ITV, insurance and tasks by months. */
  dates: boolean;
  /** 1 hour before the group rides the rider asked for. */
  groupRides: boolean;
}

/** Days before a date when it is announced (and on the day itself). */
export const DATE_NOTICE_DAYS = [30, 7, 0] as const;
/** Hour of the day the date notices arrive. */
export const DATE_NOTICE_HOUR = 10;
/** iOS keeps 64 pending notifications per app: the soonest ones, leaving room. */
export const MAX_SCHEDULED = 60;
const HOUR_MS = 60 * 60 * 1000;

export interface NotificationPlanInput {
  motorcycles: Motorcycle[];
  tasks: MaintenanceTask[];
  papers: MotorcyclePapers[];
  groupRides: GroupRide[];
  /** The signed-in rider: reminders only for the rides they go to. */
  userId: string | null;
  /** Group rides with "Recordarme 1 h antes" on. */
  reminderRideIds: string[];
  settings: NotificationSettings;
  now: Date;
}

/** "MT-07", or "Honda CB500" if the model alone is empty. */
function motorcycleName(motorcycle: Motorcycle): string {
  return motorcycle.model.trim() || `${motorcycle.brand} ${motorcycle.model}`.trim();
}

/** The day `days` before `date`, at 10:00 local time. */
function noticeDate(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - days, DATE_NOTICE_HOUR, 0, 0, 0);
}

function inDays(days: number, date: Date): string {
  return days === 0 ? 'hoy' : `en ${days} días, el ${formatDayMonthYear(date.toISOString())}`;
}

const twoDigits = (value: number) => String(value).padStart(2, '0');

function paperNotices(papers: MotorcyclePapers, motorcycle: Motorcycle, now: Date): PlannedNotification[] {
  const notices: PlannedNotification[] = [];
  for (const kind of ['itv', 'insurance'] as const satisfies readonly PaperKind[]) {
    const expires = kind === 'itv' ? papers.itvExpires : papers.insuranceExpires;
    if (!expires) continue;
    const expiry = new Date(expires);
    if (!Number.isFinite(expiry.getTime())) continue;
    for (const days of DATE_NOTICE_DAYS) {
      const date = noticeDate(expiry, days);
      if (date <= now) continue;
      notices.push({
        id: `mr:paper:${motorcycle.id}:${kind}:${days}:${date.getTime()}`,
        title: `${PAPER_NAMES[kind]} de la ${motorcycleName(motorcycle)}`,
        body: `Caduca ${inDays(days, expiry)}.`,
        date,
      });
    }
  }
  return notices;
}

function taskDateNotices(task: MaintenanceTask, motorcycle: Motorcycle, now: Date): PlannedNotification[] {
  if (task.intervalMonths === null || task.intervalMonths <= 0) return [];
  const last = new Date(task.lastDoneDate);
  if (!Number.isFinite(last.getTime())) return [];
  const due = addMonths(last, task.intervalMonths);
  return DATE_NOTICE_DAYS.flatMap((days) => {
    const date = noticeDate(due, days);
    return date <= now ? [] : [{
      id: `mr:task:${task.id}:${days}:${date.getTime()}`,
      title: `Mantenimiento de la ${motorcycleName(motorcycle)}`,
      body: `${task.name}: toca ${inDays(days, due)}.`,
      date,
    }];
  });
}

function groupRideNotice(ride: GroupRide, userId: string | null, now: Date): PlannedNotification | null {
  if (ride.cancelledAt) return null;
  const going = ride.members.some((member) => member.userId === userId && member.response === 'going');
  if (!going) return null;
  const starts = new Date(ride.startsAt);
  const date = new Date(starts.getTime() - HOUR_MS);
  if (!Number.isFinite(date.getTime()) || date <= now) return null;
  const time = `${twoDigits(starts.getHours())}:${twoDigits(starts.getMinutes())}`;
  return {
    id: `mr:group:${ride.id}:${date.getTime()}`,
    title: 'Quedada en 1 hora',
    body: `${ride.name} · ${ride.meeting.name}, a las ${time}.`,
    date,
  };
}

/** The date notices that should be scheduled now, soonest first, at most MAX_SCHEDULED. */
export function plannedDateNotifications(input: NotificationPlanInput): PlannedNotification[] {
  const { settings, now } = input;
  if (!settings.enabled) return [];
  const byId = new Map(input.motorcycles.map((motorcycle) => [motorcycle.id, motorcycle]));
  const notices: PlannedNotification[] = [];
  if (settings.dates) {
    for (const papers of input.papers) {
      const motorcycle = byId.get(papers.motorcycleId);
      if (motorcycle) notices.push(...paperNotices(papers, motorcycle, now));
    }
    for (const task of input.tasks) {
      const motorcycle = byId.get(task.motorcycleId);
      if (motorcycle) notices.push(...taskDateNotices(task, motorcycle, now));
    }
  }
  if (settings.groupRides) {
    const wanted = new Set(input.reminderRideIds);
    for (const ride of input.groupRides) {
      if (!wanted.has(ride.id)) continue;
      const notice = groupRideNotice(ride, input.userId, now);
      if (notice) notices.push(notice);
    }
  }
  return notices.sort((first, second) => first.date.getTime() - second.date.getTime()).slice(0, MAX_SCHEDULED);
}

type KmState = 'ok' | 'due' | 'overdue';

/** Where a task stands by km only, with the same threshold as the motorcycle's page (10 % left). */
function kmState(task: MaintenanceTask, odometerKm: number): { state: KmState; leftKm: number } | null {
  if (task.intervalKm === null || task.intervalKm <= 0) return null;
  const leftKm = task.intervalKm - (odometerKm - task.lastDoneKm);
  const state: KmState = leftKm < 0 ? 'overdue' : leftKm / task.intervalKm < DUE_FRACTION ? 'due' : 'ok';
  return { state, leftKm };
}

const KM_RANK: Record<KmState, number> = { ok: 0, due: 1, overdue: 2 };

/**
 * The notices after saving a ride: the tasks by km that this ride took into
 * "close" or "overdue". Comparing the odometer before and after means each
 * change is announced once, without keeping a log.
 */
export function kmNotifications(
  tasks: MaintenanceTask[],
  motorcycle: Motorcycle,
  odometerBeforeKm: number,
  odometerAfterKm: number,
): { title: string; body: string }[] {
  return tasks
    .filter((task) => task.motorcycleId === motorcycle.id)
    .flatMap((task) => {
      const before = kmState(task, odometerBeforeKm);
      const after = kmState(task, odometerAfterKm);
      if (!before || !after || KM_RANK[after.state] <= KM_RANK[before.state]) return [];
      const figure = `${formatKilometres(Math.abs(Math.round(after.leftKm)))} km`;
      return [{
        title: `Mantenimiento de la ${motorcycleName(motorcycle)}`,
        body: after.state === 'overdue' ? `${task.name}: pasado por ${figure}.` : `${task.name}: faltan ${figure}.`,
      }];
    });
}
