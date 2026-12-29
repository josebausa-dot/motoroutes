import type { Coordinate } from '../types/route';

/** What the map shows: its region and its size on screen, in points. */
export interface MapViewport {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
  width: number;
  height: number;
}

export interface MapCluster<T> {
  items: T[];
  /** Average position of its items: where the group marker goes. */
  coordinate: Coordinate;
}

/** Markers closer than this on screen are drawn as one group. */
export const CLUSTER_RADIUS_PX = 30;

function mercatorY(latitude: number): number {
  const radians = (Math.max(-85, Math.min(85, latitude)) * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + radians / 2));
}

/** Where a coordinate falls on screen, in points from the top-left corner. */
export function toScreen(coordinate: Coordinate, viewport: MapViewport): { x: number; y: number } {
  const west = viewport.longitude - viewport.longitudeDelta / 2;
  const top = mercatorY(viewport.latitude + viewport.latitudeDelta / 2);
  const bottom = mercatorY(viewport.latitude - viewport.latitudeDelta / 2);
  return {
    x: ((coordinate.longitude - west) / viewport.longitudeDelta) * viewport.width,
    y: ((top - mercatorY(coordinate.latitude)) / (top - bottom)) * viewport.height,
  };
}

/**
 * Groups places that would overlap on screen: each joins the first group whose
 * first place is within `radiusPx`, otherwise it starts its own. Worked out
 * once per map movement (not per frame). Without a size or region yet, nothing
 * is grouped.
 */
export function clusterByScreenDistance<T extends { coordinate: Coordinate }>(
  items: T[],
  viewport: MapViewport | null,
  radiusPx = CLUSTER_RADIUS_PX,
): MapCluster<T>[] {
  const usable = viewport !== null && viewport.width > 0 && viewport.height > 0 &&
    viewport.latitudeDelta > 0 && viewport.longitudeDelta > 0;
  if (!usable) return items.map((item) => ({ items: [item], coordinate: item.coordinate }));

  const groups: { anchor: { x: number; y: number }; items: T[] }[] = [];
  for (const item of items) {
    const point = toScreen(item.coordinate, viewport);
    const group = groups.find(({ anchor }) => Math.hypot(anchor.x - point.x, anchor.y - point.y) < radiusPx);
    if (group) group.items.push(item);
    else groups.push({ anchor: point, items: [item] });
  }
  return groups.map((group) => ({
    items: group.items,
    coordinate: {
      latitude: group.items.reduce((sum, item) => sum + item.coordinate.latitude, 0) / group.items.length,
      longitude: group.items.reduce((sum, item) => sum + item.coordinate.longitude, 0) / group.items.length,
    },
  }));
}

/**
 * Region to show when a group is tapped: centred on it, three times closer, and
 * never so close that its places no longer fit.
 */
export function zoomToCluster(cluster: MapCluster<{ coordinate: Coordinate }>, viewport: MapViewport) {
  const latitudes = cluster.items.map((item) => item.coordinate.latitude);
  const longitudes = cluster.items.map((item) => item.coordinate.longitude);
  const spanLatitude = Math.max(...latitudes) - Math.min(...latitudes);
  const spanLongitude = Math.max(...longitudes) - Math.min(...longitudes);
  return {
    ...cluster.coordinate,
    latitudeDelta: Math.max(viewport.latitudeDelta / 3, spanLatitude * 2, 0.002),
    longitudeDelta: Math.max(viewport.longitudeDelta / 3, spanLongitude * 2, 0.002),
  };
}
