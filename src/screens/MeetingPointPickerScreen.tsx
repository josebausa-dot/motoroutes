import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { inputMaxFontScale, Text } from '../components/Text';
import MapView, { type Region } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HudButton } from '../components/hud/HudButton';
import { HudFieldBox } from '../components/hud/HudField';
import { HudHeader } from '../components/hud/HudHeader';
import { HudPanel } from '../components/hud/HudPanel';
import { useLocation } from '../components/LocationProvider';
import type { GroupRidesStackParamList } from '../navigation/types';
import { placeNameAt, searchPlaces, type PlaceResult } from '../services/geocodingService';
import type { Coordinate } from '../types/route';
import { colors } from '../shared/theme';
import { useCompactLayout } from '../hooks/useCompactLayout';
import { platformMapProps } from '../shared/mapPlatform';

type MeetingPointPickerScreenProps = NativeStackScreenProps<GroupRidesStackParamList, 'MeetingPointPicker'>;

/** Madrid, when there is neither a previous point nor the rider's position. */
const FALLBACK: Coordinate = { latitude: 40.4168, longitude: -3.7038 };
const NAME_MAX = 80;
/** Wait for the map to stop before asking iOS for the place's name (Apple limits those requests). */
const NAME_DELAY_MS = 700;

/**
 * The meeting point: the rider moves the map under the pin (or searches an
 * address) and the place's name fills in by itself; they can write another.
 */
export default function MeetingPointPickerScreen({ navigation, route }: MeetingPointPickerScreenProps) {
  const { location } = useLocation();
  const params = route.params;
  const compact = useCompactLayout();
  const [initial] = useState<Coordinate>(() =>
    params?.latitude !== undefined && params.longitude !== undefined
      ? { latitude: params.latitude, longitude: params.longitude }
      : location ? { latitude: location.coords.latitude, longitude: location.coords.longitude } : FALLBACK);
  const [center, setCenter] = useState<Coordinate>(initial);
  const [name, setName] = useState(params?.name ?? '');
  const [nameEdited, setNameEdited] = useState(Boolean(params?.name));
  const [naming, setNaming] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const mapRef = useRef<MapView | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const moved = (region: Region) => {
    const point = { latitude: region.latitude, longitude: region.longitude };
    setCenter(point);
    if (nameEdited) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setNaming(true);
      void placeNameAt(point).then((label) => {
        setNaming(false);
        if (label) setName(label);
      });
    }, NAME_DELAY_MS);
  };

  const goTo = (place: PlaceResult) => {
    setResults([]);
    setNameEdited(false);
    mapRef.current?.animateToRegion({ ...place.coordinate, latitudeDelta: 0.01, longitudeDelta: 0.01 }, 400);
  };

  const search = async () => {
    setSearchError(null);
    try {
      const places = await searchPlaces(query);
      if (places.length === 0) setSearchError('No se encontró ese sitio.');
      else if (places.length === 1) goTo(places[0]);
      else setResults(places);
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : 'No se pudo buscar.');
    }
  };

  const trimmed = name.trim();
  const valid = trimmed.length > 0 && trimmed.length <= NAME_MAX;

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <View style={styles.top}>
          <HudHeader
            title="Punto de encuentro"
            code="04"
            section="RED / NUEVO EVENTO"
            compact={compact}
            lines={2}
            onBack={() => navigation.goBack()}
            backLabel="Cerrar"
          />
        </View>
        <HudPanel corners={['tr']} cut={10} style={styles.search}>
          <MaterialCommunityIcons name="magnify" size={20} color={colors.textMuted} />
          <TextInput
            maxFontSizeMultiplier={inputMaxFontScale()}
            accessibilityLabel="Buscar un sitio"
            placeholder="Busca una dirección o un sitio"
            placeholderTextColor={colors.textSubtle}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => void search()}
            returnKeyType="search"
            selectionColor={colors.primary}
            style={styles.searchInput}
          />
        </HudPanel>
        {searchError ? <Text accessibilityRole="alert" style={styles.error}>{searchError}</Text> : null}
        {results.map((place) => (
          <Pressable
            key={`${place.coordinate.latitude},${place.coordinate.longitude}`}
            accessibilityRole="button"
            onPress={() => goTo(place)}
            style={({ pressed }) => [styles.result, pressed && styles.pressed]}
          >
            <Text numberOfLines={2} style={styles.resultText}>{place.label}</Text>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        ))}

        <HudPanel testID="meeting-map-panel" clipContent style={styles.mapBox}>
          <MapView
            ref={mapRef}
            style={StyleSheet.absoluteFill}
            initialRegion={{ ...initial, latitudeDelta: 0.02, longitudeDelta: 0.02 }}
            onRegionChangeComplete={moved}
            userInterfaceStyle="dark"
            {...platformMapProps()}
            showsUserLocation
            accessibilityLabel="Mapa: muévelo para dejar el punto de encuentro bajo el pin"
          />
          {/* The pin stays in the middle; its tip marks the point. */}
          <View pointerEvents="none" style={styles.pinBox}>
            <MaterialCommunityIcons name="map-marker" size={44} color={colors.primary} style={styles.pin} />
          </View>
        </HudPanel>

        <View style={styles.bottom}>
          <HudFieldBox label="NOMBRE DEL SITIO" note={naming ? 'buscando…' : null} style={styles.field}>
            {naming ? <ActivityIndicator size="small" color={colors.textMuted} style={styles.naming} /> : null}
            <TextInput
              maxFontSizeMultiplier={inputMaxFontScale()}
              accessibilityLabel="Nombre del punto de encuentro"
              placeholder="Gasolinera Repsol, Collado Villalba"
              placeholderTextColor={colors.textSubtle}
              value={name}
              onChangeText={(text) => {
                setName(text);
                setNameEdited(text.trim().length > 0);
              }}
              maxLength={NAME_MAX}
              selectionColor={colors.primary}
              style={styles.input}
            />
          </HudFieldBox>
          <HudButton
            label="USAR ESTE PUNTO"
            icon="map-marker-check-outline"
            disabled={!valid}
            onPress={() => navigation.popTo('GroupRideForm', { pickedMeeting: { ...center, name: trimmed } }, { merge: true })}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  top: { paddingHorizontal: 16, paddingTop: 8 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginVertical: 10, paddingHorizontal: 12 },
  searchInput: { flex: 1, minHeight: 48, color: colors.text, fontSize: 16 },
  error: { color: colors.warningText, fontSize: 13, marginHorizontal: 16, marginBottom: 6 },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    marginHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.metal,
  },
  resultText: { flex: 1, color: colors.text, fontSize: 15 },
  chevron: { color: colors.primary, fontSize: 24 },
  mapBox: { flex: 1, minHeight: 180, marginHorizontal: 16, backgroundColor: colors.panel },
  pinBox: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  // The tip of the icon (its bottom) on the centre of the map.
  pin: { marginTop: -44 },
  bottom: { gap: 12, padding: 16 },
  field: { paddingBottom: 8 },
  naming: { position: 'absolute', right: 12, bottom: 16 },
  input: { minHeight: 36, color: colors.text, fontSize: 17, fontWeight: '600', paddingVertical: 4 },
  pressed: { opacity: 0.75 },
});
