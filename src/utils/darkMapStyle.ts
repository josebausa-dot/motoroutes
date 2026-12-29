import { mapPalettes, type MapPalette } from '../shared/theme';

/** One rule of a Google Maps style (Android only; Apple Maps ignores it). */
export interface MapStyleRule {
  featureType?: string;
  elementType?: string;
  stylers: ({ color: string } | { visibility: 'on' | 'off' } | { weight: number })[];
}

/**
 * Google Maps style for Android from a palette (see `mapPalettes`): dark land,
 * grey streets that read at a glance, main roads in muted orange, water and
 * parks just tinted, light labels with a dark outline. Shop and business icons,
 * transit and land parcels are hidden; only parks stay (as a colour, no label).
 */
export function buildMapStyle(palette: MapPalette): MapStyleRule[] {
  return [
    { elementType: 'geometry', stylers: [{ color: palette.land }] },
    { elementType: 'labels.text.fill', stylers: [{ color: palette.label }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: palette.labelOutline }, { weight: 3 }] },
    { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },

    { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: palette.land }] },
    { featureType: 'landscape.man_made', elementType: 'geometry', stylers: [{ color: palette.manMade }] },

    // Places: no shops or businesses; parks only as a muted green area.
    { featureType: 'poi', stylers: [{ visibility: 'off' }] },
    { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: palette.park }] },
    { featureType: 'transit', stylers: [{ visibility: 'off' }] },

    { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: palette.street }] },
    { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: palette.roadOutline }] },
    { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: palette.roadLabel }] },
    { featureType: 'road.arterial', elementType: 'geometry.fill', stylers: [{ color: palette.arterial }] },
    { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: palette.highway }] },
    { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: palette.label }] },

    { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: palette.border }] },
    { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
    { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: palette.label }] },

    { featureType: 'water', elementType: 'geometry', stylers: [{ color: palette.water }] },
    { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: palette.waterLabel }] },
  ];
}

/** The style used on Android: the stronger contrast, for daylight on the handlebar. */
export const darkMapStyle = buildMapStyle(mapPalettes.contrast);

/** The softer variant, closer to Apple's dark map at night (not used; kept to compare). */
export const softDarkMapStyle = buildMapStyle(mapPalettes.soft);
