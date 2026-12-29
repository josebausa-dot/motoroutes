import { useEffect, useState } from 'react';
import { searchNearbyPois } from '../services/poiSearch';
import type { Poi, PoiType } from '../services/poiService';
import type { Coordinate } from '../types/route';

/** Groups nearby map centers into roughly one-kilometre cache cells. */
export function poiZoneKey(position: Coordinate): string {
  return `${position.latitude.toFixed(2)},${position.longitude.toFixed(2)}`;
}

function usePoiCategory(position: Coordinate | null, type: PoiType, enabled: boolean) {
  const [cache, setCache] = useState<Record<string, Poi[]>>({});
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const latitude = position?.latitude;
  const longitude = position?.longitude;
  const zone = position ? poiZoneKey(position) : null;
  const key = `${zone}:${attempt}`;
  const cached = zone === null ? undefined : cache[zone];
  const error = enabled && failure?.key === key ? failure.message : null;

  useEffect(() => {
    if (!enabled || latitude === undefined || longitude === undefined || zone === null || cached !== undefined || error) return;
    const controller = new AbortController();
    let active = true;
    void searchNearbyPois({ latitude, longitude }, type, controller.signal)
      .then((pois) => {
        if (active) setCache((previous) => ({ ...previous, [zone]: pois }));
      })
      .catch((error: unknown) => {
        if (active) setFailure({
          key,
          message: error instanceof Error ? error.message : 'No se pudieron cargar los puntos de interés.',
        });
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [enabled, latitude, longitude, zone, cached, type, key, error]);

  return {
    pois: enabled ? cached ?? [] : [],
    isLoading: enabled && zone !== null && cached === undefined && !error,
    isEmpty: enabled && cached !== undefined && cached.length === 0,
    error,
    retry: () => { setFailure(null); setAttempt((value) => value + 1); },
  };
}

/** Fetches enabled POI categories independently and caches results by map zone. */
export function useNearbyPois(position: Coordinate | null, types: PoiType[]) {
  const passes = usePoiCategory(position, 'passes', types.includes('passes'));
  const viewpoints = usePoiCategory(position, 'viewpoints', types.includes('viewpoints'));
  const fuel = usePoiCategory(position, 'fuel', types.includes('fuel'));
  return { passes, viewpoints, fuel };
}
