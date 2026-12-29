import type { Coordinate, PlannedRoute, RouteStyle } from '../../types/route';

export type RoutingResult = Pick<
  PlannedRoute,
  'routeCoordinates' | 'distanceKm' | 'estimatedMinutes'
>;

export interface StyledRoutingResult extends RoutingResult {
  turnCount: number;
  notice?: string;
}

/** Providers the app knows. Add 'graphhopper' or 'mapbox' here when they are implemented. */
export type RoutingProviderId = 'osrm';

/**
 * A road routing service. The rest of the app only talks to this interface, so
 * changing service means writing a new implementation and changing the config.
 */
export interface RoutingProvider {
  /** 'unavailable' when the configured provider does not exist in this version. */
  readonly id: RoutingProviderId | 'unavailable';
  /** Credit shown whenever one of its routes is on screen (data licence and service). */
  readonly attribution: string;
  calculateRoute(
    waypoints: Coordinate[],
    style: RouteStyle,
    signal?: AbortSignal,
  ): Promise<StyledRoutingResult>;
}
