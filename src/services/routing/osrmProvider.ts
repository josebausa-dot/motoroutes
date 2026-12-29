import type { Coordinate, RouteStyle } from '../../types/route';
import type { RoutingProvider, StyledRoutingResult } from './routingProvider';

/** Public demo server of the OSRM project: no key, no guarantees, not for production. */
export const OSRM_DEMO_BASE_URL = 'https://router.project-osrm.org';
export const OSRM_ATTRIBUTION = '© Colaboradores de OpenStreetMap · Rutas: OSRM';

interface ParsedRoute extends StyledRoutingResult {
  firstLegStepCount: number;
}

function isCoordinate(latitude: unknown, longitude: unknown): boolean {
  return (
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    typeof longitude === 'number' &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180
  );
}

function isGeoJsonPosition(value: unknown): value is [number, number, ...unknown[]] {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    isCoordinate(value[1], value[0])
  );
}

/** OSRM routing: the provider the app has used so far. */
export function createOsrmProvider(baseUrl: string = OSRM_DEMO_BASE_URL): RoutingProvider {
  return {
    id: 'osrm',
    attribution: OSRM_ATTRIBUTION,
    calculateRoute: (waypoints, style, signal) =>
      calculateOsrmRoute(baseUrl, waypoints, signal, style),
  };
}

/** Calculates a road route through the given waypoints with an OSRM server. */
async function calculateOsrmRoute(
  baseUrl: string,
  waypoints: Coordinate[],
  signal?: AbortSignal,
  style: RouteStyle = 'direct',
): Promise<StyledRoutingResult> {
  if (
    waypoints.length < 2 ||
    !waypoints.every(({ latitude, longitude }) =>
      isCoordinate(latitude, longitude),
    )
  ) {
    throw new Error('Selecciona al menos dos puntos válidos en el mapa.');
  }

  const coordinates = waypoints
    .map(({ latitude, longitude }) => `${longitude},${latitude}`)
    .join(';');
  let response: Response;
  try {
    response = await fetch(
      `${baseUrl}/route/v1/driving/${coordinates}?overview=full&geometries=geojson&alternatives=true&steps=true`,
      { signal },
    );
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }
    throw new Error('No se pudo conectar con el servicio de rutas. Comprueba tu conexión.', {
      cause: error,
    });
  }

  if (!response.ok) {
    throw new Error(`El servicio de rutas no está disponible (${response.status}).`);
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch (error) {
    throw new Error('El servicio de rutas devolvió una respuesta no válida.', {
      cause: error,
    });
  }
  if (typeof data !== 'object' || data === null) {
    throw new Error('El servicio de rutas devolvió una respuesta no válida.');
  }

  const result = data as Record<string, unknown>;
  if (result.code !== 'Ok') {
    throw new Error('No se encontró una ruta por carretera entre los puntos.');
  }

  if (!Array.isArray(result.routes) || result.routes.length === 0) {
    throw new Error('El servicio de rutas devolvió una ruta no válida.');
  }
  const routes = style === 'direct' ? [result.routes[0]] : result.routes;
  const parsedRoutes = routes.map(parseRoute);
  if (style === 'direct') return parsedRoutes[0];
  if (parsedRoutes.length === 1) {
    if (style === 'balanced') {
      const detour = createDetour(waypoints);
      if (detour) {
        try {
          const alternative = await calculateOsrmRoute(baseUrl, detour, signal, 'direct');
          const extraDistance = alternative.distanceKm - parsedRoutes[0].distanceKm;
          if (extraDistance >= 0.01 && extraDistance <= Math.min(3, Math.max(0.5, parsedRoutes[0].distanceKm * 0.1))) {
            return { ...alternative, notice: 'Ruta con un desvío aproximado; revisa el recorrido.' };
          }
          return {
            ...parsedRoutes[0],
            notice: 'No se encontró un desvío pequeño adecuado; se muestra la ruta directa.',
          };
        } catch (error) {
          if (signal?.aborted) throw error;
          const reason = error instanceof Error ? error.message : 'Error desconocido.';
          return { ...parsedRoutes[0], notice: `No se pudo calcular el desvío: ${reason} Se muestra la ruta directa.` };
        }
      }
    }
    return parsedRoutes[0];
  }
  if (style === 'balanced') {
    return {
      ...parsedRoutes[Math.min(2, parsedRoutes.length - 1)],
    };
  }
  return parsedRoutes.reduce((mostSteps, candidate) =>
    candidate.firstLegStepCount > mostSteps.firstLegStepCount ? candidate : mostSteps,
  );
}

function createDetour(waypoints: Coordinate[]): Coordinate[] | null {
  const [start, next] = waypoints;
  const longitudeDelta = ((next.longitude - start.longitude + 540) % 360) - 180;
  const latitudeDelta = next.latitude - start.latitude;
  const middleLatitude = (start.latitude + next.latitude) / 2;
  const longitudeScale = Math.max(0.1, Math.cos(middleLatitude * Math.PI / 180));
  const x = longitudeDelta * longitudeScale;
  const length = Math.hypot(x, latitudeDelta);
  if (length < 0.00001) return null;
  const offset = Math.min(0.005, Math.max(0.001, length * 0.1));
  const latitude = middleLatitude + x / length * offset;
  const longitude = ((start.longitude + longitudeDelta / 2 - latitudeDelta / length * offset / longitudeScale + 540) % 360) - 180;
  if (!isCoordinate(latitude, longitude)) return null;
  return [start, { latitude, longitude }, ...waypoints.slice(1)];
}

function parseRoute(route: unknown): ParsedRoute {
  if (typeof route !== 'object' || route === null) {
    throw new Error('El servicio de rutas devolvió una ruta no válida.');
  }

  const { distance, duration, geometry, legs } = route as Record<string, unknown>;
  if (
    typeof distance !== 'number' ||
    !Number.isFinite(distance) ||
    distance < 0 ||
    typeof duration !== 'number' ||
    !Number.isFinite(duration) ||
    duration < 0 ||
    typeof geometry !== 'object' ||
    geometry === null
  ) {
    throw new Error('El servicio de rutas devolvió una ruta no válida.');
  }

  const line = geometry as Record<string, unknown>;
  const positions: unknown = line.coordinates;
  if (
    line.type !== 'LineString' ||
    !Array.isArray(positions) ||
    positions.length < 2 ||
    !positions.every(isGeoJsonPosition)
  ) {
    throw new Error('El servicio de rutas devolvió una geometría no válida.');
  }

  if (!Array.isArray(legs) || legs.length === 0) {
    throw new Error('El servicio de rutas no devolvió los pasos de la ruta.');
  }
  let turnCount = 0;
  let firstLegStepCount = 0;
  for (const [index, leg] of legs.entries()) {
    if (typeof leg !== 'object' || leg === null || !('steps' in leg) || !Array.isArray(leg.steps) || leg.steps.length === 0) {
      throw new Error('El servicio de rutas no devolvió los pasos de la ruta.');
    }
    if (index === 0) firstLegStepCount = leg.steps.length;
    for (const step of leg.steps) {
      if (typeof step !== 'object' || step === null || typeof step.maneuver !== 'object' || step.maneuver === null ||
          typeof step.maneuver.type !== 'string' ||
          (step.maneuver.modifier !== undefined && typeof step.maneuver.modifier !== 'string')) {
        throw new Error('El servicio de rutas devolvió pasos no válidos.');
      }
      const { type, modifier } = step.maneuver;
      if (type !== 'depart' && type !== 'arrive' &&
          ((typeof modifier === 'string' && modifier !== 'straight') || (type === 'turn' && modifier === undefined))) {
        turnCount++;
      }
    }
  }
  return {
    routeCoordinates: positions.map(([longitude, latitude]) => ({
      latitude,
      longitude,
    })),
    distanceKm: distance / 1000,
    estimatedMinutes: duration / 60,
    turnCount,
    firstLegStepCount,
  };
}
