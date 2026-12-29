import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Coordinate } from '../types/route';
import { routeGeometryKey } from '../utils/routeGeometry';
import { searchPoisAlongRoute } from './poiSearch';
import type { PoiType, RoutePoi } from './poiService';

const ROUTE_POIS_STORAGE_KEY = '@moto-routes/route-pois';
/** About ten routes with their three categories. */
const MAX_ENTRIES = 30;
/**
 * Petrol stations and viewpoints change little: a month-old search is still
 * good. Older ones are searched again, but kept in case that fails.
 */
export const ROUTE_POIS_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

interface RoutePoiEntry {
  routeKey: string;
  type: PoiType;
  /** ISO 8601 timestamp of the search. */
  savedAt: string;
  pois: RoutePoi[];
}

let writeQueue: Promise<void> = Promise.resolve();
/** Searches under way, so two screens asking for the same route share one query. */
const inFlight = new Map<string, Promise<RoutePoi[]>>();

function isPoiType(value: unknown): value is PoiType {
  return value === 'passes' || value === 'viewpoints' || value === 'fuel';
}

/** Searches saved before Geoapify have no `source`: they all came from Overpass. */
type StoredRoutePoi = Omit<RoutePoi, 'source'> & { source?: RoutePoi['source'] };

function isStoredRoutePoi(value: unknown): value is StoredRoutePoi {
  if (typeof value !== 'object' || value === null) return false;
  const poi = value as Record<string, unknown>;
  const coordinate = poi.coordinate as Record<string, unknown> | null | undefined;
  return (
    typeof poi.id === 'string' && poi.id.length > 0 &&
    (poi.source === undefined || poi.source === 'geoapify' || poi.source === 'overpass') &&
    (poi.locality === undefined || typeof poi.locality === 'string') &&
    (poi.offRouteMeters === undefined || (typeof poi.offRouteMeters === 'number' && Number.isFinite(poi.offRouteMeters) && poi.offRouteMeters >= 0)) &&
    isPoiType(poi.type) &&
    typeof poi.name === 'string' &&
    typeof poi.alongKm === 'number' && Number.isFinite(poi.alongKm) && poi.alongKm >= 0 &&
    typeof coordinate === 'object' && coordinate !== null &&
    typeof coordinate.latitude === 'number' && Number.isFinite(coordinate.latitude) && Math.abs(coordinate.latitude) <= 90 &&
    typeof coordinate.longitude === 'number' && Number.isFinite(coordinate.longitude) && Math.abs(coordinate.longitude) <= 180
  );
}

type StoredEntry = Omit<RoutePoiEntry, 'pois'> & { pois: StoredRoutePoi[] };

function isEntry(value: unknown): value is StoredEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.routeKey === 'string' &&
    isPoiType(entry.type) &&
    typeof entry.savedAt === 'string' && Number.isFinite(Date.parse(entry.savedAt)) &&
    Array.isArray(entry.pois) && entry.pois.every(isStoredRoutePoi)
  );
}

/** Stored searches; anything unreadable is ignored (it is only a cache). */
async function readEntries(): Promise<RoutePoiEntry[]> {
  const stored = await AsyncStorage.getItem(ROUTE_POIS_STORAGE_KEY);
  if (!stored) return [];
  try {
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isEntry).map((entry) => ({
      ...entry,
      pois: entry.pois.map((poi) => ({ ...poi, source: poi.source ?? 'overpass' })),
    }));
  } catch {
    return [];
  }
}

function isFresh(entry: RoutePoiEntry, now: number): boolean {
  const age = now - Date.parse(entry.savedAt);
  return age >= 0 && age <= ROUTE_POIS_MAX_AGE_MS;
}

/** What a previous search found along this route (and whether it is still fresh), or null. */
export async function readCachedRoutePois(
  routeKey: string,
  type: PoiType,
  now = Date.now(),
): Promise<{ pois: RoutePoi[]; fresh: boolean } | null> {
  const entry = (await readEntries()).find((item) => item.routeKey === routeKey && item.type === type);
  return entry ? { pois: entry.pois, fresh: isFresh(entry, now) } : null;
}

/** Keeps a search, newest first, up to MAX_ENTRIES (old ones too: see getRoutePois); one write at a time. */
export function storeRoutePois(routeKey: string, type: PoiType, pois: RoutePoi[], now = Date.now()): Promise<void> {
  const write = writeQueue.then(async () => {
    const others = (await readEntries()).filter((item) => !(item.routeKey === routeKey && item.type === type));
    const entries = [{ routeKey, type, savedAt: new Date(now).toISOString(), pois }, ...others].slice(0, MAX_ENTRIES);
    await AsyncStorage.setItem(ROUTE_POIS_STORAGE_KEY, JSON.stringify(entries));
  });
  writeQueue = write.catch(() => undefined);
  return write;
}

/**
 * Places of one category along a route: from the cache when the same route was
 * searched recently, otherwise from the POI service (and then cached). If that search
 * fails, an older result for the route is better than nothing. An identical
 * search already under way is shared instead of repeated.
 */
export function getRoutePois(routeCoordinates: Coordinate[], type: PoiType): Promise<RoutePoi[]> {
  const routeKey = routeGeometryKey(routeCoordinates);
  const id = `${routeKey}:${type}`;
  const running = inFlight.get(id);
  if (running) return running;
  const search = (async () => {
    const cached = await readCachedRoutePois(routeKey, type).catch(() => null);
    if (cached?.fresh) return cached.pois;
    let pois: RoutePoi[];
    try {
      pois = await searchPoisAlongRoute(routeCoordinates, type);
    } catch (error) {
      if (cached) return cached.pois;
      throw error;
    }
    // If saving fails, the next time just searches again.
    await storeRoutePois(routeKey, type, pois).catch(() => undefined);
    return pois;
  })().finally(() => inFlight.delete(id));
  inFlight.set(id, search);
  return search;
}
