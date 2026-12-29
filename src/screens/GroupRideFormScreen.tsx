import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { KeyboardAvoidingView, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
import MapView, { Marker } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HudButton } from '../components/hud/HudButton';
import { HudField, HudFieldBox } from '../components/hud/HudField';
import { HudHeader } from '../components/hud/HudHeader';
import { HudPanel } from '../components/hud/HudPanel';
import type { GroupRidesStackParamList } from '../navigation/types';
import { formatRideDistance } from '../shared/lib/format';
import { shareMessage } from '../services/groupRides/groupRideText';
import { colors, fonts } from '../shared/theme';
import { DateTimeFields } from './components/groupRides/DateTimeFields';
import { GROUP_RIDE_NAME_MAX, useGroupRideForm } from './components/groupRides/useGroupRideForm';
import { useCompactLayout } from '../hooks/useCompactLayout';
import { platformMapProps } from '../shared/mapPlatform';

type GroupRideFormScreenProps = NativeStackScreenProps<GroupRidesStackParamList, 'GroupRideForm'>;

/**
 * Figma "Nueva quedada": name, date, time, meeting point on the map and an
 * optional saved route, each in its HUD box. CREAR Y COMPARTIR creates it,
 * opens it and the share sheet. The same form edits a ride (rideId).
 */
export default function GroupRideFormScreen({ navigation, route }: GroupRideFormScreenProps) {
  const form = useGroupRideForm(route.params);
  const compact = useCompactLayout();

  const submit = async () => {
    const saved = await form.save();
    if (!saved) return;
    navigation.goBack();
    if (form.isEdit) return;
    navigation.navigate('GroupRideDetail', { rideId: saved.id });
    if (saved.ride) void Share.share({ message: shareMessage(saved.ride) });
  };

  const meeting = form.meeting;
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <HudHeader
            title={form.isEdit ? 'Editar quedada' : 'Nueva quedada'}
            code="04"
            section={form.isEdit ? 'RED / EDITAR EVENTO' : 'RED / NUEVO EVENTO'}
            compact={compact}
            onBack={() => navigation.goBack()}
            backLabel="Cerrar"
          />

          <HudField
            label="NOMBRE"
            accessibilityLabel="Nombre de la quedada"
            placeholder="Ruta de los puertos"
            value={form.name}
            onChangeText={form.setName}
            maxLength={GROUP_RIDE_NAME_MAX}
            autoCapitalize="sentences"
            returnKeyType="done"
          />

          <DateTimeFields value={form.startsAt} onChange={form.setStartsAt} />
          {!form.dateValid ? <Text accessibilityRole="alert" style={styles.hint}>Esa hora ya ha pasado.</Text> : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Punto de encuentro: ${meeting?.name ?? 'sin elegir'}`}
            accessibilityHint="Elige el punto de encuentro en el mapa"
            onPress={() => navigation.navigate('MeetingPointPicker', meeting
              ? { ...meeting.coordinate, name: meeting.name }
              : undefined)}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <HudPanel corners={['tr']} cut={10} clipContent>
              <View style={styles.boxText}>
                <Text style={styles.label}>PUNTO DE ENCUENTRO</Text>
                <View style={styles.valueRow}>
                  <Text numberOfLines={1} style={[styles.value, !meeting && styles.placeholder]}>{meeting?.name ?? 'Elígelo en el mapa'}</Text>
                  <Text style={styles.chevron}>›</Text>
                </View>
              </View>
              {meeting ? (
                <View pointerEvents="none" style={styles.preview}>
                  <MapView
                    style={StyleSheet.absoluteFill}
                    region={{ ...meeting.coordinate, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
                    scrollEnabled={false}
                    zoomEnabled={false}
                    rotateEnabled={false}
                    pitchEnabled={false}
                    userInterfaceStyle="dark"
                    {...platformMapProps()}
                    showsPointsOfInterests={false}
                  >
                    <Marker coordinate={meeting.coordinate} pinColor={colors.primary} tracksViewChanges={false} />
                  </MapView>
                </View>
              ) : null}
            </HudPanel>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Ruta, opcional: ${form.route ? form.route.name : 'sin ruta'}`}
            accessibilityHint="Elige una de tus rutas guardadas"
            onPress={() => navigation.navigate('GroupRideRoutePicker')}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <HudFieldBox label="RUTA (OPCIONAL)" style={styles.box}>
              <View style={styles.valueRow}>
                <Text numberOfLines={1} style={[styles.value, !form.route && styles.placeholder]}>
                  {form.route ? `${form.route.name} · ${formatRideDistance(form.route.route.distanceKm)} km` : form.loadingRoute ? 'Cargando…' : 'Sin ruta'}
                </Text>
                <Text style={styles.chevron}>›</Text>
              </View>
            </HudFieldBox>
          </Pressable>

          <HudFieldBox label="PRIVACIDAD / UBICACIÓN" tone="data" style={styles.box}>
            <Text style={styles.noticeText}>
              Solo verán la quedada quienes tengan el código. Se borra del servidor 30 días después de la fecha.
              {form.route ? ' De la ruta solo se comparte una línea simplificada, los km y el estilo.' : ''}
            </Text>
          </HudFieldBox>

          {form.error ? <Text accessibilityRole="alert" style={styles.error}>{form.error}</Text> : null}
          <HudButton
            label={form.isEdit ? 'GUARDAR CAMBIOS' : 'CREAR Y COMPARTIR'}
            disabled={!form.canSave}
            busy={form.busy}
            onPress={() => void submit()}
            style={styles.primary}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { gap: 12, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 32 },
  box: { paddingBottom: 12 },
  boxText: { gap: 4, paddingHorizontal: 12, paddingVertical: 10 },
  label: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  valueRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  value: { flex: 1, color: colors.text, fontSize: 18, fontWeight: '600' },
  placeholder: { color: colors.textSubtle },
  hint: { color: colors.warningText, fontSize: 13 },
  preview: { height: 110 },
  chevron: { color: colors.primary, fontSize: 26 },
  noticeText: { marginTop: 4, color: colors.text, fontSize: 15, lineHeight: 21 },
  error: { color: colors.warningText, fontSize: 14, textAlign: 'center' },
  primary: { marginTop: 8 },
  pressed: { opacity: 0.75 },
});
