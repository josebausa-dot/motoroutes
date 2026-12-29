import type { GroupAlertSettings } from '../../../services/groupRides/live/groupAlertSettings';
import {
  alertTexts,
  companionLine,
  companionState,
  formatGap,
  gapTo,
  NO_SIGNAL_MS,
  type Companion,
  type CompanionState,
  type Gap,
  type Me,
} from '../../../services/groupRides/live/groupLiveMath';
import { formatGroupDistance, groupOrder, type RiderPlace } from '../../../services/groupRides/live/groupOrder';
import { isAtRegroup, REGROUP_WAITING_METERS } from '../../../services/groupRides/live/groupRegroup';
import type { Coordinate } from '../../../types/route';
import type { MeasuredRoute } from '../../../utils/routeGeometry';

export interface CompanionView {
  userId: string;
  name: string;
  color: string;
  coordinate: Coordinate;
  state: CompanionState;
  /** "Ana · 300 m detrás": where they are from me (VoiceOver, the map). */
  line: string;
}

/** A row of the group, me included: its place on the route and what to read at a glance. */
export interface GroupRiderRow {
  userId: string;
  name: string;
  isMe: boolean;
  /** The rider's colour on the map; null for me (the map shows my own dot). */
  color: string | null;
  state: CompanionState;
  rank: number | null;
  percent: number | null;
  toFirstMeters: number | null;
  toLastMeters: number | null;
  /** "en cabeza", "a 1,2 km del 1.º", "parado", "fuera de ruta"… */
  detail: string;
}

export interface GroupAlertView {
  key: string;
  text: string;
  spoken: string;
}

export interface GroupSummary {
  hasRoute: boolean;
  /** First to last on the route. */
  spanMeters: number | null;
  /** Without a route: the widest distance between two riders. */
  spreadMeters: number | null;
}

export interface GroupMemberInput {
  userId: string;
  displayName: string;
  color: string;
}

export interface GroupViewInput {
  me: Me;
  meId: string;
  meMoving: boolean;
  members: GroupMemberInput[];
  companions: Record<string, Companion>;
  route: MeasuredRoute | null;
  now: number;
  thresholds: GroupAlertSettings;
  previousAlong: ReadonlyMap<string, number>;
  /** The regroup point: whoever waits there is not "parado" or "atrás". */
  regroup?: Coordinate | null;
}

export interface GroupView {
  companions: CompanionView[];
  rows: GroupRiderRow[];
  alerts: GroupAlertView[];
  summary: GroupSummary;
  /** Each rider's metre on the route, for the next call. */
  along: Map<string, number>;
}

const isStill = (companion: Companion, now: number) =>
  companion.stoppedSince !== null || now - companion.heardAt > NO_SIGNAL_MS;

/** What counts for "se ha quedado atrás": on the route, the rider riding just ahead; otherwise, me. */
function behindGap(place: RiderPlace | undefined, fromMe: Gap): Gap {
  if (!place || place.rank === null) return fromMe;
  return place.toAheadMeters === null ? { meters: 0, direction: 'ahead' } : { meters: place.toAheadMeters, direction: 'behind' };
}

const REGROUP_DETAIL = 'en el reagrupamiento';

function rowDetail(place: RiderPlace | undefined, state: CompanionState, behind: Gap, fromMe: Gap | null, hasRoute: boolean): string {
  if (state === 'noSignal') return 'sin señal';
  if (state === 'stopped') return 'parado';
  if (state === 'behind') return `descolgado · ${formatGroupDistance(behind.meters)}`;
  if (place?.rank === 1) return 'en cabeza';
  if (place?.rank && place.toFirstMeters !== null) return `a ${formatGroupDistance(place.toFirstMeters)} del 1.º`;
  if (hasRoute) return 'fuera de ruta';
  if (!fromMe) return 'tú';
  if (fromMe.meters < 50) return formatGap(fromMe.meters);
  return fromMe.direction ? `${formatGap(fromMe.meters)} ${fromMe.direction === 'ahead' ? 'delante' : 'detrás'}` : `a ${formatGap(fromMe.meters)}`;
}

/**
 * The group as Salida shows it, from the positions received: the companions
 * (map and list), every rider's row with their place, % and gaps, the alerts
 * with the rider's own thresholds, and the group's span. No network here.
 */
export function buildGroupView(input: GroupViewInput): GroupView {
  const { me, meId, members, companions, route, now, thresholds } = input;
  const heard = members.filter((member) => companions[member.userId]);
  const stopped = new Set(heard.filter((member) => isStill(companions[member.userId], now)).map((member) => member.userId));
  if (!input.meMoving) stopped.add(meId);

  const order = groupOrder(
    [{ userId: meId, coordinate: me.coordinate }, ...heard.map((member) => ({ userId: member.userId, coordinate: companions[member.userId].coordinate }))],
    route,
    input.previousAlong,
    stopped,
  );
  const mine = order.places.get(meId);
  const myAlong = mine?.alongMeters ?? null;

  const companionViews: CompanionView[] = [];
  const rows: GroupRiderRow[] = [];
  const alerts: GroupAlertView[] = [];
  for (const member of heard) {
    const companion = companions[member.userId];
    const place = order.places.get(member.userId);
    const fromMe = gapTo(me, companion.coordinate, route, myAlong);
    const behind = behindGap(place, fromMe);
    // Stopped at the regroup point is what the group is meant to do there.
    const waiting = !!input.regroup && isAtRegroup(companion.coordinate, input.regroup, REGROUP_WAITING_METERS);
    const heardState = companionState(companion, behind, now, thresholds);
    const state = waiting && heardState !== 'noSignal' ? 'ok' : heardState;
    companionViews.push({
      userId: member.userId,
      name: member.displayName,
      color: member.color,
      coordinate: companion.coordinate,
      state,
      line: companionLine(member.displayName, fromMe, state),
    });
    rows.push({
      userId: member.userId,
      name: member.displayName,
      isMe: false,
      color: member.color,
      state,
      rank: place?.rank ?? null,
      percent: place?.percent ?? null,
      toFirstMeters: place?.toFirstMeters ?? null,
      toLastMeters: place?.toLastMeters ?? null,
      detail: waiting && state === 'ok' ? REGROUP_DETAIL : rowDetail(place, state, behind, fromMe, order.hasRoute),
    });
    if (state !== 'ok') {
      alerts.push({
        key: `${member.userId}:${state}`,
        ...alertTexts(member.displayName, state === 'behind' ? behind : fromMe, state, thresholds.stoppedMinutes),
      });
    }
  }
  rows.push({
    userId: meId,
    name: 'Tú',
    isMe: true,
    color: null,
    state: 'ok',
    rank: mine?.rank ?? null,
    percent: mine?.percent ?? null,
    toFirstMeters: mine?.toFirstMeters ?? null,
    toLastMeters: mine?.toLastMeters ?? null,
    detail: input.regroup && isAtRegroup(me.coordinate, input.regroup, REGROUP_WAITING_METERS)
      ? REGROUP_DETAIL
      : rowDetail(mine, 'ok', { meters: 0, direction: null }, null, order.hasRoute),
  });

  // Alerts first, then the nearest; the rows in the order of the group.
  const distance = (view: CompanionView) => gapTo(me, view.coordinate, route, myAlong).meters;
  companionViews.sort((a, b) => Number(a.state === 'ok') - Number(b.state === 'ok') || distance(a) - distance(b));
  rows.sort((a, b) => (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER));

  const along = new Map<string, number>();
  for (const place of order.places.values()) if (place.alongMeters !== null) along.set(place.userId, place.alongMeters);

  return {
    companions: companionViews,
    rows,
    alerts,
    summary: { hasRoute: order.hasRoute, spanMeters: order.spanMeters, spreadMeters: order.spreadMeters },
    along,
  };
}

/**
 * The rows for the card while riding (big letters, three at most): alerts
 * first, then me, then the rest by place; shown in the order of the group.
 */
export function pickDriveRows(rows: GroupRiderRow[], max = 3): GroupRiderRow[] {
  const chosen = [
    ...rows.filter((row) => row.state !== 'ok'),
    ...rows.filter((row) => row.isMe),
    ...rows.filter((row) => row.state === 'ok' && !row.isMe),
  ].slice(0, max);
  return rows.filter((row) => chosen.includes(row));
}

/** "GRUPO · 4 MOTOS · 12,4 KM CABEZA–COLA" or, without a route, "REPARTIDO EN 3,4 KM". */
export function groupHeadline(riders: number, summary: GroupSummary): string {
  const base = `GRUPO · ${riders} ${riders === 1 ? 'MOTO' : 'MOTOS'}`;
  if (summary.spanMeters !== null) return `${base} · ${formatGroupDistance(summary.spanMeters).toUpperCase()} CABEZA–COLA`;
  if (summary.spreadMeters !== null) return `${base} · REPARTIDO EN ${formatGroupDistance(summary.spreadMeters).toUpperCase()}`;
  return base;
}
