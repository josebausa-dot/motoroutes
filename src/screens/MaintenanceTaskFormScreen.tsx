import DateTimePicker from '@react-native-community/datetimepicker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Alert, StyleSheet } from 'react-native';
import { Text } from '../components/Text';
import { HudFieldBox } from '../components/hud/HudField';
import type { GarageStackParamList } from '../navigation/types';
import { formatKilometres } from '../shared/lib/format';
import { colors } from '../shared/theme';
import { FormField, FormRow, FormSheet, FormTextButton, formTextStyles } from './components/maintenance/FormParts';
import { useTaskForm } from './components/maintenance/useTaskForm';

type MaintenanceTaskFormScreenProps = NativeStackScreenProps<GarageStackParamList, 'MaintenanceTaskForm'>;

/** Add a maintenance task of the rider's own, or edit one (default ones too). */
export default function MaintenanceTaskFormScreen({ navigation, route }: MaintenanceTaskFormScreenProps) {
  const { motorcycleId, taskId } = route.params;
  const form = useTaskForm(motorcycleId, taskId, () => navigation.goBack());
  // The last time cannot be in the future; read once (render stays pure).
  const [today] = useState(() => new Date());

  const confirm = (title: string, message: string, button: string, onConfirm: () => void, destructive = false) =>
    Alert.alert(title, message, [
      { text: 'Cancelar', style: 'cancel' },
      { text: button, style: destructive ? 'destructive' : 'default', onPress: onConfirm },
    ]);

  const footer = form.isEdit ? (
    <>
      <FormTextButton
        label="Marcar como hecha hoy"
        disabled={form.saving}
        onPress={() => confirm(
          `¿${form.fields.name} hecho hoy?`,
          `Vuelve a empezar desde ${formatKilometres(form.odometerKm ?? 0)} km y la fecha de hoy.`,
          'Hecho',
          form.markDone,
        )}
      />
      <FormTextButton
        label="Eliminar tarea"
        danger
        disabled={form.saving}
        onPress={() => confirm('¿Eliminar tarea?', `«${form.fields.name}» dejará de seguirse.`, 'Eliminar', form.remove, true)}
      />
    </>
  ) : null;

  return (
    <FormSheet
      title={form.isEdit ? 'Editar tarea' : 'Nueva tarea'}
      section={form.isEdit ? 'GARAJE / TAREA' : 'GARAJE / NUEVA TAREA'}
      onClose={() => navigation.goBack()}
      onSave={form.save}
      saving={form.saving || form.loading}
      error={form.error}
      footer={footer}
    >
      <FormField
        label="TAREA"
        placeholder="Ej. Ajuste de válvulas"
        autoCapitalize="sentences"
        maxLength={40}
        value={form.fields.name}
        onChangeText={(value) => form.update('name', value)}
      />
      <FormRow>
        <FormField label="CADA (KM)" keyboardType="number-pad" placeholder="6000" value={form.fields.intervalKm} onChangeText={(value) => form.update('intervalKm', value)} />
        <FormField label="CADA (MESES)" keyboardType="number-pad" placeholder="12" value={form.fields.intervalMonths} onChangeText={(value) => form.update('intervalMonths', value)} />
      </FormRow>
      <Text style={formTextStyles.hint}>Rellena uno de los dos o ambos: avisa con lo que llegue antes.</Text>
      <Text style={formTextStyles.section}>ÚLTIMA VEZ</Text>
      <FormRow>
        <FormField label="KM" keyboardType="number-pad" value={form.fields.lastDoneKm} onChangeText={(value) => form.update('lastDoneKm', value)} />
        <HudFieldBox label="FECHA" style={styles.dateField}>
          <DateTimePicker
            testID="picker-last-done"
            accessibilityLabel="Fecha de la última vez"
            value={form.fields.lastDoneDate}
            mode="date"
            display="compact"
            locale="es-ES"
            themeVariant="dark"
            accentColor={colors.primary}
            maximumDate={today}
            onChange={(_event, date) => {
              if (date) form.update('lastDoneDate', date);
            }}
            style={styles.picker}
          />
        </HudFieldBox>
      </FormRow>
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  dateField: { flex: 1, minWidth: 0, alignItems: 'flex-start', paddingBottom: 8 },
  picker: { marginLeft: -8 },
});
