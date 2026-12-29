export interface Coordinate {
  latitude: number;
  longitude: number;
}

export type RouteStyle = 'direct' | 'balanced' | 'curvy';

export interface PlannedRoute {
  id: string;
  name: string;
  waypoints: Coordinate[];
  routeCoordinates: Coordinate[];
  distanceKm: number;
  estimatedMinutes: number;
  routeStyle?: RouteStyle;
  /** ISO 8601 timestamp for when the route was created. */
  createdAt: string;
}

export interface RoutePoint {
  latitude: number;
  longitude: number;
  timestamp: number;
  /** Speed in kilometers per hour; zero when the GPS does not report it. */
  speed: number;
  /** Altitude in meters above sea level; missing when the GPS does not report it. */
  altitude?: number;
  /**
   * Strongest sustained lean since the previous point, in degrees: right
   * positive, left negative. Missing when it was not measured (old rides,
   * measuring off, screen locked, too slow).
   */
  leanDeg?: number;
}

export interface RecordedRoute {
  id: string;
  name: string;
  points: RoutePoint[];
  distanceKm: number;
  durationSeconds: number;
  /** Highest smoothed speed in km/h; missing in rides recorded before it was stored. */
  maxSpeedKmh?: number;
  /** Garage motorcycle used for the ride; missing if none was chosen. */
  motorcycleId?: string;
  /** ISO 8601 timestamp for when recording started. */
  date: string;
}
