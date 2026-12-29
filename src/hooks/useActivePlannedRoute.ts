import { useSyncExternalStore } from 'react';
import type { PlannedRoute } from '../types/route';

/**
 * The planned route Salida is following. Planificar sets it ("Iniciar en Salida",
 * "Cargar en Salida") and clears it ("Limpiar"); Salida shows it and can remove it.
 * It is kept in memory instead of navigation params, which only carry IDs.
 */
let activeRoute: PlannedRoute | null = null;
const listeners = new Set<() => void>();

export function setActivePlannedRoute(route: PlannedRoute | null): void {
  activeRoute = route;
  for (const listener of listeners) {
    listener();
  }
}

export function getActivePlannedRoute(): PlannedRoute | null {
  return activeRoute;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The route being followed, or null. Re-renders when it changes. */
export function useActivePlannedRoute(): PlannedRoute | null {
  return useSyncExternalStore(subscribe, getActivePlannedRoute);
}
