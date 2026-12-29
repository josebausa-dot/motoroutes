import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from '../../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HudButton } from '../../../components/hud/HudButton';
import { HudField, HudFieldBox, HudFieldRow } from '../../../components/hud/HudField';
import { HudHeader } from '../../../components/hud/HudHeader';
import { InUseTag } from './MotorcycleCard';
import type { MotorcycleForm } from './useMotorcycleForm';
import { colors } from '../../../shared/theme';
import { useCompactLayout } from '../../../hooks/useCompactLayout';

interface MotorcycleFormViewProps {
  isEditing: boolean;
  isLoading: boolean;
  form: MotorcycleForm;
  onChange: (field: keyof MotorcycleForm, value: string) => void;
  error: string | null;
  isSaving: boolean;
  onSave: () => void;
  onClose: () => void;
  /** Editing only: whether this is the motorcycle in use, and its actions. */
  inUse: boolean;
  onMarkInUse: () => void;
  onDelete: () => void;
}

/**
 * "Añadir moto" / "Editar moto" (Figma "Editar moto"), shown as the
 * MotorcycleForm screen: one HUD box per field and GUARDAR in orange.
 */
export function MotorcycleFormView(props: MotorcycleFormViewProps) {
  const { isEditing, isLoading, form, onChange, error, isSaving, onSave, onClose } = props;
  const compact = useCompactLayout();
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior="padding">
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          <HudHeader
            title={isEditing ? 'Editar moto' : 'Añadir moto'}
            code="05"
            section={isEditing ? 'INVENTARIO / FICHA' : 'INVENTARIO / NUEVA MOTO'}
            compact={compact}
            onBack={isSaving ? () => undefined : onClose}
            backLabel="Cerrar"
          />
          <HudField label="MARCA" accessibilityLabel="Marca" autoCapitalize="words" maxLength={40} placeholder="Ej. Honda" value={form.brand} onChangeText={(value) => onChange('brand', value)} />
          <HudField label="MODELO" accessibilityLabel="Modelo" autoCapitalize="words" maxLength={40} placeholder="Ej. CB650R" value={form.model} onChangeText={(value) => onChange('model', value)} />
          <HudFieldRow>
            <HudField label="AÑO" accessibilityLabel="Año" keyboardType="number-pad" maxLength={4} placeholder={`${new Date().getFullYear()}`} value={form.year} onChangeText={(value) => onChange('year', value)} />
            <HudField
              label="KILÓMETROS"
              accessibilityLabel="Kilometraje actual"
              keyboardType="decimal-pad"
              placeholder="0"
              value={form.odometerKm}
              onChangeText={(value) => onChange('odometerKm', value.replace(',', '.'))}
            />
          </HudFieldRow>
          <HudField label="MATRÍCULA" accessibilityLabel="Matrícula" autoCapitalize="characters" maxLength={12} placeholder="Opcional" value={form.plate} onChangeText={(value) => onChange('plate', value)} />
          {isEditing && !isLoading ? <InUseBox {...props} /> : null}
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <HudButton
            label={isEditing ? 'GUARDAR CAMBIOS' : 'GUARDAR EN GARAJE'}
            busy={isSaving}
            disabled={isLoading}
            onPress={onSave}
            style={styles.save}
          />
          {isEditing && !isLoading ? (
            <HudButton
              label="ELIMINAR MOTO"
              accessibilityLabel={`Eliminar ${`${form.brand} ${form.model}`.trim()}`}
              variant="secondary"
              destructive
              icon="trash-can-outline"
              disabled={isSaving}
              onPress={props.onDelete}
            />
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Editing: "● EN USO" and what it means, or the button to make it the motorcycle in use. */
function InUseBox({ form, inUse, isSaving, onMarkInUse }: MotorcycleFormViewProps) {
  const name = `${form.brand} ${form.model}`.trim();
  if (inUse) {
    return (
      <HudFieldBox label="MÁQUINA ACTIVA" tone="data" style={styles.inUseBox}>
        <View style={styles.inUseRow}>
          <InUseTag />
          <Text style={styles.inUseText}>Salida la elige por defecto.</Text>
        </View>
        <Text style={styles.inUseBody}>Esta moto suma los kilómetros de tus salidas.</Text>
      </HudFieldBox>
    );
  }
  return (
    <HudButton
      label="USAR ESTA MOTO"
      accessibilityLabel={`Usar ${name} como moto en uso`}
      variant="secondary"
      icon="check-circle-outline"
      disabled={isSaving}
      onPress={onMarkInUse}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 12, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 },
  inUseBox: { paddingBottom: 12 },
  inUseRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  inUseText: { flex: 1, color: colors.textMuted, fontSize: 13 },
  inUseBody: { marginTop: 6, color: colors.text, fontSize: 15, lineHeight: 21 },
  error: { color: colors.dangerText, fontSize: 13, lineHeight: 18 },
  save: { marginTop: 8 },
});
