import { useCallback, useEffect, useRef } from 'react';
import type MapView from 'react-native-maps';
import type { LocationObject } from 'expo-location';
import { useMapReady } from '../../../hooks/useMapReady';
import type { RouteTrackerStatus } from '../../../hooks/useRouteTracker';
import type { PlannedRoute, RecordedRoute } from '../../../types/route';

interface TrackerMapOptions {
  location: LocationObject | null;
  selectedRoute: RecordedRoute | null;
  plannedRoute: PlannedRoute | undefined;
  status: RouteTrackerStatus;
  /** Space taken at the top and bottom by the header, tab bar and panel. */
  insets: { top: number; bottom: number };
  /**
   * Height covered at the bottom of the map by a card (the group): the rider
   * is centred in the part left above it and fitted routes stay clear of it.
   */
  coveredBottom?: number;
  /** The map's width (onLayout), to turn the covered height into degrees. */
  mapWidth?: number;
}

const CLOSE_ZOOM = { latitudeDelta: 0.008, longitudeDelta: 0.008 };

/**
 * Where to centre the close-up map so `point` sits in the middle of the part
 * above `coveredBottom`. In portrait the 0.008° of longitude fill the width,
 * so a point is width / (0.008 · cos lat) per degree of latitude.
 */
export function centreAbove(point: { latitude: number; longitude: number }, coveredBottom: number, mapWidth: number) {
  if (coveredBottom <= 0 || mapWidth <= 0) return point;
  const degreesPerPoint = (CLOSE_ZOOM.longitudeDelta * Math.cos((point.latitude * Math.PI) / 180)) / mapWidth;
  return { latitude: point.latitude - (coveredBottom / 2) * degreesPerPoint, longitude: point.longitude };
}

/**
 * Map camera of Salida: follows the rider, or fits the ride or planned route
 * shown. Nothing moves the map until it is ready (see useMapReady).
 */
export function useTrackerMap({ location, selectedRoute, plannedRoute, status, insets, coveredBottom = 0, mapWidth = 0 }: TrackerMapOptions) {
  const mapRef = useRef<MapView | null>(null);
  const { ready, readyRef, onMapReady, onMapGone } = useMapReady();

  useEffect(() => {
    if (!ready || !location || selectedRoute || (plannedRoute && status === 'idle')) {
      return;
    }
    mapRef.current?.animateToRegion({ ...centreAbove(location.coords, coveredBottom, mapWidth), ...CLOSE_ZOOM }, 600);
  }, [ready, location, selectedRoute, plannedRoute, status, coveredBottom, mapWidth]);

  const fitDisplayedRoute = useCallback(() => {
    const points = selectedRoute?.points ?? (
      status === 'idle' ? plannedRoute?.routeCoordinates : undefined
    );
    if (!points || !mapRef.current || !readyRef.current) {
      return;
    }

    if (points.length === 1) {
      const [point] = points;
      mapRef.current.animateToRegion(
        { latitude: point.latitude, longitude: point.longitude, ...CLOSE_ZOOM },
        600,
      );
      return;
    }

    mapRef.current.fitToCoordinates(points, {
      edgePadding: { top: insets.top + 48, right: 48, bottom: insets.bottom + coveredBottom + 32, left: 48 },
      animated: true,
    });
  }, [selectedRoute, plannedRoute, status, insets.top, insets.bottom, coveredBottom, readyRef]);

  useEffect(() => {
    fitDisplayedRoute();
  }, [fitDisplayedRoute, ready]);

  const centerOnUser = () => {
    if (!location || !readyRef.current) {
      return;
    }
    mapRef.current?.animateToRegion({ ...centreAbove(location.coords, coveredBottom, mapWidth), ...CLOSE_ZOOM }, 600);
  };

  return { mapRef, fitDisplayedRoute, centerOnUser, onMapReady, onMapGone };
}
