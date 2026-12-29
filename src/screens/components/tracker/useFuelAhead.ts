import { useEffect, useMemo, useState } from 'react';
import type { LocationObject } from 'expo-location';
import { PoiOfflineError, type RoutePoi } from '../../../services/poiService';
import { getRoutePois } from '../../../services/routePoiStorage';
import type { Coordinate } from '../../../types/route';
import { measureRoute, nextAlongRoute, progressOnRoute } from '../../../utils/routeGeometry';

/** Without coverage, how often to check (quietly) whether it is back. */
export const OFFLINE_CHECK_MS = 60_000;
/** Stations listed in the details. */
const UPCOMING_COUNT = 3;

export interface FuelAhead {
  /** The next station ahead, or null when there are no more on the route. */
  next: { station: RoutePoi; distanceKm: number } | null;
  /** The next few, for the details. */
  upcoming: { station: RoutePoi; distanceKm: number }[];
}

interface Progress {
  location: LocationObject | null;
  route: Coordinate[] | null;
  /** Metres along the route, or null when off it. */
  meters: number | null;
  /** Last place on the route, kept while off it so the search starts from there. */
  lastMeters: number | null;
}

/**
 * "Próxima gasolinera" in Salida. When a ride starts with a planned route, the
 * stations along it are loaded once (from the cache if Planificar already did).
 * After that everything is worked out on the phone from each GPS fix: no network.
 * If there is no coverage at the start, it waits for it and tries once more,
 * quietly; the checks while there is still no coverage fail at once without
 * reaching any server. Null while there is nothing to show (no route, not
 * riding, not loaded yet or off the route).
 */
export function useFuelAhead(
  routeCoordinates: Coordinate[] | null,
  riding: boolean,
  location: LocationObject | null,
): FuelAhead | null {
  const [stations, setStations] = useState<{ route: Coordinate[]; list: RoutePoi[] } | null>(null);
  const loaded = !!routeCoordinates && stations?.route === routeCoordinates;
  const measured = useMemo(() => routeCoordinates ? measureRoute(routeCoordinates) : null, [routeCoordinates]);

  useEffect(() => {
    if (!riding || !routeCoordinates || loaded) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () => {
      getRoutePois(routeCoordinates, 'fuel').then(
        (list) => {
          if (active) setStations({ route: routeCoordinates, list });
        },
        (error: unknown) => {
          // Still no coverage: wait. Any other failure reached a server: that was the one try.
          if (active && error instanceof PoiOfflineError) timer = setTimeout(load, OFFLINE_CHECK_MS);
        },
      );
    };
    load();
    return () => {
      active = false;
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [riding, routeCoordinates, loaded]);

  const [progress, setProgress] = useState<Progress>({ location: null, route: null, meters: null, lastMeters: null });
  // Worked out while rendering when a new fix arrives, as React recommends over an effect.
  if (riding && loaded && measured && location && (progress.location !== location || progress.route !== routeCoordinates)) {
    const previous = progress.route === routeCoordinates ? progress.lastMeters : null;
    const meters = progressOnRoute(measured, location.coords, previous);
    setProgress({ location, route: routeCoordinates, meters, lastMeters: meters ?? previous });
  }

  if (!riding || !loaded || !stations || progress.route !== routeCoordinates || progress.meters === null) return null;
  const meters = progress.meters;
  const ahead = stations.list.filter((station) => station.alongKm * 1000 > meters).slice(0, UPCOMING_COUNT);
  const next = nextAlongRoute(stations.list, meters);
  return {
    next: next ? { station: next.place, distanceKm: next.distanceKm } : null,
    upcoming: ahead.map((station) => ({ station, distanceKm: station.alongKm - meters / 1000 })),
  };
}
