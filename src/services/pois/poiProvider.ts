import type { Coordinate } from '../../types/route';
import type { Poi, PoiSource, PoiType, RoutePoi } from '../poiService';

/**
 * A points-of-interest service. The rest of the app goes through
 * `poiSearch.ts`, which picks the provider for each category and falls back to
 * Overpass, so changing service means writing a new implementation and
 * changing the config.
 */
export interface PoiProvider {
  readonly id: PoiSource;
  /** Name shown in the privacy notice: "Centro del mapa enviado a Geoapify". */
  readonly name: string;
  /** Categories it can search; the others go to Overpass. */
  supports(type: PoiType): boolean;
  searchNearby(center: Coordinate, type: PoiType, signal?: AbortSignal): Promise<Poi[]>;
  /** Places within 800 m of the route, with their route kilometre, sorted. */
  searchAlongRoute(routeCoordinates: Coordinate[], type: PoiType, signal?: AbortSignal): Promise<RoutePoi[]>;
}

/** The service could not be used (no key, refused key, used-up quota, bad answer): try the backup. */
export class PoiProviderError extends Error {
  constructor(message: string, readonly status?: number, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'PoiProviderError';
  }
}
