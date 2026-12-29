import { useEffect, type ReactNode, type RefObject } from 'react';
import type { LocationObject } from 'expo-location';
import MapView, { Polyline } from 'react-native-maps';
import { StyleSheet } from 'react-native';
import type { RoadHazard } from '../../../types/roadHazard';
import type { Coordinate, PlannedRoute } from '../../../types/route';
import { HazardMarkers } from '../RoadHazardUI';
import { colors } from '../../../shared/theme';
import { platformMapProps } from '../../../shared/mapPlatform';

interface TrackerMapProps {
  mapRef: RefObject<MapView | null>;
  location: LocationObject;
  hazards: RoadHazard[];
  plannedRoute: PlannedRoute | undefined;
  /** Recorded ride on screen (in progress or saved). */
  ridePoints: Coordinate[];
  followsUser: boolean;
  /** The map can take commands (useMapReady). */
  onReady: () => void;
  /** The map is gone: no more commands until the next one is ready. */
  onGone: () => void;
  /** Its size changed (drive mode): frame the route again. */
  onResize: () => void;
  /** More markers on the map (the companions of a group ride). */
  children?: ReactNode;
}

/** Full-screen map of Salida with hazards, the planned route and the recorded ride. */
export function TrackerMap({
  mapRef,
  location,
  hazards,
  plannedRoute,
  ridePoints,
  followsUser,
  onReady,
  onGone,
  onResize,
  children,
}: TrackerMapProps) {
  useEffect(() => onGone, [onGone]);
  return (
    <MapView
      ref={mapRef}
      style={StyleSheet.absoluteFill}
      initialRegion={{
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        latitudeDelta: 0.008,
        longitudeDelta: 0.008,
      }}
      showsUserLocation
      followsUserLocation={followsUser}
      onMapReady={onReady}
      onLayout={onResize}
      userInterfaceStyle="dark"
      {...platformMapProps()}
    >
      <HazardMarkers hazards={hazards} />
      {plannedRoute ? (
        <Polyline
          coordinates={plannedRoute.routeCoordinates}
          strokeColor={colors.plannedRoute}
          strokeWidth={5}
          lineCap="round"
          lineJoin="round"
          zIndex={1}
        />
      ) : null}
      {ridePoints.length > 1 ? (
        <Polyline
          coordinates={ridePoints}
          strokeColor={colors.primary}
          strokeWidth={7}
          lineCap="round"
          lineJoin="round"
          zIndex={10}
        />
      ) : null}
      {children}
    </MapView>
  );
}
