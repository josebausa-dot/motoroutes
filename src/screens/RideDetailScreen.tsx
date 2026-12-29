import { useEffect, useMemo, useRef, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HudConfirmDialog } from '../components/hud/HudConfirmDialog';
import { HudHeader } from '../components/hud/HudHeader';
import { HudPanel } from '../components/hud/HudPanel';
import type { RidesStackParamList } from '../navigation/types';
import { formatRideDate } from '../shared/lib/format';
import { RideDelete, RideStats } from './components/rides/RideDetailPanels';
import { LeanChart, LeanMaxPanel, LeanPeakCard } from './components/rides/RideLeanPanels';
import { useLeanPeakPlace } from './components/rides/useLeanPeakPlace';
import { LEAN_DISCLAIMER } from './components/tracker/LeanTelemetryPanel';
import { leanProfile } from '../utils/leanProfile';
import { useRideDetail } from './components/rides/useRideDetail';
import { useCompactLayout } from '../hooks/useCompactLayout';
import { colors } from '../shared/theme';
import { platformMapProps } from '../shared/mapPlatform';

type RideDetailScreenProps = NativeStackScreenProps<RidesStackParamList, 'RideDetail'>;

const MARGIN = 16;
const MAP_EDGE = 32;

/**
 * P2.3 with the Figma "Rodadas · Detalle" design, in a column: the ride name as
 * the header (with "‹" to go back), date · motorcycle, the ride on the map in a
 * HUD panel (start and end marked), its four figures and ELIMINAR RODADA, which
 * asks first in a HUD dialog.
 */
export default function RideDetailScreen({ navigation, route }: RideDetailScreenProps) {
  const compact = useCompactLayout();
  const mapRef = useRef<MapView | null>(null);
  const [isMapReady, setIsMapReady] = useState(false);
  const detail = useRideDetail(route.params.rideId, () => navigation.goBack());
  const { ride, motorcycle, isLoading } = detail;
  const points = ride?.points;
  const start = points?.[0];
  const end = points && points.length > 1 ? points[points.length - 1] : undefined;
  // Rides with lean follow Figma "Rodadas · Detalle e inclinación"; the map goes to "Curva máxima".
  const profile = useMemo(() => (points ? leanProfile(points) : null), [points]);
  const place = useLeanPeakPlace(profile?.peak.coordinate ?? null);

  // Fit the whole route inside the map panel.
  useEffect(() => {
    if (!isMapReady || !points || points.length < 2) return;
    mapRef.current?.fitToCoordinates(points, {
      edgePadding: { top: MAP_EDGE, right: MAP_EDGE, bottom: MAP_EDGE, left: MAP_EDGE },
      animated: false,
    });
  }, [isMapReady, points]);

  const subtitle = ride
    ? [formatRideDate(ride.date, 'long'), motorcycle ? `${motorcycle.brand} ${motorcycle.model}` : null].filter(Boolean).join(' · ')
    : null;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <View style={styles.column}>
        <HudHeader
          title={ride?.name ?? 'Rodada'}
          code="03"
          section="REGISTRO / DETALLE"
          compact={compact}
          lines={2}
          onBack={() => navigation.goBack()}
          backLabel="Volver"
        />
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        {isLoading ? <ActivityIndicator color={colors.primary} size="large" style={styles.loading} /> : null}
        {ride && profile ? (
          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
            <LeanMaxPanel profile={profile} compact={compact} />
            <LeanChart profile={profile} />
            <LeanPeakCard profile={profile} place={place} onOpenMap={() => navigation.navigate('RideLeanMap', { rideId: ride.id })} />
            <RideStats ride={ride} compact={compact} />
            <Text style={styles.disclaimer}>{LEAN_DISCLAIMER}</Text>
            <RideDelete rideName={ride.name} error={detail.error} isDeleting={detail.isDeleting} onDelete={detail.askDelete} />
          </ScrollView>
        ) : ride ? (
          <>
            <HudPanel testID="ride-map-panel" clipContent style={styles.mapPanel}>
              {start ? (
                <MapView
                  ref={mapRef}
                  style={StyleSheet.absoluteFill}
                  initialRegion={{ latitude: start.latitude, longitude: start.longitude, latitudeDelta: 0.05, longitudeDelta: 0.05 }}
                  onMapReady={() => setIsMapReady(true)}
                  userInterfaceStyle="dark"
                  {...platformMapProps()}
                  showsPointsOfInterests={false}
                >
                  {end ? (
                    <Polyline coordinates={points} strokeColor={colors.primary} strokeWidth={5} lineCap="round" lineJoin="round" />
                  ) : null}
                  <Marker coordinate={start} title="Inicio" anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
                    <View style={styles.startMarker} />
                  </Marker>
                  {end ? (
                    <Marker coordinate={end} title="Final" anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
                      <View style={styles.endMarker} />
                    </Marker>
                  ) : null}
                </MapView>
              ) : null}
            </HudPanel>
            <RideStats ride={ride} compact={compact} />
            <RideDelete rideName={ride.name} error={detail.error} isDeleting={detail.isDeleting} onDelete={detail.askDelete} />
          </>
        ) : !isLoading && detail.error ? (
          <Text accessibilityRole="alert" style={styles.error}>{detail.error}</Text>
        ) : null}
      </View>
      <HudConfirmDialog
        visible={detail.confirmVisible}
        title="¿Eliminar esta rodada?"
        message={`${ride?.name ?? 'La rodada'} · Esta acción no se puede deshacer.`}
        confirmLabel="ELIMINAR"
        destructive
        onCancel={detail.cancelDelete}
        onConfirm={detail.confirmDelete}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  column: { flex: 1, gap: 12, paddingHorizontal: MARGIN, paddingTop: 8, paddingBottom: 12 },
  subtitle: { color: colors.text, fontSize: 14 },
  mapPanel: { flex: 1, minHeight: 140 },
  scroll: { flex: 1, marginHorizontal: -MARGIN },
  scrollContent: { gap: 12, paddingHorizontal: MARGIN, paddingBottom: 4 },
  disclaimer: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  // Start: lime dot with a white ring (a state). End: dark square with a white ring.
  startMarker: {
    width: 20,
    height: 20,
    borderWidth: 3,
    borderColor: colors.text,
    borderRadius: 10,
    backgroundColor: colors.success,
  },
  endMarker: {
    width: 18,
    height: 18,
    borderWidth: 4,
    borderColor: colors.text,
    borderRadius: 3,
    backgroundColor: colors.background,
  },
  loading: { marginTop: 80 },
  error: { color: colors.dangerText, fontSize: 15 },
});
