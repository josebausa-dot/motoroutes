import { Platform } from 'react-native';
import type { Coordinate } from '../types/route';
import { locateOnRoute, measureRoute, routeQueryChunks } from '../utils/routeGeometry';

export type PoiType = 'passes' | 'viewpoints' | 'fuel';

/** Services that can supply points of interest. */
export type PoiSource = 'geoapify' | 'overpass';

export interface Poi {
  id: string;
  type: PoiType;
  name: string;
  coordinate: Coordinate;
  /** Who supplied it, for the credit on screen ("Powered by Geoapify"). */
  source: PoiSource;
  /** Town or city, when the service knows it ("Collado Villalba"). */
  locality?: string;
}

/** A place found along a planned route, with the route kilometre where it falls. */
export interface RoutePoi extends Poi {
  alongKm: number;
  /** How far it is from the road, in metres (searches saved before this have none). */
  offRouteMeters?: number;
}

/**
 * No server could be reached at all (no coverage): the requests failed at once,
 * without an answer. Callers can wait for the connection instead of giving up.
 */
export class PoiOfflineError extends Error {
  constructor(options?: { cause?: unknown }) {
    super('Sin conexión: no se pudieron cargar los puntos de interés.', options);
    this.name = 'PoiOfflineError';
  }
}

/** fetch itself failed: there was no answer from the server. */
class UnreachableError extends Error {}

/** The server answered with an HTTP error. */
class OverpassHttpError extends Error {
  constructor(readonly status: number) {
    super(`No se pudieron cargar los puntos de interés (${status}).`);
  }
}

/**
 * The server is overloaded rather than the phone offline: it did not answer in
 * time, sent an HTML page instead of JSON, or stopped the query half way.
 */
class OverpassBusyError extends Error {
  constructor(reason: string, readonly status?: number) {
    super(reason);
  }
}

/** Our wait ran out: the server took the request but did not answer in time. */
class OverpassTimeoutError extends OverpassBusyError {
  constructor() {
    super('La búsqueda de puntos de interés agotó el tiempo de espera.');
  }
}

/** Overpass answers 429 (too many requests) or 504 (no free slot) when it is overloaded. */
function isBusy(error: unknown): boolean {
  return error instanceof OverpassBusyError ||
    (error instanceof OverpassHttpError && (error.status === 429 || error.status === 504));
}

/** Before the one retry: long enough for a 429 to clear, short enough to wait on screen. */
export const OVERPASS_RETRY_DELAY_MS = 3000;

export const POI_BUSY_MESSAGE = 'El servidor de mapas está saturado; inténtalo en un momento.';
/** Overpass asks clients to say who they are; no user data goes in it. */
const USER_AGENT = `MotoRoutes/1.0 (${Platform.OS === 'ios' ? 'iOS' : 'Android'})`;

const poiTags: Record<PoiType, { key: string; value: string; fallback: string }> = {
  passes: { key: 'mountain_pass', value: 'yes', fallback: 'Puerto sin nombre' },
  viewpoints: { key: 'tourism', value: 'viewpoint', fallback: 'Mirador sin nombre' },
  fuel: { key: 'amenity', value: 'fuel', fallback: 'Gasolinera sin nombre' },
};

/** Main server, then the backup (private.coffee, formerly kumi.systems). */
export const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

export function abortError(): Error {
  const error = new Error('Búsqueda de puntos de interés cancelada.');
  error.name = 'AbortError';
  return error;
}

/**
 * As a backup for another service, Overpass gets a short wait and no second
 * round: it is often overloaded, and the rider has already waited once.
 */
export interface OverpassOptions {
  quick?: boolean;
}

const QUICK_NEARBY_TIMEOUT_MS = 6000;
const QUICK_ROUTE_TIMEOUT_MS = 10_000;

/** Loads up to 30 OSM places of one category within 12 km of the supplied position. */
export async function getNearbyPois(
  position: Coordinate,
  type: PoiType,
  signal?: AbortSignal,
  options: OverpassOptions = {},
): Promise<Poi[]> {
  if (!Number.isFinite(position.latitude) || Math.abs(position.latitude) > 90 ||
      !Number.isFinite(position.longitude) || Math.abs(position.longitude) > 180) {
    throw new Error('El centro del mapa no es válido para buscar puntos de interés.');
  }
  const tag = poiTags[type];
  const timeoutMs = options.quick ? QUICK_NEARBY_TIMEOUT_MS : NEARBY_CLIENT_TIMEOUT_MS;
  const query = `[out:json][timeout:${Math.floor(timeoutMs / 1000) - 2}];nwr(around:12000,${position.latitude},${position.longitude})["${tag.key}"="${tag.value}"];out center 30;`;
  return queryOverpass(query, type, timeoutMs, signal, options.quick ? 1 : 2);
}

/** Around the map: 20 s here, a little less on the server so it can answer before we give up. */
export const NEARBY_CLIENT_TIMEOUT_MS = 20_000;

/** Around the simplified line, as the plan asks: 800 m. */
const ROUTE_SEARCH_METERS = 800;
/** A line query is heavier than one around a point: more time on the server and here. */
const ROUTE_SERVER_TIMEOUT_SECONDS = 25;
const ROUTE_CLIENT_TIMEOUT_MS = 30_000;

/**
 * Places of one category within 800 m of a planned route, sorted by the route
 * kilometre where they fall. Long or twisty routes go in several queries, one
 * after another so Overpass is not asked for several at once.
 */
export async function getPoisAlongRoute(
  routeCoordinates: Coordinate[],
  type: PoiType,
  signal?: AbortSignal,
  options: OverpassOptions = {},
): Promise<RoutePoi[]> {
  if (routeCoordinates.length < 2 || !routeCoordinates.every(isValidCoordinate)) {
    throw new Error('La ruta no es válida para buscar puntos de interés.');
  }
  const tag = poiTags[type];
  const timeoutMs = options.quick ? QUICK_ROUTE_TIMEOUT_MS : ROUTE_CLIENT_TIMEOUT_MS;
  const serverSeconds = options.quick ? Math.floor(QUICK_ROUTE_TIMEOUT_MS / 1000) - 2 : ROUTE_SERVER_TIMEOUT_SECONDS;
  const found = new Map<string, Poi>();
  for (const line of routeQueryChunks(routeCoordinates)) {
    const around = line.map((point) => `${point.latitude.toFixed(5)},${point.longitude.toFixed(5)}`).join(',');
    const query = `[out:json][timeout:${serverSeconds}];nwr(around:${ROUTE_SEARCH_METERS},${around})["${tag.key}"="${tag.value}"];out center 200;`;
    // Neighbouring pieces overlap, so the same place can come twice.
    for (const poi of await queryOverpass(query, type, timeoutMs, signal, options.quick ? 1 : 2)) found.set(poi.id, poi);
  }
  return placeAlongRoute(routeCoordinates, [...found.values()]);
}

/**
 * Gives each place the route kilometre where it falls, always measured on the
 * full route (never on a simplified line), sorted. With `withinMeters`, places
 * farther than that from the real road are left out.
 */
export function placeAlongRoute(routeCoordinates: Coordinate[], pois: Poi[], withinMeters?: number): RoutePoi[] {
  const route = measureRoute(routeCoordinates);
  const placed: RoutePoi[] = [];
  for (const poi of pois) {
    const location = locateOnRoute(route, poi.coordinate);
    if (withinMeters !== undefined && (!location || location.offsetMeters > withinMeters)) continue;
    placed.push({
      ...poi,
      alongKm: (location?.alongMeters ?? 0) / 1000,
      ...(location ? { offRouteMeters: Math.round(location.offsetMeters) } : {}),
    });
  }
  return placed.sort((first, second) => first.alongKm - second.alongKm);
}

export function isValidCoordinate(point: Coordinate): boolean {
  return Number.isFinite(point.latitude) && Math.abs(point.latitude) <= 90 &&
    Number.isFinite(point.longitude) && Math.abs(point.longitude) <= 180;
}

/**
 * Tries each Overpass server in turn and, if both fail, once more after a short
 * wait. No retry when there is no coverage (the caller decides) or when both
 * already used up their whole wait: that would keep the rider waiting too long.
 */
async function queryOverpass(query: string, type: PoiType, timeoutMs: number, signal: AbortSignal | undefined, rounds: number): Promise<Poi[]> {
  let errors: unknown[] = [];
  for (let attempt = 0; attempt < rounds; attempt += 1) {
    if (attempt > 0) {
      const offline = errors.every((error) => error instanceof UnreachableError);
      const timedOut = errors.every((error) => error instanceof OverpassTimeoutError);
      if (offline || timedOut) break;
      await wait(OVERPASS_RETRY_DELAY_MS, signal);
    }
    if (signal?.aborted) throw abortError();
    errors = [];
    for (const endpoint of OVERPASS_ENDPOINTS) {
      try {
        return await requestPois(endpoint, query, type, timeoutMs, signal);
      } catch (error) {
        if (signal?.aborted) throw abortError();
        logFailure(endpoint, error);
        errors.push(error);
      }
    }
  }
  if (errors.every((error) => error instanceof UnreachableError)) {
    throw new PoiOfflineError({ cause: errors.at(-1) });
  }
  // Busy (or one busy and the other unreachable): the connection is fine, the server is not.
  if (errors.some(isBusy) && errors.every((error) => isBusy(error) || error instanceof UnreachableError)) {
    throw new Error(POI_BUSY_MESSAGE, { cause: errors.at(-1) });
  }
  throw new Error('No se pudieron cargar los puntos de interés. Comprueba tu conexión y reinténtalo.', { cause: errors.at(-1) });
}

/**
 * Development only: which server failed, its HTTP code and why, for the Expo
 * terminal. console.log, not warn, so no warning box covers the app. Never the
 * query: it carries coordinates.
 */
export function wait(milliseconds: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', cancel);
      resolve();
    }, milliseconds);
    function cancel() {
      clearTimeout(timer);
      reject(abortError());
    }
    signal?.addEventListener('abort', cancel, { once: true });
  });
}

function logFailure(endpoint: string, error: unknown): void {
  if (!__DEV__) return;
  const status = error instanceof OverpassHttpError || (error instanceof OverpassBusyError && error.status !== undefined)
    ? error.status
    : 'sin respuesta HTTP';
  const reason = error instanceof Error ? error.message : String(error);
  const cause = error instanceof Error && error.cause instanceof Error ? ` (${error.cause.message})` : '';
  console.log(`[Overpass] ${endpoint} · ${status} · ${reason}${cause}`);
}

async function requestPois(endpoint: string, query: string, type: PoiType, timeoutMs: number, signal?: AbortSignal): Promise<Poi[]> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let rejectCancellation: (error: Error) => void = () => {};
  const interrupted = new Promise<never>((_, reject) => {
    rejectCancellation = reject;
    timer = setTimeout(() => {
      controller.abort();
      reject(new OverpassTimeoutError());
    }, timeoutMs);
  });
  const cancel = () => {
    controller.abort();
    rejectCancellation(abortError());
  };
  signal?.addEventListener('abort', cancel);
  if (signal?.aborted) cancel();
  try {
    return await Promise.race([fetchAndParsePois(endpoint, query, type, controller.signal), interrupted]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

async function fetchAndParsePois(endpoint: string, query: string, type: PoiType, signal: AbortSignal): Promise<Poi[]> {
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': USER_AGENT },
      body: `data=${encodeURIComponent(query)}`,
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new UnreachableError('Sin respuesta del servidor de puntos de interés.', { cause: error });
  }
  if (!response.ok) {
    throw new OverpassHttpError(response.status);
  }
  const text = await response.text();
  // An overloaded server (or one in front of it) answers with a web page.
  if (text.trimStart().startsWith('<')) {
    throw new OverpassBusyError('El servidor de puntos de interés devolvió una página HTML en vez de datos.', response.status);
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw new Error('La respuesta de puntos de interés no es válida.', { cause: error });
  }
  if (typeof data !== 'object' || data === null || !('elements' in data) || !Array.isArray(data.elements)) {
    throw new Error('La respuesta de puntos de interés no es válida.');
  }
  // Overpass sends a "remark" when it had to stop the query (out of time or memory).
  if ('remark' in data && typeof data.remark === 'string') {
    throw new OverpassBusyError('OpenStreetMap no pudo completar la búsqueda de puntos de interés.', response.status);
  }
  const pois: Poi[] = [];
  for (const element of data.elements) {
    if (typeof element !== 'object' || element === null) {
      throw new Error('La respuesta de puntos de interés no es válida.');
    }
    const item = element as Record<string, unknown>;
    if ((item.type !== 'node' && item.type !== 'way' && item.type !== 'relation') ||
        typeof item.id !== 'number' || !Number.isSafeInteger(item.id) ||
        typeof item.tags !== 'object' || item.tags === null) {
      throw new Error('La respuesta de puntos de interés no es válida.');
    }
    const tags = item.tags as Record<string, unknown>;
    const center = typeof item.center === 'object' && item.center !== null ? item.center as Record<string, unknown> : undefined;
    const lat = typeof item.lat === 'number' ? item.lat : center?.lat;
    const lon = typeof item.lon === 'number' ? item.lon : center?.lon;
    if (lat === undefined || lon === undefined) continue;
    if (typeof lat !== 'number' || !Number.isFinite(lat) || Math.abs(lat) > 90 ||
        typeof lon !== 'number' || !Number.isFinite(lon) || Math.abs(lon) > 180) {
      throw new Error('La respuesta de puntos de interés contiene coordenadas no válidas.');
    }
    const tag = poiTags[type];
    if (tags[tag.key] !== tag.value) {
      throw new Error('La respuesta contiene puntos de interés de otra categoría.');
    }
    const locality = textTag(tags['addr:city']);
    pois.push({
      id: `${item.type}-${item.id}-${type}`,
      type,
      // "Repsol" says more than "Estación de servicio km 12".
      name: textTag(tags.brand) ?? textTag(tags.name) ?? tag.fallback,
      coordinate: { latitude: lat, longitude: lon },
      source: 'overpass',
      ...(locality ? { locality } : {}),
    });
  }
  return pois;
}

function textTag(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
