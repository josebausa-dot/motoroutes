import type { LocationStatus } from '../../../services/locationStore';
import type { RouteTrackerStatus } from '../../../hooks/useRouteTracker';

/** The first problem to show over the map, or a GPS hint while there is no position. */
export function statusMessageFor(
  errors: (string | null)[],
  hasLocation: boolean,
  locationStatus: LocationStatus,
): string | null {
  const error = errors.find((message): message is string => !!message);
  if (error) {
    return error;
  }
  if (hasLocation) {
    return null;
  }
  return locationStatus === 'requesting'
    ? 'Buscando tu posición GPS...'
    : 'Activa el permiso de ubicación y el GPS para iniciar la salida.';
}

/** Heading of the controls dialog: the ride state, the route shown or the GPS state. */
export function controlsTitleFor(
  status: RouteTrackerStatus,
  shownRouteName: string | undefined,
  hasLocation: boolean,
): string {
  if (status === 'recording') return 'GRABANDO RUTA';
  if (status === 'paused') return 'RUTA EN PAUSA';
  return shownRouteName ?? (hasLocation ? 'GPS ACTIVO' : 'GPS NO DISPONIBLE');
}
