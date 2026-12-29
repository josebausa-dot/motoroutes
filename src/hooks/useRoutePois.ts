import { useEffect, useMemo, useState } from 'react';
import type { PoiType, RoutePoi } from '../services/poiService';
import { getRoutePois } from '../services/routePoiStorage';
import type { Coordinate } from '../types/route';
import { routeGeometryKey } from '../utils/routeGeometry';

function useRoutePoiCategory(routeCoordinates: Coordinate[] | null, type: PoiType, enabled: boolean) {
  const routeKey = useMemo(() => routeCoordinates ? routeGeometryKey(routeCoordinates) : null, [routeCoordinates]);
  const [results, setResults] = useState<Record<string, RoutePoi[]>>({});
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${routeKey}:${attempt}`;
  const found = routeKey === null ? undefined : results[routeKey];
  const error = enabled && failure?.key === key ? failure.message : null;

  useEffect(() => {
    if (!enabled || !routeCoordinates || routeKey === null || found !== undefined || error) return;
    let active = true;
    // Not cancelled on leaving: the search finishes and is cached for next time.
    void getRoutePois(routeCoordinates, type)
      .then((pois) => {
        if (active) setResults((previous) => ({ ...previous, [routeKey]: pois }));
      })
      .catch((searchError: unknown) => {
        if (active) setFailure({
          key,
          message: searchError instanceof Error ? searchError.message : 'No se pudieron cargar los puntos de interés.',
        });
      });
    return () => {
      active = false;
    };
  }, [enabled, routeCoordinates, routeKey, found, type, key, error]);

  return {
    pois: enabled ? found ?? [] : [],
    isLoading: enabled && routeKey !== null && found === undefined && !error,
    isEmpty: enabled && found !== undefined && found.length === 0,
    error,
    retry: () => { setFailure(null); setAttempt((value) => value + 1); },
  };
}

/**
 * The enabled categories along a planned route (Planificar with a route), each
 * cached per route; the same shape as useNearbyPois.
 */
export function useRoutePois(routeCoordinates: Coordinate[] | null, types: PoiType[]) {
  const passes = useRoutePoiCategory(routeCoordinates, 'passes', types.includes('passes'));
  const viewpoints = useRoutePoiCategory(routeCoordinates, 'viewpoints', types.includes('viewpoints'));
  const fuel = useRoutePoiCategory(routeCoordinates, 'fuel', types.includes('fuel'));
  return { passes, viewpoints, fuel };
}
