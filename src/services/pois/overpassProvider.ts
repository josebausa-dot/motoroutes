import { getNearbyPois, getPoisAlongRoute } from '../poiService';
import type { PoiProvider } from './poiProvider';

/** OpenStreetMap through Overpass (`poiService.ts`): every category, mountain passes included. */
export function createOverpassProvider(): PoiProvider {
  return {
    id: 'overpass',
    name: 'Overpass',
    supports: () => true,
    searchNearby: (center, type, signal) => getNearbyPois(center, type, signal),
    searchAlongRoute: (routeCoordinates, type, signal) => getPoisAlongRoute(routeCoordinates, type, signal),
  };
}
