import type { RoadHazard, RoadHazardType } from '../types/roadHazard';
import type { Coordinate } from '../types/route';
import { calculateDistanceMeters } from './geo';

export const HAZARD_RADIUS_METERS = 500;
export const EXAMPLE_HAZARD_PREFIX = 'example-hazard-';

export const hazardTitles: Record<RoadHazardType, string> = {
  radar: 'Radar',
  gravel: 'Gravilla/Aceite',
  roadwork: 'Obras',
  police: 'Control',
};

export function createExampleHazards(location: Coordinate): RoadHazard[] {
  const direction = location.latitude > 89.996 ? -1 : 1;
  const createdAt = new Date().toISOString();
  return (['radar', 'gravel', 'roadwork'] as const).map((type, index) => ({
    id: `${EXAMPLE_HAZARD_PREFIX}${type}`,
    type,
    title: `Ejemplo: ${hazardTitles[type]}`,
    latitude: location.latitude + direction * (index + 1) * 0.001,
    longitude: location.longitude,
    createdAt,
  }));
}

export function getNearbyHazards(hazards: RoadHazard[], location: Coordinate | null) {
  if (!location) return [];
  return hazards
    .map((hazard) => ({ hazard, distance: calculateDistanceMeters(location, hazard) }))
    .filter(({ distance }) => distance < HAZARD_RADIUS_METERS)
    .sort((first, second) => first.distance - second.distance);
}
