import { useEffect, useRef, type RefObject } from 'react';
import type MapView from 'react-native-maps';
import type { Coordinate } from '../../../types/route';
import { routeEdgePadding } from './plannerLayout';

/**
 * Frames the whole route in the map panel, animated: when a route arrives or
 * changes, and again when the panel changes height (the fields open or close).
 * Nothing until the panel is measured and the map is ready (useMapReady).
 * Returns the function for the "Encuadrar la ruta" button.
 */
export function useRouteFraming(
  mapRef: RefObject<MapView | null>,
  routeCoordinates: Coordinate[] | null,
  routeKey: string | null,
  mapHeight: number,
  mapReady: boolean,
): () => void {
  // The latest line, read by the effect without making it run on every new array.
  const lineRef = useRef(routeCoordinates);
  useEffect(() => {
    lineRef.current = routeCoordinates;
  });

  const frame = () => {
    const line = lineRef.current;
    if (!mapReady || !line || line.length < 2) return;
    mapRef.current?.fitToCoordinates(line, { edgePadding: routeEdgePadding(), animated: true });
  };

  useEffect(() => {
    if (!mapReady || !routeKey || mapHeight <= 0) return;
    const line = lineRef.current;
    if (!line || line.length < 2) return;
    mapRef.current?.fitToCoordinates(line, { edgePadding: routeEdgePadding(), animated: true });
  }, [mapRef, routeKey, mapHeight, mapReady]);

  return frame;
}
