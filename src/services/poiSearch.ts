import type { Coordinate } from '../types/route';
import {
  getNearbyPois,
  getPoisAlongRoute,
  POI_BUSY_MESSAGE,
  PoiOfflineError,
  type Poi,
  type PoiType,
  type RoutePoi,
} from './poiService';
import { createPoiProvider, readPoiConfig } from './pois/poiConfig';
import { createOverpassProvider } from './pois/overpassProvider';
import { PoiProviderError, type PoiProvider } from './pois/poiProvider';

/**
 * The provider for one category: the configured one when it has the category
 * (Geoapify: fuel and viewpoints), otherwise Overpass (mountain passes).
 */
export function poiProviderFor(type: PoiType): PoiProvider {
  const provider = createPoiProvider(readPoiConfig());
  return provider.supports(type) ? provider : createOverpassProvider();
}

/** Services that receive the map centre or the route for these categories, for the privacy notice. */
export function poiServiceNames(types: PoiType[]): string[] {
  return [...new Set(types.map((type) => poiProviderFor(type).name))];
}

/** Places of one category around a point (the map centre). */
export function searchNearbyPois(center: Coordinate, type: PoiType, signal?: AbortSignal): Promise<Poi[]> {
  return withFallback(
    type,
    (provider) => provider.searchNearby(center, type, signal),
    () => getNearbyPois(center, type, signal, { quick: true }),
    signal,
  );
}

/** Places of one category within 800 m of a route, with their route kilometre, sorted. */
export function searchPoisAlongRoute(routeCoordinates: Coordinate[], type: PoiType, signal?: AbortSignal): Promise<RoutePoi[]> {
  return withFallback(
    type,
    (provider) => provider.searchAlongRoute(routeCoordinates, type, signal),
    () => getPoisAlongRoute(routeCoordinates, type, signal, { quick: true }),
    signal,
  );
}

/**
 * Asks the main provider; if it cannot be used (quota, key, no answer), asks
 * Overpass with a short wait. If that fails too, the rider sees "saturado"
 * (or the offline error, so Salida can wait for coverage); route searches
 * then fall back to their cache, even an old one (routePoiStorage).
 */
async function withFallback<T>(
  type: PoiType,
  search: (provider: PoiProvider) => Promise<T>,
  backup: () => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  const provider = poiProviderFor(type);
  try {
    return await search(provider);
  } catch (error) {
    if (provider.id === 'overpass' || !(error instanceof PoiProviderError) || signal?.aborted) throw error;
    logFallback(error);
  }
  try {
    return await backup();
  } catch (error) {
    if (signal?.aborted || error instanceof PoiOfflineError) throw error;
    throw new Error(POI_BUSY_MESSAGE, { cause: error });
  }
}

/** Development only, for the Expo terminal: why Geoapify was skipped. Never the request (it has coordinates). */
function logFallback(error: PoiProviderError): void {
  if (!__DEV__) return;
  console.log(`[Geoapify] ${error.status ?? 'sin respuesta HTTP'} · ${error.message} · se usa Overpass`);
}
