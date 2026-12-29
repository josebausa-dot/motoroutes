import { routeQueryChunks } from '../../utils/routeGeometry';
import { abortError, isValidCoordinate, placeAlongRoute, type Poi, type PoiType } from '../poiService';
import { PoiProviderError, type PoiProvider } from './poiProvider';

export const GEOAPIFY_PLACES_URL = 'https://api.geoapify.com/v2/places';

/**
 * Geoapify Places categories. It has none for mountain passes
 * (natural.mountain.peak are summits), so those stay on Overpass.
 */
const categories: Partial<Record<PoiType, { key: string; fallback: string }>> = {
  fuel: { key: 'service.vehicle.fuel', fallback: 'Gasolinera sin nombre' },
  viewpoints: { key: 'tourism.attraction.viewpoint', fallback: 'Mirador sin nombre' },
};

/** Same area as Overpass around the map centre. */
const NEARBY_RADIUS_METERS = 12_000;
const NEARBY_LIMIT = 30;
const NEARBY_TIMEOUT_MS = 10_000;

/** What the app shows: within 800 m of the real road. */
const ROUTE_WITHIN_METERS = 800;
/**
 * Geoapify searches around the simplified line, which strays up to 200 m from
 * the road; 1000 m around it covers 800 m around the road on both sides.
 * The phone then keeps only what is within 800 m of the full route.
 */
const ROUTE_BUFFER_METERS = 1000;
/** Each request is one simplified piece of route: far below Geoapify's 10,000 points. */
const ROUTE_CHUNK = { maxPoints: 1000, maxKm: 400 };
/** Geoapify's maximum per page; a full page means there may be more. */
const ROUTE_PAGE_LIMIT = 500;
const ROUTE_MAX_PAGES = 3;
const ROUTE_TIMEOUT_MS = 20_000;

type RequestBody = Record<string, unknown>;

export function createGeoapifyProvider(apiKey: string): PoiProvider {
  return {
    id: 'geoapify',
    name: 'Geoapify',
    supports: (type) => categories[type] !== undefined,

    async searchNearby(center, type, signal) {
      const category = categoryFor(type);
      if (!isValidCoordinate(center)) {
        throw new Error('El centro del mapa no es válido para buscar puntos de interés.');
      }
      const point = { lon: center.longitude, lat: center.latitude };
      return requestPlaces(apiKey, {
        categories: [category.key],
        filter: { type: 'circle', ...point, radius: NEARBY_RADIUS_METERS },
        bias: { type: 'proximity', ...point },
        limit: NEARBY_LIMIT,
        lang: 'es',
      }, type, NEARBY_TIMEOUT_MS, signal);
    },

    async searchAlongRoute(routeCoordinates, type, signal) {
      const category = categoryFor(type);
      if (routeCoordinates.length < 2 || !routeCoordinates.every(isValidCoordinate)) {
        throw new Error('La ruta no es válida para buscar puntos de interés.');
      }
      const found = new Map<string, Poi>();
      // One request at a time: the free plan allows 5 per second.
      for (const line of routeQueryChunks(routeCoordinates, ROUTE_CHUNK)) {
        const filter = {
          type: 'polyline',
          geometry: {
            type: 'LineString',
            coordinates: line.map((point) => [round(point.longitude), round(point.latitude)]),
          },
          buffer: ROUTE_BUFFER_METERS,
        };
        for (let page = 0; page < ROUTE_MAX_PAGES; page += 1) {
          const pois = await requestPlaces(apiKey, {
            categories: [category.key],
            filter,
            limit: ROUTE_PAGE_LIMIT,
            offset: page * ROUTE_PAGE_LIMIT,
            lang: 'es',
          }, type, ROUTE_TIMEOUT_MS, signal);
          // Neighbouring pieces overlap, so the same place can come twice.
          for (const poi of pois) found.set(poi.id, poi);
          if (pois.length < ROUTE_PAGE_LIMIT) break;
        }
      }
      return placeAlongRoute(routeCoordinates, [...found.values()], ROUTE_WITHIN_METERS);
    },
  };
}

function categoryFor(type: PoiType): { key: string; fallback: string } {
  const category = categories[type];
  if (!category) throw new PoiProviderError(`Geoapify no tiene la categoría «${type}».`);
  return category;
}

/** Five decimals are about a metre: enough, and a smaller request. */
function round(value: number): number {
  return Math.round(value * 1e5) / 1e5;
}

/**
 * One POST to Geoapify Places with a time limit. The key goes in a header, not
 * in the address, and any failure becomes a PoiProviderError so the caller can
 * try Overpass instead; only the rider's own cancellation passes through.
 */
async function requestPlaces(
  apiKey: string,
  body: RequestBody,
  type: PoiType,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<Poi[]> {
  if (signal?.aborted) throw abortError();
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const cancel = () => controller.abort();
  signal?.addEventListener('abort', cancel);
  try {
    let response: Response;
    try {
      response = await fetch(GEOAPIFY_PLACES_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (error) {
      if (signal?.aborted) throw abortError();
      throw new PoiProviderError(
        timedOut ? 'Geoapify no respondió a tiempo.' : 'Sin respuesta de Geoapify.',
        undefined,
        { cause: error },
      );
    }
    if (!response.ok) {
      // 401: bad key; 429: quota used up or too many requests per second.
      throw new PoiProviderError(`Geoapify respondió con un error (${response.status}).`, response.status);
    }
    let data: unknown;
    try {
      data = await response.json();
    } catch (error) {
      if (signal?.aborted) throw abortError();
      throw new PoiProviderError('La respuesta de Geoapify no es válida.', response.status, { cause: error });
    }
    return parsePlaces(data, type);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

/** Reads a GeoJSON FeatureCollection of places; anything unexpected is an error. */
export function parsePlaces(data: unknown, type: PoiType): Poi[] {
  const category = categoryFor(type);
  if (!isRecord(data) || data.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
    throw new PoiProviderError('La respuesta de Geoapify no es válida.');
  }
  const pois: Poi[] = [];
  for (const feature of data.features) {
    if (!isRecord(feature) || !isRecord(feature.properties) || !isRecord(feature.geometry)) {
      throw new PoiProviderError('La respuesta de Geoapify no es válida.');
    }
    const properties = feature.properties;
    const coordinates = feature.geometry.coordinates;
    if (feature.geometry.type !== 'Point' || !Array.isArray(coordinates) || typeof properties.place_id !== 'string' || !properties.place_id) {
      throw new PoiProviderError('La respuesta de Geoapify no es válida.');
    }
    const [longitude, latitude] = coordinates as unknown[];
    if (typeof latitude !== 'number' || typeof longitude !== 'number' ||
        !isValidCoordinate({ latitude, longitude })) {
      throw new PoiProviderError('La respuesta de Geoapify contiene coordenadas no válidas.');
    }
    if (!Array.isArray(properties.categories) || !properties.categories.includes(category.key)) {
      throw new PoiProviderError('La respuesta de Geoapify contiene lugares de otra categoría.');
    }
    const locality = text(properties.city) ?? text(properties.village) ?? text(properties.town);
    pois.push({
      id: `geoapify-${properties.place_id}-${type}`,
      type,
      // "Repsol" says more than "Estación de servicio km 12".
      name: text(properties.brand) ?? text(properties.name) ?? category.fallback,
      coordinate: { latitude, longitude },
      source: 'geoapify',
      ...(locality ? { locality } : {}),
    });
  }
  return pois;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
