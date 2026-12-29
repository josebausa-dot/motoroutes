import type { GroupRide, GroupRideRoute } from '../../types/groupRide';
import type { Coordinate, PlannedRoute } from '../../types/route';
import { simplifyRouteLine } from '../../utils/routeGeometry';

/** The most points a shared route line can have (the server checks it too). */
export const GROUP_RIDE_LINE_MAX_POINTS = 200;

const TOLERANCES_METERS = [15, 30, 60, 120, 250, 500, 1000];

/** Evenly spaced points, keeping the first and the last: the last resort for a very long route. */
function sample(line: Coordinate[], count: number): Coordinate[] {
  const step = (line.length - 1) / (count - 1);
  return Array.from({ length: count }, (_, index) => line[Math.round(index * step)]);
}

/** A group ride's route as the planned route Salida follows (line, km, style). */
export function groupRideAsPlannedRoute(ride: GroupRide): PlannedRoute | null {
  if (!ride.route) return null;
  const line = ride.route.line;
  return {
    id: `group-ride-${ride.id}`,
    name: ride.name,
    waypoints: [line[0], line[line.length - 1]],
    routeCoordinates: line,
    distanceKm: ride.route.distanceKm,
    estimatedMinutes: 0,
    ...(ride.route.style ? { routeStyle: ride.route.style } : {}),
    createdAt: new Date().toISOString(),
  };
}

/**
 * Only what the group needs from a saved route: its line, simplified to at
 * most 200 points (as close to the road as that allows), its km and style.
 * Waypoints, times and the full line stay on the phone.
 */
export function shareableRoute(route: PlannedRoute): GroupRideRoute {
  let line = route.routeCoordinates;
  for (const tolerance of TOLERANCES_METERS) {
    if (line.length <= GROUP_RIDE_LINE_MAX_POINTS) break;
    line = simplifyRouteLine(route.routeCoordinates, tolerance);
  }
  if (line.length > GROUP_RIDE_LINE_MAX_POINTS) line = sample(line, GROUP_RIDE_LINE_MAX_POINTS);
  return {
    line: line.map(({ latitude, longitude }) => ({ latitude, longitude })),
    distanceKm: route.distanceKm,
    style: route.routeStyle ?? null,
  };
}
