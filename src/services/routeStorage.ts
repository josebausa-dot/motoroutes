import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Coordinate, PlannedRoute, RecordedRoute, RoutePoint } from '../types/route';

const PLANNED_ROUTES_STORAGE_KEY = '@moto-routes/planned-routes';
let plannedRoutesWriteQueue: Promise<void> = Promise.resolve();

function isCoordinate(value: unknown): value is Coordinate {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const point = value as Record<string, unknown>;
  return (
    typeof point.latitude === 'number' &&
    Number.isFinite(point.latitude) &&
    point.latitude >= -90 &&
    point.latitude <= 90 &&
    typeof point.longitude === 'number' &&
    Number.isFinite(point.longitude) &&
    point.longitude >= -180 &&
    point.longitude <= 180
  );
}

function isPlannedRoute(value: unknown): value is PlannedRoute {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const route = value as Record<string, unknown>;
  return (
    typeof route.id === 'string' && route.id.trim().length > 0 &&
    typeof route.name === 'string' && route.name.trim().length > 0 &&
    Array.isArray(route.waypoints) &&
    route.waypoints.length >= 2 &&
    route.waypoints.every(isCoordinate) &&
    Array.isArray(route.routeCoordinates) &&
    route.routeCoordinates.length >= 2 &&
    route.routeCoordinates.every(isCoordinate) &&
    typeof route.distanceKm === 'number' &&
    Number.isFinite(route.distanceKm) && route.distanceKm >= 0 &&
    typeof route.estimatedMinutes === 'number' &&
    Number.isFinite(route.estimatedMinutes) && route.estimatedMinutes >= 0 &&
    (route.routeStyle === undefined || route.routeStyle === 'direct' ||
      route.routeStyle === 'balanced' || route.routeStyle === 'curvy') &&
    typeof route.createdAt === 'string' &&
    Number.isFinite(Date.parse(route.createdAt))
  );
}

function isRoutePoint(value: unknown): value is RoutePoint {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const point = value as Record<string, unknown>;
  return (
    typeof point.latitude === 'number' &&
    Number.isFinite(point.latitude) &&
    typeof point.longitude === 'number' &&
    Number.isFinite(point.longitude) &&
    typeof point.timestamp === 'number' &&
    Number.isFinite(point.timestamp) &&
    typeof point.speed === 'number' &&
    Number.isFinite(point.speed) &&
    (point.altitude === undefined ||
      (typeof point.altitude === 'number' && Number.isFinite(point.altitude))) &&
    (point.leanDeg === undefined ||
      (typeof point.leanDeg === 'number' && Number.isFinite(point.leanDeg) && Math.abs(point.leanDeg) <= 90))
  );
}

export function isRecordedRoute(value: unknown): value is RecordedRoute {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const route = value as Record<string, unknown>;
  return (
    typeof route.id === 'string' &&
    typeof route.name === 'string' &&
    Array.isArray(route.points) &&
    route.points.length > 0 &&
    route.points.every(isRoutePoint) &&
    typeof route.distanceKm === 'number' &&
    Number.isFinite(route.distanceKm) &&
    typeof route.durationSeconds === 'number' &&
    Number.isFinite(route.durationSeconds) &&
    (route.maxSpeedKmh === undefined ||
      (typeof route.maxSpeedKmh === 'number' &&
        Number.isFinite(route.maxSpeedKmh) && route.maxSpeedKmh >= 0)) &&
    (route.motorcycleId === undefined ||
      (typeof route.motorcycleId === 'string' && route.motorcycleId.length > 0)) &&
    typeof route.date === 'string' &&
    Number.isFinite(Date.parse(route.date))
  );
}

/** Loads planned routes separately from recorded rides, rejecting invalid data. */
export async function getPlannedRoutes(): Promise<PlannedRoute[]> {
  const storedRoutes = await AsyncStorage.getItem(PLANNED_ROUTES_STORAGE_KEY);
  if (storedRoutes === null) {
    return [];
  }
  let parsedRoutes: unknown;
  try {
    parsedRoutes = JSON.parse(storedRoutes);
  } catch (error) {
    throw new Error('Las rutas planificadas guardadas no son válidas.', { cause: error });
  }
  if (!Array.isArray(parsedRoutes) || !parsedRoutes.every(isPlannedRoute)) {
    throw new Error('Las rutas planificadas contienen datos no válidos.');
  }
  return parsedRoutes;
}

function updatePlannedRoutes(
  update: (routes: PlannedRoute[]) => PlannedRoute[],
): Promise<void> {
  const operation = plannedRoutesWriteQueue.then(async () => {
    const routes = await getPlannedRoutes();
    await AsyncStorage.setItem(PLANNED_ROUTES_STORAGE_KEY, JSON.stringify(update(routes)));
  });
  plannedRoutesWriteQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

/** Saves a planned route locally, replacing a route with the same ID. */
export async function savePlannedRoute(route: PlannedRoute): Promise<void> {
  if (!isPlannedRoute(route)) {
    throw new Error('La ruta planificada no contiene datos válidos.');
  }
  await updatePlannedRoutes((routes) => [
    route,
    ...routes.filter((savedRoute) => savedRoute.id !== route.id),
  ]);
}

/** Removes a planned route from local storage by ID. */
export async function deletePlannedRoute(routeId: string): Promise<void> {
  await updatePlannedRoutes((routes) => routes.filter((route) => route.id !== routeId));
}
