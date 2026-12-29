import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudButton } from '../../../components/hud/HudButton';
import { HudField } from '../../../components/hud/HudField';
import { HudModalCard } from '../../../components/hud/HudModalCard';
import type { Motorcycle } from '../../../types/motorcycle';
import type { RecordedRoute } from '../../../types/route';
import { formatDuration } from '../../../shared/lib/format';
import { colors, fonts } from '../../../shared/theme';

interface SaveRideFormProps {
  ride: RecordedRoute | null;
  motorcycle: Motorcycle | null;
  name: string;
  onChangeName: (name: string) => void;
  error: string | null;
  isSaving: boolean;
  onSave: () => void;
  onClose: () => void;
}

/** "Guarda tu recorrido": names the finished ride and saves it (content of the SaveRide screen), in a HUD card. */
export function SaveRideForm(props: SaveRideFormProps) {
  const { ride, motorcycle, isSaving } = props;
  const canSave = !isSaving && !!props.name.trim();
  return (
    <HudModalCard title="Guarda tu recorrido" code="01" label="RUTA FINALIZADA" onClose={props.onClose}>
      <HudField
        label="NOMBRE DE LA RUTA"
        accessibilityLabel="Nombre de la ruta"
        autoCapitalize="sentences"
        maxLength={60}
        onChangeText={props.onChangeName}
        onSubmitEditing={props.onSave}
        placeholder="Ej. Vuelta por la sierra"
        returnKeyType="done"
        value={props.name}
        boxStyle={styles.field}
      />
      {ride ? (
        <Text style={styles.summary}>
          {ride.distanceKm.toFixed(2)} km ·{' '}
          {formatDuration(ride.durationSeconds)}
          {motorcycle ? ` · ${motorcycle.brand} ${motorcycle.model}` : ''}
        </Text>
      ) : null}
      {props.error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {props.error}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <HudButton label="AHORA NO" variant="secondary" disabled={isSaving} onPress={props.onClose} />
        <HudButton label="GUARDAR RUTA" disabled={!canSave && !isSaving} busy={isSaving} onPress={props.onSave} style={styles.save} />
      </View>
    </HudModalCard>
  );
}

const styles = StyleSheet.create({
  field: { flex: 0 },
  summary: { color: colors.data, fontFamily: fonts.mono, fontSize: 12 },
  error: { color: colors.dangerText, fontSize: 13, lineHeight: 19 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  save: { flex: 1 },
});
