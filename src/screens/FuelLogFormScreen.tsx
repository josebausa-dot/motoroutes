import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ActivityIndicator, Alert, StyleSheet, Switch, View } from 'react-native';
import { Text } from '../components/Text';
import { HudFieldBox } from '../components/hud/HudField';
import { useLocation } from '../components/LocationProvider';
import type { GarageStackParamList } from '../navigation/types';
import { formatDecimal } from '../shared/lib/format';
import { colors, fonts } from '../shared/theme';
import { FormField, FormRow, FormSheet, FormTextButton, FormValue, formTextStyles } from './components/maintenance/FormParts';
import { useFuelLogForm } from './components/maintenance/useFuelLogForm';

type FuelLogFormScreenProps = NativeStackScreenProps<GarageStackParamList, 'FuelLogForm'>;

/** Figma "Repostar": a new refuel, or one from the list to correct or delete. */
export default function FuelLogFormScreen({ navigation, route }: FuelLogFormScreenProps) {
  const { motorcycleId, fuelLogId } = route.params;
  const { location } = useLocation();
  const here = location ? { latitude: location.coords.latitude, longitude: location.coords.longitude } : null;
  const form = useFuelLogForm(motorcycleId, fuelLogId, here, () => navigation.goBack());

  const confirmDelete = () =>
    Alert.alert('¿Eliminar repostaje?', 'Se borrará para siempre y el consumo se recalculará.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: form.remove },
    ]);

  return (
    <FormSheet
      title={form.isEdit ? 'Editar repostaje' : 'Repostar'}
      section={form.isEdit ? 'GARAJE / REPOSTAJE' : 'GARAJE / NUEVO REPOSTAJE'}
      onClose={() => navigation.goBack()}
      onSave={form.save}
      saving={form.saving || form.loading}
      error={form.error}
      footer={form.isEdit ? <FormTextButton label="Eliminar repostaje" danger disabled={form.saving} onPress={confirmDelete} /> : null}
    >
      {form.loading ? <ActivityIndicator color={colors.primary} /> : null}
      <FormRow>
        <FormField
          label="LITROS"
          keyboardType="decimal-pad"
          placeholder="13,2"
          value={form.fields.liters}
          onChangeText={(value) => form.update('liters', value)}
          style={styles.figure}
        />
        <FormField
          label="TOTAL (€)"
          keyboardType="decimal-pad"
          placeholder="21,40"
          value={form.fields.total}
          onChangeText={(value) => form.update('total', value)}
          style={styles.figure}
        />
      </FormRow>
      <FormRow>
        <FormValue label="€ / LITRO" value={form.price === null ? '--' : `${formatDecimal(form.price, 3)} (calculado)`} />
        <FormField
          label="ODÓMETRO"
          keyboardType="number-pad"
          value={form.fields.odometer}
          onChangeText={(value) => form.update('odometer', value)}
          style={styles.figure}
        />
      </FormRow>
      <FormField
        label="GASOLINERA"
        note={form.stationSuggested ? 'cerca de ti' : null}
        placeholder="Opcional"
        maxLength={60}
        value={form.fields.station}
        onChangeText={(value) => form.update('station', value)}
      />
      <HudFieldBox label={form.fields.fullTank ? '✓ DEPÓSITO LLENO' : 'DEPÓSITO'} tone={form.fields.fullTank ? 'data' : 'muted'}>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Depósito lleno</Text>
          <Switch
            accessibilityLabel="Depósito lleno"
            value={form.fields.fullTank}
            onValueChange={(value) => form.update('fullTank', value)}
            trackColor={{ true: colors.data, false: colors.border }}
          />
        </View>
        <Text style={[formTextStyles.hint, styles.hint]}>Con el depósito lleno, la app calcula el consumo real entre dos repostajes.</Text>
      </HudFieldBox>
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  // Figures typed by the rider, in lime like the rest of the data.
  figure: { color: colors.data, fontFamily: fonts.figures, fontSize: 24, fontWeight: undefined },
  switchRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  switchLabel: { color: colors.text, fontSize: 16, fontWeight: '600' },
  hint: { paddingBottom: 10 },
});
