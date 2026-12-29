import type { Coordinate, RouteStyle } from '../types/route';
import { createRoutingProvider, readRoutingConfig } from './routing/routingConfig';
import type { RoutingProvider, StyledRoutingResult } from './routing/routingProvider';

export type { RoutingResult, StyledRoutingResult } from './routing/routingProvider';

let provider: RoutingProvider | null = null;

/** The routing service chosen by configuration, created once. */
export function getRoutingProvider(): RoutingProvider {
  provider ??= createRoutingProvider(readRoutingConfig());
  return provider;
}

/** Credit to show whenever a calculated route is on screen. */
export function getRoutingAttribution(): string {
  return getRoutingProvider().attribution;
}

/** Calculates a road route through the given waypoints with the configured provider. */
export function calculateRoadRoute(
  waypoints: Coordinate[],
  signal?: AbortSignal,
  style: RouteStyle = 'direct',
): Promise<StyledRoutingResult> {
  return getRoutingProvider().calculateRoute(waypoints, style, signal);
}
