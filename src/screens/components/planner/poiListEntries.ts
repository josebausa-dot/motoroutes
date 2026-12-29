import type { Poi, PoiType, RoutePoi } from '../../../services/poiService';
import { formatRideDistance } from '../../../shared/lib/format';
import type { Coordinate } from '../../../types/route';
import { calculateDistanceMeters } from '../../../utils/geo';
import { offRouteText, type PoiListEntry } from './PoiListSheet';
import { poiTypes } from './plannerShared';

/** "Gasolineras en la ruta" with one kind of place; "Puntos de interés alrededor" with several. */
export function poiListTitle(pois: Pick<Poi, 'type'>[], alongRoute: boolean): string {
  const kinds = [...new Set(pois.map((poi) => poi.type))];
  const label = kinds.length === 1 ? poiTypes.find((type) => type.value === kinds[0])?.label : null;
  return `${label ?? 'Puntos de interés'} ${alongRoute ? 'en la ruta' : 'alrededor'}`;
}

/** Along the route, by kilometre: "km 12 · Repsol · Collado Villalba · 200 m de la ruta". */
export function routeEntries(categories: Record<PoiType, { pois: RoutePoi[] }>): PoiListEntry[] {
  return [...categories.passes.pois, ...categories.viewpoints.pois, ...categories.fuel.pois]
    .sort((first, second) => first.alongKm - second.alongKm)
    .map((poi) => {
      const km = Math.round(poi.alongKm);
      const detail = [poi.locality, poi.offRouteMeters === undefined ? null : offRouteText(poi.offRouteMeters)]
        .filter(Boolean)
        .join(' · ');
      return { poi, figure: String(km), detail, spoken: [`Kilómetro ${km}, ${poi.name}`, detail].filter(Boolean).join(', ') };
    });
}

/** Around the map, nearest to its centre first: "1,2 km · Repsol". */
export function nearbyEntries(pois: Poi[], center: Coordinate | null): PoiListEntry[] {
  return pois
    .map((poi) => ({ poi, km: center ? calculateDistanceMeters(center, poi.coordinate) / 1000 : 0 }))
    .sort((first, second) => first.km - second.km)
    .map(({ poi, km }) => ({
      poi,
      figure: formatRideDistance(km),
      detail: poi.locality ?? '',
      spoken: [`A ${formatRideDistance(km)} kilómetros, ${poi.name}`, poi.locality].filter(Boolean).join(', '),
    }));
}
