import type { Coordinate } from '../../../types/route';
import { calculateDistanceMeters } from '../../../utils/geo';
import { type MeasuredRoute, progressOnRoute } from '../../../utils/routeGeometry';

/**
 * Where each rider is in the group, worked out on every phone from the
 * positions already received: nothing more is sent. On the ride's route each
 * rider gets their metre along it, so the group has an order (first to last),
 * a % of the route ridden and the gaps between them. Off the route (over 1 km
 * from it) or without a route there is no order: only the straight-line spread.
 */

export interface RiderPosition {
  userId: string;
  coordinate: Coordinate;
}

export interface RiderPlace {
  userId: string;
  /** Metres from the start of the route; null off the route or without one. */
  alongMeters: number | null;
  /** 0–100, rounded; null off the route or without one. */
  percent: number | null;
  /** 1 = the first of the group; null off the route. */
  rank: number | null;
  toFirstMeters: number | null;
  toLastMeters: number | null;
  /**
   * To the nearest rider ahead on the route who is still riding (stopped ones are
   * skipped: catching up with them is not keeping up with the group); null when
   * nobody rides ahead, and off the route.
   */
  toAheadMeters: number | null;
}

export interface GroupOrder {
  hasRoute: boolean;
  places: Map<string, RiderPlace>;
  /** From the first to the last on the route; null with fewer than two on it. */
  spanMeters: number | null;
  /** Without a route: the widest straight distance between two riders. */
  spreadMeters: number | null;
}

function offRoute(userId: string): RiderPlace {
  return { userId, alongMeters: null, percent: null, rank: null, toFirstMeters: null, toLastMeters: null, toAheadMeters: null };
}

function widestSpread(riders: RiderPosition[]): number | null {
  if (riders.length < 2) return null;
  let widest = 0;
  for (let a = 0; a < riders.length; a += 1) {
    for (let b = a + 1; b < riders.length; b += 1) {
      widest = Math.max(widest, calculateDistanceMeters(riders[a].coordinate, riders[b].coordinate));
    }
  }
  return widest;
}

function nearestRidingAhead(
  sorted: { userId: string; meters: number }[],
  index: number,
  stopped: ReadonlySet<string>,
  meters: number,
): number | null {
  for (let ahead = index - 1; ahead >= 0; ahead -= 1) {
    if (!stopped.has(sorted[ahead].userId)) return sorted[ahead].meters - meters;
  }
  return null;
}

/**
 * `previousAlong`: each rider's metre on the last call, so a route that passes
 * twice near the same place (a loop, a there-and-back) keeps them where they were.
 * `stopped`: riders standing still, left out when measuring who rides ahead.
 */
export function groupOrder(
  riders: RiderPosition[],
  route: MeasuredRoute | null,
  previousAlong: ReadonlyMap<string, number> = new Map(),
  stopped: ReadonlySet<string> = new Set(),
): GroupOrder {
  const total = route ? route.cumulativeMeters[route.cumulativeMeters.length - 1] ?? 0 : 0;
  if (!route || total <= 0) {
    return {
      hasRoute: false,
      places: new Map(riders.map((rider) => [rider.userId, offRoute(rider.userId)])),
      spanMeters: null,
      spreadMeters: widestSpread(riders),
    };
  }

  const along = riders.map((rider) => ({
    userId: rider.userId,
    meters: progressOnRoute(route, rider.coordinate, previousAlong.get(rider.userId) ?? null),
  }));
  const onRoute = along
    .filter((rider): rider is { userId: string; meters: number } => rider.meters !== null)
    .sort((a, b) => b.meters - a.meters);
  const first = onRoute[0]?.meters ?? null;
  const last = onRoute[onRoute.length - 1]?.meters ?? null;

  const places = new Map<string, RiderPlace>(along.map((rider) => [rider.userId, offRoute(rider.userId)]));
  onRoute.forEach((rider, index) => {
    places.set(rider.userId, {
      userId: rider.userId,
      alongMeters: rider.meters,
      percent: Math.min(100, Math.max(0, Math.round((rider.meters / total) * 100))),
      rank: index + 1,
      toFirstMeters: first === null ? null : first - rider.meters,
      toLastMeters: last === null ? null : rider.meters - last,
      toAheadMeters: nearestRidingAhead(onRoute, index, stopped, rider.meters),
    });
  });

  return {
    hasRoute: true,
    places,
    spanMeters: onRoute.length >= 2 && first !== null && last !== null ? first - last : null,
    spreadMeters: null,
  };
}

/** "1,2 km", "300 m", "0 m": a distance inside the group. */
export function formatGroupDistance(meters: number): string {
  // Rounded first, so 990 m reads "1,0 km" and not "1000 m".
  const toFifty = Math.round(meters / 50) * 50;
  if (toFifty < 1000) return `${toFifty} m`;
  return `${(Math.round(meters / 100) / 10).toFixed(1).replace('.', ',')} km`;
}
