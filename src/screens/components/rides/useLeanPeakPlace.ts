import { useEffect, useState } from 'react';
import { placeNameAt } from '../../../services/geocodingService';
import type { Coordinate } from '../../../types/route';

/**
 * The name of the place of the bend with the most lean ("Puerto de
 * Navacerrada"), from Apple's geocoder through iOS, only while the detail is
 * open. Null while it loads or if there is no name: the kilometre is enough.
 */
export function useLeanPeakPlace(coordinate: Coordinate | null): string | null {
  const [place, setPlace] = useState<string | null>(null);
  const latitude = coordinate?.latitude;
  const longitude = coordinate?.longitude;
  useEffect(() => {
    if (latitude === undefined || longitude === undefined) return;
    let active = true;
    void placeNameAt({ latitude, longitude }).then((name) => {
      if (active) setPlace(name);
    });
    return () => {
      active = false;
    };
  }, [latitude, longitude]);
  return place;
}
