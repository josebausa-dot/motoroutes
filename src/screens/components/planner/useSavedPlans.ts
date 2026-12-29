import { useState } from 'react';
import { deletePlannedRoute, getPlannedRoutes, savePlannedRoute } from '../../../services/routeStorage';
import type { StyledRoutingResult } from '../../../services/routingService';
import type { Coordinate, PlannedRoute, RouteStyle } from '../../../types/route';

/** Builds a planned route from the calculated one, with a new ID. */
export function buildPlannedRoute(
  name: string,
  route: StyledRoutingResult,
  routePoints: Coordinate[],
  routeStyle: RouteStyle,
): PlannedRoute {
  const now = new Date();
  return {
    id: `${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    waypoints: routePoints,
    routeCoordinates: route.routeCoordinates,
    distanceKm: route.distanceKm,
    estimatedMinutes: route.estimatedMinutes,
    routeStyle,
    createdAt: now.toISOString(),
  };
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

interface SavePlanOptions {
  route: StyledRoutingResult | null;
  routePoints: Coordinate[];
  routeStyle: RouteStyle;
  onSaved: () => void;
}

/** "Guardar ruta": names the calculated route and saves it (stays a dialog: it needs the geometry). */
export function useSavePlan({ route, routePoints, routeStyle, onSaved }: SavePlanOptions) {
  const [visible, setVisible] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!route || !name.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await savePlannedRoute(buildPlannedRoute(name.trim(), route, routePoints, routeStyle));
      setVisible(false);
      onSaved();
    } catch (saveError) {
      setError(errorMessage(saveError, 'No se pudo guardar la ruta.'));
    } finally {
      setBusy(false);
    }
  };

  return {
    visible,
    name,
    setName,
    error,
    busy,
    save,
    open: () => { setName(''); setError(null); setVisible(true); },
    close: () => { if (!busy) setVisible(false); },
  };
}

/** "Mis Rutas Planificadas" list: loading, selecting and deleting saved plans. */
export function usePlanList() {
  const [routes, setRoutes] = useState<PlannedRoute[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const load = async () => {
    setBusy(true);
    setError(null);
    try {
      const saved = await getPlannedRoutes();
      setRoutes(saved);
      setSelectedId((current) =>
        saved.some((plan) => plan.id === current) ? current : saved.length === 1 ? saved[0].id : null,
      );
    } catch (loadError) {
      setRoutes([]);
      setError(errorMessage(loadError, 'No se pudieron cargar las rutas.'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await deletePlannedRoute(id);
      setRoutes((current) => current.filter((plan) => plan.id !== id));
      setSelectedId((current) => (current === id ? null : current));
      setConfirmDeleteId(null);
    } catch (deleteError) {
      setError(errorMessage(deleteError, 'No se pudo eliminar la ruta.'));
    } finally {
      setBusy(false);
    }
  };

  return {
    routes,
    error,
    busy,
    selectedId,
    confirmDeleteId,
    selected: routes.find((plan) => plan.id === selectedId) ?? null,
    load,
    remove,
    select: (id: string) => { setSelectedId(id); setConfirmDeleteId(null); },
    askDelete: setConfirmDeleteId,
  };
}
