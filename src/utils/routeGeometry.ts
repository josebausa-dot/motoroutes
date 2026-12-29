import type { Coordinate } from '../types/route';
import { calculateDistanceMeters } from './geo';
import { simplifyPoints } from './rideThumbnail';

const METERS_PER_DEGREE = 111_320;

/** Overpass queries along a route: at most 100 points and 300 km each. */
export const ROUTE_QUERY_MAX_POINTS = 100;
export const ROUTE_QUERY_MAX_KM = 300;
/**
 * How far the simplified line may stray from the real one. Overpass searches
 * 800 m around it, so a place up to 600 m from the road is always found.
 */
export const ROUTE_QUERY_TOLERANCE_METERS = 200;

/** A route with the distance from its start to each of its points. */
export interface MeasuredRoute {
  coordinates: Coordinate[];
  cumulativeMeters: number[];
}

/** Where a point falls on a route: metres from the start and metres off the line. */
export interface RouteLocation {
  alongMeters: number;
  offsetMeters: number;
}

export function measureRoute(coordinates: Coordinate[]): MeasuredRoute {
  const cumulativeMeters = [0];
  for (let index = 1; index < coordinates.length; index += 1) {
    cumulativeMeters.push(cumulativeMeters[index - 1] + calculateDistanceMeters(coordinates[index - 1], coordinates[index]));
  }
  return { coordinates, cumulativeMeters };
}

/** Flat projection in metres around `origin`: exact enough for a few hundred kilometres. */
function projector(origin: Coordinate) {
  const metersPerLongitude = METERS_PER_DEGREE * Math.cos((origin.latitude * Math.PI) / 180);
  return (point: Coordinate) => ({
    x: (point.longitude - origin.longitude) * metersPerLongitude,
    y: (point.latitude - origin.latitude) * METERS_PER_DEGREE,
  });
}

/**
 * Douglas–Peucker in metres: drops the points that move the line less than
 * `toleranceMeters`. The first and last points always stay.
 */
export function simplifyRouteLine(coordinates: Coordinate[], toleranceMeters: number): Coordinate[] {
  if (coordinates.length <= 2) return coordinates;
  const middle = coordinates[Math.floor(coordinates.length / 2)];
  const project = projector(middle);
  const projected = coordinates.map((coordinate, index) => ({ ...project(coordinate), index }));
  return simplifyPoints(projected, toleranceMeters).map((point) => coordinates[point.index]);
}

interface ChunkOptions {
  maxPoints?: number;
  maxKm?: number;
  toleranceMeters?: number;
}

/**
 * Splits a route into simplified lines for Overpass: at most `maxKm` and
 * `maxPoints` each, never further than `toleranceMeters` from the road. A twisty
 * stretch that needs more points is cut into shorter pieces instead of
 * simplifying it more. Consecutive pieces share their end point.
 */
export function routeQueryChunks(coordinates: Coordinate[], options: ChunkOptions = {}): Coordinate[][] {
  const maxPoints = Math.max(2, options.maxPoints ?? ROUTE_QUERY_MAX_POINTS);
  const maxMeters = (options.maxKm ?? ROUTE_QUERY_MAX_KM) * 1000;
  const tolerance = options.toleranceMeters ?? ROUTE_QUERY_TOLERANCE_METERS;
  if (coordinates.length < 2) return [];
  const { cumulativeMeters } = measureRoute(coordinates);
  const chunks: Coordinate[][] = [];

  const addPiece = (first: number, last: number) => {
    const line = simplifyRouteLine(coordinates.slice(first, last + 1), tolerance);
    if (line.length <= maxPoints || last - first < 2) {
      chunks.push(line);
      return;
    }
    const middle = Math.floor((first + last) / 2);
    addPiece(first, middle);
    addPiece(middle, last);
  };

  let first = 0;
  while (first < coordinates.length - 1) {
    let last = first + 1;
    while (last < coordinates.length - 1 && cumulativeMeters[last + 1] - cumulativeMeters[first] <= maxMeters) {
      last += 1;
    }
    addPiece(first, last);
    first = last;
  }
  return chunks;
}

/** Index of the last point at or before `meters` along the route. */
function pointIndexAt(route: MeasuredRoute, meters: number): number {
  let low = 0;
  let high = route.cumulativeMeters.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (route.cumulativeMeters[middle] <= meters) low = middle;
    else high = middle - 1;
  }
  return low;
}

/**
 * Nearest place on the route to `point`, always on the full route. With
 * `range`, only that stretch (in metres from the start) is searched. On a tie,
 * the earlier stretch wins.
 */
export function locateOnRoute(
  route: MeasuredRoute,
  point: Coordinate,
  range?: { fromMeters: number; toMeters: number },
): RouteLocation | null {
  const { coordinates, cumulativeMeters } = route;
  if (coordinates.length === 0) return null;
  if (coordinates.length === 1) return { alongMeters: 0, offsetMeters: calculateDistanceMeters(point, coordinates[0]) };
  const firstSegment = range ? pointIndexAt(route, Math.max(0, range.fromMeters)) : 0;
  const lastSegment = range
    ? Math.min(coordinates.length - 2, pointIndexAt(route, range.toMeters))
    : coordinates.length - 2;
  const project = projector(point);
  let best: RouteLocation | null = null;
  for (let index = firstSegment; index <= lastSegment; index += 1) {
    const start = project(coordinates[index]);
    const end = project(coordinates[index + 1]);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, -(start.x * dx + start.y * dy) / lengthSquared));
    const offsetMeters = Math.hypot(start.x + t * dx, start.y + t * dy);
    if (!best || offsetMeters < best.offsetMeters) {
      const segmentMeters = cumulativeMeters[index + 1] - cumulativeMeters[index];
      best = { alongMeters: cumulativeMeters[index] + t * segmentMeters, offsetMeters };
    }
  }
  return best;
}

/** Further than this from the route, the rider is off it and nothing is shown. */
export const OFF_ROUTE_METERS = 1000;
/** Between two GPS fixes the rider moves on at most this far (and GPS noise goes this far back). */
const AHEAD_WINDOW_METERS = 5000;
const BEHIND_WINDOW_METERS = 300;

/**
 * Metres along the route for the rider's position, or null when off the route.
 * With the previous value it looks just around it first, so on a route that
 * goes and comes back on the same road it keeps going forward instead of
 * jumping to the other direction.
 */
export function progressOnRoute(
  route: MeasuredRoute,
  position: Coordinate,
  previousMeters: number | null,
): number | null {
  if (previousMeters !== null) {
    const near = locateOnRoute(route, position, {
      fromMeters: previousMeters - BEHIND_WINDOW_METERS,
      toMeters: previousMeters + AHEAD_WINDOW_METERS,
    });
    if (near && near.offsetMeters <= OFF_ROUTE_METERS) return near.alongMeters;
  }
  const anywhere = locateOnRoute(route, position);
  return anywhere && anywhere.offsetMeters <= OFF_ROUTE_METERS ? anywhere.alongMeters : null;
}

/** The first place still ahead of `progressMeters`, from a list sorted by `alongKm`. */
export function nextAlongRoute<T extends { alongKm: number }>(
  places: T[],
  progressMeters: number,
): { place: T; distanceKm: number } | null {
  const place = places.find((item) => item.alongKm * 1000 > progressMeters);
  return place ? { place, distanceKm: place.alongKm - progressMeters / 1000 } : null;
}

/** Short fingerprint of a route's line, to cache what was found along it. */
export function routeGeometryKey(coordinates: Coordinate[]): string {
  let hash = 0x811c9dc5;
  for (const { latitude, longitude } of coordinates) {
    const text = `${latitude.toFixed(5)},${longitude.toFixed(5)};`;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193);
    }
  }
  return `${(hash >>> 0).toString(16)}-${coordinates.length}`;
}
