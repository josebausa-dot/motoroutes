import { useSyncExternalStore } from 'react';
import type { Coordinate } from '../../../types/route';
import type { MeasuredRoute } from '../../../utils/routeGeometry';
import type { PositionMessage } from './groupLiveMessages';

/**
 * MODO SIMULACIÓN, development builds only (__DEV__): in a group ride with a
 * route, fake riders move along it so the group card, the % and the alerts
 * (voice included) can be seen at home. Nothing is sent to Supabase and nothing
 * is stored: Salida reads these positions instead of the channel, and its own
 * sending stays off while simulating. In a release build (TestFlight, APK) it
 * can never start.
 *
 * Time runs SIM_SPEEDUP times faster on the route, so in a few minutes:
 * Carlos pulls ahead, Luis (the last) drops over 2 km behind me in about 70 s,
 * and Ana stops for good after 45 s (her "parado" alert comes when the
 * threshold in Controles de salida is up, 3 min by default).
 *
 * With a regroup point (the ride's own, or one marked in VER GRUPO while
 * simulating, 1 km ahead of the first), everyone still behind it rides there at
 * their own speed (Ana too) and waits; whoever is already past it waits where
 * they are.
 */
export const SIM_SPEEDUP = 4;
/** How often the fake riders "send" a position (real seconds). */
export const SIM_TICK_MS = 5_000;
export const SIM_ME_ID = 'sim-me';

export interface SimulatedRider {
  userId: string;
  displayName: string;
  /** Metres along the route at the start. */
  startMeters: number;
  /** km/h before and after `changeAfterMs` (real time); 0 = stopped. */
  speedKmh: number;
  laterSpeedKmh: number;
  changeAfterMs: number;
}

export const SIMULATED_RIDERS: SimulatedRider[] = [
  { userId: 'sim-carlos', displayName: 'Carlos (sim)', startMeters: 1500, speedKmh: 66, laterSpeedKmh: 66, changeAfterMs: 0 },
  { userId: 'sim-ana', displayName: 'Ana (sim)', startMeters: 1200, speedKmh: 60, laterSpeedKmh: 0, changeAfterMs: 45_000 },
  { userId: 'sim-luis', displayName: 'Luis (sim)', startMeters: 500, speedKmh: 40, laterSpeedKmh: 40, changeAfterMs: 0 },
];
/** I ride steady in the middle of the group. */
export const SIMULATED_ME: SimulatedRider = {
  userId: SIM_ME_ID, displayName: 'Tú', startMeters: 1000, speedKmh: 60, laterSpeedKmh: 60, changeAfterMs: 0,
};

/** Metres ridden after `elapsedMs` of real time, with the time speed-up. */
export function simulatedAlong(rider: SimulatedRider, elapsedMs: number, totalMeters: number): number {
  const first = Math.min(elapsedMs, rider.changeAfterMs);
  const later = Math.max(0, elapsedMs - rider.changeAfterMs);
  const meters = rider.startMeters + first * metersPerMs(rider.speedKmh) + later * metersPerMs(rider.laterSpeedKmh);
  return Math.min(Math.max(0, meters), totalMeters);
}

const metersPerMs = (kmh: number) => (kmh / 3.6 / 1000) * SIM_SPEEDUP;

/** The regroup point for the simulation: its metre on the route and when it was marked. */
export interface SimRegroup {
  alongMeters: number;
  setAt: number;
}

/** Where a fake rider is with a regroup point, and whether they are waiting at it. */
export function regroupedAlong(
  rider: SimulatedRider,
  startedAt: number,
  now: number,
  totalMeters: number,
  regroup: SimRegroup | null,
): { meters: number; waiting: boolean } {
  const free = simulatedAlong(rider, Math.max(0, now - startedAt), totalMeters);
  if (!regroup) return { meters: free, waiting: false };
  const setAt = Math.max(startedAt, regroup.setAt);
  if (now <= setAt) return { meters: free, waiting: false };
  const atSet = simulatedAlong(rider, setAt - startedAt, totalMeters);
  if (atSet >= regroup.alongMeters) return { meters: atSet, waiting: true };
  const moved = atSet + (now - setAt) * metersPerMs(rider.speedKmh);
  return moved >= regroup.alongMeters
    ? { meters: regroup.alongMeters, waiting: true }
    : { meters: Math.min(moved, totalMeters), waiting: false };
}

export function simulatedSpeed(rider: SimulatedRider, elapsedMs: number, atEnd: boolean): number {
  if (atEnd) return 0;
  return elapsedMs < rider.changeAfterMs ? rider.speedKmh : rider.laterSpeedKmh;
}

/** The point `meters` along the route, between its two nearest points. */
export function pointAlongRoute(route: MeasuredRoute, meters: number): Coordinate {
  const { coordinates, cumulativeMeters } = route;
  const total = cumulativeMeters[cumulativeMeters.length - 1] ?? 0;
  const target = Math.min(Math.max(0, meters), total);
  let index = 1;
  while (index < cumulativeMeters.length - 1 && cumulativeMeters[index] < target) index += 1;
  const from = coordinates[index - 1];
  const to = coordinates[index] ?? from;
  const length = cumulativeMeters[index] - cumulativeMeters[index - 1];
  const t = length > 0 ? (target - cumulativeMeters[index - 1]) / length : 0;
  return {
    latitude: from.latitude + (to.latitude - from.latitude) * t,
    longitude: from.longitude + (to.longitude - from.longitude) * t,
  };
}

/** What each fake rider would have sent at `now`. */
export function simulatedPositions(route: MeasuredRoute, startedAt: number, now: number, regroup: SimRegroup | null = null): PositionMessage[] {
  const total = route.cumulativeMeters[route.cumulativeMeters.length - 1] ?? 0;
  const elapsed = Math.max(0, now - startedAt);
  return SIMULATED_RIDERS.map((rider) => {
    const { meters, waiting } = regroupedAlong(rider, startedAt, now, total, regroup);
    const point = pointAlongRoute(route, meters);
    // Riding to the regroup point, at their own speed (Ana too).
    const speed = regroup && now > regroup.setAt ? rider.speedKmh : simulatedSpeed(rider, elapsed, meters >= total);
    return {
      u: rider.userId,
      lat: point.latitude,
      lon: point.longitude,
      s: waiting ? 0 : speed,
      h: null,
      t: now,
    };
  });
}

/** Where I am in the simulation (my real GPS is at home, far from the route). */
export function simulatedMe(route: MeasuredRoute, startedAt: number, now: number, regroup: SimRegroup | null = null): Coordinate {
  const total = route.cumulativeMeters[route.cumulativeMeters.length - 1] ?? 0;
  return pointAlongRoute(route, regroupedAlong(SIMULATED_ME, startedAt, now, total, regroup).meters);
}

/** REAGRUPAR AQUÍ while simulating: 1 km ahead of the first rider, so everyone rides to it. */
export function simulatedRegroupPoint(route: MeasuredRoute, startedAt: number, now: number, regroup: SimRegroup | null): Coordinate {
  const total = route.cumulativeMeters[route.cumulativeMeters.length - 1] ?? 0;
  const first = Math.max(...[...SIMULATED_RIDERS, SIMULATED_ME].map((rider) => regroupedAlong(rider, startedAt, now, total, regroup).meters));
  return pointAlongRoute(route, first + 1000);
}

export interface GroupSimulation {
  rideId: string;
  /** Set when the ride starts recording; the riders move from then on. */
  startedAt: number | null;
  /** Marked in VER GRUPO while simulating (it never goes to the server); null: the ride's own, if any. */
  regroup: { coordinate: Coordinate | null; setAt: number } | null;
}

let simulation: GroupSimulation | null = null;
const listeners = new Set<() => void>();

function publish(next: GroupSimulation | null) {
  simulation = next;
  for (const listener of listeners) listener();
}

/** From the ride's detail (development builds only). */
export function startGroupSimulation(rideId: string): void {
  if (!__DEV__) return;
  publish({ rideId, startedAt: null, regroup: null });
}

/** REAGRUPAR AQUÍ or QUITAR while simulating (nothing is sent). */
export function setSimulatedRegroup(coordinate: Coordinate | null, now: number = Date.now()): void {
  if (simulation) publish({ ...simulation, regroup: { coordinate, setAt: now } });
}

/** The riders start moving now (Salida calls it when INICIAR records). */
export function runGroupSimulation(now: number = Date.now()): void {
  if (simulation && simulation.startedAt === null) publish({ ...simulation, startedAt: now });
}

export function stopGroupSimulation(): void {
  if (simulation) publish(null);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useGroupSimulation(): GroupSimulation | null {
  const current = useSyncExternalStore(subscribe, () => simulation, () => simulation);
  return __DEV__ ? current : null;
}
