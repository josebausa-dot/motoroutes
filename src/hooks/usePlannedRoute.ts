import { useEffect, useState } from 'react';
import { calculateRoadRoute } from '../services/routingService';
import type { StyledRoutingResult } from '../services/routingService';
import type { Coordinate, RouteStyle } from '../types/route';

interface RouteCalculation {
  waypoints: Coordinate[];
  style: RouteStyle;
  route: StyledRoutingResult | null;
  error: string | null;
}

/** Recalculates the road route when waypoints change, discarding obsolete requests. */
export function usePlannedRoute(waypoints: Coordinate[], style: RouteStyle = 'direct') {
  const [calculation, setCalculation] = useState<RouteCalculation | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (waypoints.length < 2) {
      return;
    }

    const controller = new AbortController();
    let active = true;
    const timer = setTimeout(() => {
      void calculateRoadRoute(waypoints, controller.signal, style)
        .then((route) => {
          if (active) {
            setCalculation({ waypoints, style, route, error: null });
          }
        })
        .catch((error: unknown) => {
          if (active) {
            setCalculation({
              waypoints,
              style,
              route: null,
              error:
                error instanceof Error
                  ? error.message
                  : 'No se pudo calcular la ruta. Comprueba tu conexión.',
            });
          }
        });
    }, 350);

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [waypoints, style, attempt]);

  const current = calculation?.waypoints === waypoints && calculation.style === style ? calculation : null;

  return {
    route: current?.route ?? null,
    error: current?.error ?? null,
    isLoading: waypoints.length >= 2 && current === null,
    retry: () => {
      setCalculation(null);
      setAttempt((value) => value + 1);
    },
  };
}
