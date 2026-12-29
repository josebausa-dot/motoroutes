import { useEffect, useState, type RefObject } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { LocationObject } from 'expo-location';
import MapView, { Marker, Polyline } from 'react-native-maps';
import type { LongPressEvent, MapPressEvent, Region } from 'react-native-maps';
import { ActivityIndicator, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Text } from '../../../components/Text';
import type { LocationStatus } from '../../../services/locationStore';
import type { Poi } from '../../../services/poiService';
import type { Coordinate } from '../../../types/route';
import { clusterByScreenDistance, zoomToCluster, type MapCluster, type MapViewport } from '../../../utils/mapClusters';
import { poiTypes } from './plannerShared';
import { plannerStyles } from './plannerStyles';
import { colors } from '../../../shared/theme';
import { platformMapProps } from '../../../shared/mapPlatform';

interface PlannerMapProps {
  mapRef: RefObject<MapView | null>;
  location: LocationObject | null;
  locationStatus: LocationStatus;
  locationError: string | null;
  onRetryLocation: () => void;
  origin: Coordinate | null;
  destination: Coordinate | null;
  waypoints: Coordinate[];
  pois: Poi[];
  routeCoordinates: Coordinate[] | null;
  onPress: (event: MapPressEvent) => void;
  onLongPress: (event: LongPressEvent) => void;
  onRegionChangeComplete: (region: Region) => void;
  /** The map can take commands, and when it is gone (useMapReady). */
  onMapReady: () => void;
  onMapGone: () => void;
}

/** Plan map with its markers and route, or the GPS state while there is no position. */
export function PlannerMap({ mapRef, ...props }: PlannerMapProps) {
  const { location } = props;
  // Region and size, updated when the map stops moving: enough to group markers that would overlap.
  const [region, setRegion] = useState<Region | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const viewport: MapViewport | null = region && size ? { ...region, ...size } : null;
  const clusters = clusterByScreenDistance(props.pois, viewport);
  // The map exists only with a position: when it goes, commands wait for the next one.
  const hasMap = location !== null;
  const { onMapGone } = props;
  useEffect(() => (hasMap ? onMapGone : undefined), [hasMap, onMapGone]);

  if (!location) {
    return (
      <View style={styles.locationStatus}>
        {props.locationStatus === 'requesting' ? (
          <><ActivityIndicator color={colors.primary} /><Text style={plannerStyles.statusText}>Buscando tu posición GPS...</Text></>
        ) : (
          <>
            <Text accessibilityRole="alert" style={[plannerStyles.errorText, styles.locationError]}>
              {props.locationError ?? 'Activa el permiso de ubicación y el GPS para mostrar el mapa.'}
            </Text>
            <Pressable accessibilityRole="button" onPress={props.onRetryLocation} style={plannerStyles.retry}>
              <Text style={plannerStyles.retryText}>Reintentar GPS</Text>
            </Pressable>
          </>
        )}
      </View>
    );
  }

  // Custom markers do not change after they appear, so the map draws them once
  // (tracksViewChanges={false}) instead of redrawing them on every frame.
  return (
    <MapView
      ref={mapRef}
      style={styles.map}
      initialRegion={{
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        latitudeDelta: 0.12,
        longitudeDelta: 0.12,
      }}
      onMapReady={props.onMapReady}
      onPress={props.onPress}
      onLongPress={props.onLongPress}
      onRegionChangeComplete={(next: Region) => {
        setRegion(next);
        props.onRegionChangeComplete(next);
      }}
      onLayout={(event: LayoutChangeEvent) => {
        const { width, height } = event.nativeEvent.layout;
        setSize({ width, height });
      }}
      showsUserLocation
      userInterfaceStyle="dark"
      {...platformMapProps()}
    >
      {props.origin ? <Marker coordinate={props.origin} title="Origen" pinColor={colors.success} stopPropagation /> : null}
      {props.destination ? <Marker coordinate={props.destination} title="Destino" pinColor={colors.primary} stopPropagation /> : null}
      {props.waypoints.map((coordinate, index) => (
        <Marker key={index} coordinate={coordinate} title={`Punto ${index + 1}`} tracksViewChanges={false} stopPropagation>
          <View style={styles.marker}><Text style={styles.markerText}>{index + 1}</Text></View>
        </Marker>
      ))}
      {clusters.map((cluster) => cluster.items.length === 1 ? (
        <PoiMarker key={cluster.items[0].id} poi={cluster.items[0]} />
      ) : (
        <ClusterMarker
          // The key changes with the count, so the marker is drawn again with the new number.
          key={`cluster-${cluster.items[0].id}-${cluster.items.length}`}
          cluster={cluster}
          onPress={() => {
            if (viewport) mapRef.current?.animateToRegion(zoomToCluster(cluster, viewport), 400);
          }}
        />
      ))}
      {props.routeCoordinates ? (
        // The planned route is cyan here and in Salida; orange is for what the rider records.
        // A dark border underneath keeps it visible over any map.
        <>
          <Polyline
            testID="route-casing"
            coordinates={props.routeCoordinates}
            strokeColor={colors.background}
            strokeWidth={12}
            lineCap="round"
            lineJoin="round"
          />
          <Polyline
            testID="route-line"
            coordinates={props.routeCoordinates}
            strokeColor={colors.plannedRoute}
            strokeWidth={6}
            lineCap="round"
            lineJoin="round"
          />
        </>
      ) : null}
    </MapView>
  );
}

function PoiMarker({ poi }: { poi: Poi }) {
  const icon = poiTypes.find((type) => type.value === poi.type)?.icon ?? 'gas-station';
  return (
    <Marker coordinate={poi.coordinate} title={poi.name} tracksViewChanges={false} stopPropagation>
      <View style={styles.poiMarker}>
        <MaterialCommunityIcons name={icon} size={16} color={colors.text} />
      </View>
    </Marker>
  );
}

/** Places too close together on screen: an orange circle with how many; tapping it zooms in. */
function ClusterMarker({ cluster, onPress }: { cluster: MapCluster<Poi>; onPress: () => void }) {
  const count = cluster.items.length;
  return (
    <Marker
      coordinate={cluster.coordinate}
      tracksViewChanges={false}
      stopPropagation
      onPress={onPress}
      testID={`poi-cluster-${count}`}
      accessibilityLabel={`${count} lugares juntos. Acercar el mapa`}
    >
      <View style={styles.cluster}>
        <Text style={styles.clusterText}>{count}</Text>
      </View>
    </Marker>
  );
}

const POI_MARKER_SIZE = 28;

const styles = StyleSheet.create({
  map: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  locationStatus: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 16 },
  locationError: { flex: 0, textAlign: 'center' },
  marker: {
    minWidth: 32,
    height: 32,
    paddingHorizontal: 5,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.text,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerText: { color: colors.onPrimary, fontSize: 14, fontWeight: '900' },
  poiMarker: {
    width: POI_MARKER_SIZE,
    height: POI_MARKER_SIZE,
    borderRadius: POI_MARKER_SIZE / 2,
    backgroundColor: colors.background,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cluster: {
    minWidth: POI_MARKER_SIZE,
    height: POI_MARKER_SIZE,
    paddingHorizontal: 6,
    borderRadius: POI_MARKER_SIZE / 2,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clusterText: { color: colors.onPrimary, fontSize: 13, fontWeight: '900', fontVariant: ['tabular-nums'] },
});
