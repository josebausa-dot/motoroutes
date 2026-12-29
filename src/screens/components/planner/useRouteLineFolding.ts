import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

/**
 * Debug log for the folded origin/destination line: why it folds or opens, field
 * focus, and when the line and the fields mount. Off; set it to true to see
 * "[Planificar] …" lines in the Expo terminal (development builds only, never coordinates).
 */
export const DEBUG_ROUTE_LINE = false;

export function logPlanner(message: string): void {
  if (__DEV__ && DEBUG_ROUTE_LINE) console.log(`[Planificar] ${message}`);
}

interface Folding {
  /** Origin and destination show as one line ("● Mi ubicación → ● Destino"). */
  folded: boolean;
  /** There is a route on screen (the last one counts while it is recalculated). */
  hasRoute: boolean;
  /** The fields are open over a route: the rider tapped the line. */
  editing: boolean;
  unfold: () => void;
  fold: () => void;
}

/**
 * When origin and destination fold into one line. A route the rider caused
 * (destination, a point, the route type: `planKey` changes) folds them, even
 * with a field open, and closes the keyboard. A recalculation the GPS caused
 * (the "Mi ubicación" origin moved: same `planKey`) changes nothing, and while
 * any recalculation runs the last route still counts. Clearing the plan or a
 * failed calculation opens the fields.
 */
export function useRouteLineFolding(routeKey: string | null, isLoading: boolean, planKey: string): Folding {
  const [shownRouteKey, setShownRouteKey] = useState<string | null>(null);
  const [foldedPlanKey, setFoldedPlanKey] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  // Why the state last changed, for the development log.
  const [event, setEvent] = useState({ reason: 'pantalla montada', count: 0 });
  const note = (reason: string) => setEvent((current) => ({ reason, count: current.count + 1 }));

  // Adjusted during render (not in an effect), so the screen never shows a frame with the wrong state.
  // A route for a plan the rider changed folds, even if its line happens to be the same as before.
  if (routeKey !== null && planKey !== foldedPlanKey) {
    setFoldedPlanKey(planKey);
    setShownRouteKey(routeKey);
    setRecalculating(false);
    setEditing(false);
    note('ruta calculada tras un cambio del usuario: se recoge');
  } else if (routeKey !== null && routeKey !== shownRouteKey) {
    setShownRouteKey(routeKey);
    setRecalculating(false);
    note('ruta recalculada por el GPS (mismo plan): no cambia');
  } else if (routeKey === null && isLoading && shownRouteKey !== null && !recalculating) {
    setRecalculating(true);
    note('recalculando: se mantiene la ruta anterior');
  } else if (routeKey === null && !isLoading && shownRouteKey !== null) {
    setShownRouteKey(null);
    setFoldedPlanKey(null);
    setRecalculating(false);
    note('sin ruta (plan limpiado o error al calcular): campos desplegados');
  }

  const hasRoute = shownRouteKey !== null;
  const folded = hasRoute && !editing;

  useEffect(() => {
    if (folded) Keyboard.dismiss();
  }, [folded]);

  useEffect(() => {
    logPlanner(
      `línea ${folded ? 'RECOGIDA' : 'DESPLEGADA'} · motivo: ${event.reason} · ruta: ${hasRoute ? 'sí' : 'no'} · editando: ${editing ? 'sí' : 'no'}`,
    );
  }, [event, folded, hasRoute, editing]);

  return {
    folded,
    hasRoute,
    editing,
    unfold: () => {
      setEditing(true);
      note('toque del usuario en la línea: se despliega');
    },
    fold: () => {
      setEditing(false);
      note('toque del usuario en recoger');
    },
  };
}
