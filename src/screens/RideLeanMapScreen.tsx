import { useEffect, useMemo, useRef, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HudButton } from '../components/hud/HudButton';
import { HudHeader } from '../components/hud/HudHeader';
import { HudPanel } from '../components/hud/HudPanel';
import type { RidesStackParamList } from '../navigation/types';
import { getSavedRoute } from '../services/rideStorage';
import { colors, fonts } from '../shared/theme';
import type { RecordedRoute } from '../types/route';
import { describeLeanPeak, leanProfile } from '../utils/leanProfile';
import { useLeanPeakPlace } from './components/rides/useLeanPeakPlace';
import { useCompactLayout } from '../hooks/useCompactLayout';
import { platformMapProps } from '../shared/mapPlatform';

type RideLeanMapScreenProps = NativeStackScreenProps<RidesStackParamList, 'RideLeanMap'>;

const MARGIN = 16;
const MAP_EDGE = 40;

/**
 * Figma "Rodadas · Curva en mapa": the ride on the map with its bend with the
 * most lean marked in lime, where and how much, and back to the detail.
 */
export default function RideLeanMapScreen({ navigation, route }: RideLeanMapScreenProps) {
  const compact = useCompactLayout();
  const mapRef = useRef<MapView | null>(null);
  const [isMapReady, setIsMapReady] = useState(false);
  const [ride, setRide] = useState<RecordedRoute | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { rideId } = route.params;

  useEffect(() => {
    let active = true;
    getSavedRoute(rideId)
      .then((saved) => {
        if (!active) return;
        if (saved) setRide(saved);
        else setError('No se encontró la rodada. Puede que se haya eliminado.');
      })
      .catch(() => { if (active) setError('No se pudo cargar la rodada.'); });
    return () => { active = false; };
  }, [rideId]);

  const profile = useMemo(() => (ride ? leanProfile(ride.points) : null), [ride]);
  const peak = profile?.peak ?? null;
  const place = useLeanPeakPlace(peak?.coordinate ?? null);
  const points = ride?.points;

  useEffect(() => {
    if (!isMapReady || !points || points.length < 2) return;
    mapRef.current?.fitToCoordinates(points, {
      edgePadding: { top: MAP_EDGE, right: MAP_EDGE, bottom: MAP_EDGE, left: MAP_EDGE },
      animated: false,
    });
  }, [isMapReady, points]);

  const where = peak ? [`KM ${Math.round(peak.km)}`, place?.toUpperCase()].filter(Boolean).join(' / ') : '';

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <View style={styles.column}>
        <HudHeader
          title="Curva máxima"
          code="03"
          section="REGISTRO / MAPA"
          compact={compact}
          onBack={() => navigation.goBack()}
          backLabel="Volver al detalle"
        />
        {!ride && !error ? <ActivityIndicator color={colors.primary} size="large" style={styles.loading} /> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {ride && peak && points ? (
          <>
            <HudPanel testID="lean-map-panel" clipContent fill={colors.panel} style={styles.mapPanel}>
              <MapView
                ref={mapRef}
                style={StyleSheet.absoluteFill}
                initialRegion={{ ...peak.coordinate, latitudeDelta: 0.05, longitudeDelta: 0.05 }}
                onMapReady={() => setIsMapReady(true)}
                userInterfaceStyle="dark"
                {...platformMapProps()}
                showsPointsOfInterests={false}
              >
                {points.length > 1 ? (
                  <Polyline coordinates={points} strokeColor={colors.primary} strokeWidth={5} lineCap="round" lineJoin="round" />
                ) : null}
                <Marker coordinate={peak.coordinate} title="Curva máxima" anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
                  <View testID="lean-peak-marker" style={styles.peakMarker} />
                </Marker>
              </MapView>
            </HudPanel>
            <HudPanel style={styles.card}>
              <View accessible>
                <Text style={styles.where}>{where}</Text>
                <Text style={styles.description}>{describeLeanPeak(peak)}</Text>
              </View>
            </HudPanel>
            <HudButton variant="secondary" label="VOLVER AL DETALLE" icon="arrow-left" onPress={() => navigation.goBack()} height={52} />
          </>
        ) : ride && !profile ? (
          <Text style={styles.error}>Esta rodada no tiene datos de inclinación.</Text>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  column: { flex: 1, gap: 12, paddingHorizontal: MARGIN, paddingTop: 8, paddingBottom: 12 },
  mapPanel: { flex: 1, minHeight: 160 },
  // The bend in lime (data), ringed in white to stand out on the orange route.
  peakMarker: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 3,
    borderColor: colors.text,
    backgroundColor: colors.data,
  },
  card: { paddingHorizontal: 14, paddingVertical: 14 },
  where: { color: colors.data, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },
  description: { marginTop: 6, color: colors.text, fontSize: 17, lineHeight: 23 },
  loading: { marginTop: 80 },
  error: { color: colors.textMuted, fontSize: 15 },
});
