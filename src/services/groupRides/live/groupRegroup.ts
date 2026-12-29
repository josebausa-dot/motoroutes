import type { Coordinate } from '../../../types/route';
import { calculateDistanceMeters } from '../../../utils/geo';
import { progressOnRoute, type MeasuredRoute } from '../../../utils/routeGeometry';
import { formatGroupDistance } from './groupOrder';

/**
 * The regroup point of a group ride (marked by its creator): how far it is,
 * when someone has got there, and the texts. Everything is worked out on each
 * phone from the point and the positions already shared.
 */

/** Closer than this, you have got to the regroup point. */
export const REGROUP_ARRIVED_METERS = 150;
/** Closer than this, a stopped rider is waiting there: no "parado" or "atrás" alert. */
export const REGROUP_WAITING_METERS = 300;

export const REGROUP_ARRIVAL_TEXT = 'Llegas al reagrupamiento';

/**
 * Metres to the regroup point: along the route while it is still ahead on it,
 * otherwise in a straight line (no route, off the route or already past it).
 */
export function regroupDistance(
  me: Coordinate,
  point: Coordinate,
  route: MeasuredRoute | null,
  myAlongMeters: number | null,
): number {
  if (route && myAlongMeters !== null) {
    const pointAlong = progressOnRoute(route, point, null);
    if (pointAlong !== null && pointAlong >= myAlongMeters) {
      return Math.max(pointAlong - myAlongMeters, calculateDistanceMeters(me, point));
    }
  }
  return calculateDistanceMeters(me, point);
}

export const isAtRegroup = (position: Coordinate, point: Coordinate, within = REGROUP_ARRIVED_METERS) =>
  calculateDistanceMeters(position, point) <= within;

/** "REAGRUPAR · 4,2 KM", or "REAGRUPAR · AQUÍ" once there. */
export function regroupLine(meters: number): string {
  return `REAGRUPAR · ${meters <= REGROUP_ARRIVED_METERS ? 'AQUÍ' : formatGroupDistance(meters).toUpperCase()}`;
}

/** One key per point, so a moved point is announced again. */
export const regroupKey = (point: Coordinate) => `regroup:${point.latitude.toFixed(5)},${point.longitude.toFixed(5)}`;
