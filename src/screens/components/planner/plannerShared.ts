import type { Poi, PoiType } from '../../../services/poiService';
import type { Coordinate, RouteStyle } from '../../../types/route';

export type PointField = 'origin' | 'destination';

/** Text of the origin field when it follows the rider's GPS position. */
export const CURRENT_LOCATION_LABEL = 'Mi ubicación actual';

export const routeStyles: { value: RouteStyle; label: string }[] = [
  { value: 'direct', label: 'Directa' },
  { value: 'balanced', label: 'Equilibrada' },
  { value: 'curvy', label: 'Curvas' },
];

/** MaterialCommunityIcons for each kind of place, on its map marker and in the list. */
export type PoiIcon = 'image-filter-hdr' | 'binoculars' | 'gas-station';

/** `emptyMessage` is for a search around the map; `routeEmptyMessage` for one along the route. */
export const poiTypes: {
  value: PoiType;
  label: string;
  icon: PoiIcon;
  /** "1 gasolinera", "12 gasolineras". */
  count: [string, string];
  emptyMessage: string;
  routeEmptyMessage: string;
}[] = [
  { value: 'passes', label: 'Puertos', icon: 'image-filter-hdr', count: ['puerto', 'puertos'], emptyMessage: 'Sin puertos de montaña en 8 km; prueba en una zona de sierra.', routeEmptyMessage: 'No hay puertos de montaña en la ruta.' },
  { value: 'viewpoints', label: 'Miradores', icon: 'binoculars', count: ['mirador', 'miradores'], emptyMessage: 'Sin miradores en 8 km; prueba en otra zona del mapa.', routeEmptyMessage: 'No hay miradores junto a la ruta.' },
  { value: 'fuel', label: 'Gasolineras', icon: 'gas-station', count: ['gasolinera', 'gasolineras'], emptyMessage: 'Sin gasolineras en 8 km; prueba en otra zona del mapa.', routeEmptyMessage: 'No hay gasolineras junto a la ruta.' },
];

/** "12 gasolineras y 3 miradores en la ruta", or "… alrededor" without a route; null with nothing found. */
export function poiCountSummary(pois: Pick<Poi, 'type'>[], alongRoute: boolean): string | null {
  const parts = poiTypes.flatMap(({ value, count }) => {
    const total = pois.filter((poi) => poi.type === value).length;
    return total > 0 ? [`${total} ${count[total === 1 ? 0 : 1]}`] : [];
  });
  if (parts.length === 0) return null;
  const listed = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}`;
  return `${listed} ${alongRoute ? 'en la ruta' : 'alrededor'}`;
}

/** "Gasolineras" around the map; "Gasolineras en la ruta" when there is a route. */
export function poiButtonLabel(label: string, alongRoute: boolean): string {
  return alongRoute ? `${label} en la ruta` : label;
}

/** "40.4, -3.7" as a coordinate, or null if the text is not one. */
export function parseCoordinate(text: string): Coordinate | null {
  const parts = text.split(',');
  if (parts.length !== 2 || parts.some((part) => !part.trim())) return null;
  const latitude = Number(parts[0].trim());
  const longitude = Number(parts[1].trim());
  return Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
    Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
    ? { latitude, longitude }
    : null;
}
