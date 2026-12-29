import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { Text } from '../../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HudButton } from '../../../components/hud/HudButton';
import { HudField, HudFieldRow, HudFieldValue } from '../../../components/hud/HudField';
import { HudHeader } from '../../../components/hud/HudHeader';
import { colors, fonts, MIN_TOUCH_SIZE } from '../../../shared/theme';
import { useCompactLayout } from '../../../hooks/useCompactLayout';

interface FormSheetProps {
  title: string;
  /** The rest of the HUD label ("GARAJE / NUEVO REPOSTAJE"). */
  section?: string;
  onClose: () => void;
  children: ReactNode;
  /** GUARDAR at the bottom. */
  onSave: () => void;
  /** Text of the main button (GUARDAR by default; "GUARDAR TAREA"…). */
  saveLabel?: string;
  saving: boolean;
  error: string | null;
  /** Below GUARDAR: "Marcar como hecha hoy", "Eliminar repostaje"… */
  footer?: ReactNode;
}

/**
 * The garage forms (Figma "Repostar", "Añadir tarea"): the module header with
 * "‹" to close, one HUD box per field and GUARDAR in orange.
 */
export function FormSheet({ title, section = 'GARAJE / FICHA', onClose, children, onSave, saveLabel = 'GUARDAR', saving, error, footer }: FormSheetProps) {
  const compact = useCompactLayout();
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior="padding">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <HudHeader
            title={title}
            code="05"
            section={section}
            compact={compact}
            // While it saves, closing would lose the answer: the "‹" waits.
            onBack={saving ? () => undefined : onClose}
            backLabel="Cerrar"
          />
          {children}
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <HudButton label={saveLabel} accessibilityLabel={saveLabel} busy={saving} onPress={onSave} style={styles.save} />
          {footer}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** One field: label in mono over the input, in its HUD box. */
export const FormField = HudField;

/** A read-only value laid out like a field (the € per litre, calculated). */
export const FormValue = HudFieldValue;

/** Two fields side by side. */
export const FormRow = HudFieldRow;

/** A quiet text button under GUARDAR; red when it deletes. */
export function FormTextButton({ label, danger = false, onPress, disabled }: { label: string; danger?: boolean; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}>
      <Text style={[styles.textButtonText, danger && styles.danger]}>{label}</Text>
    </Pressable>
  );
}

/** Small notes under the fields ("Rellena uno de los dos…"). */
export const formTextStyles = StyleSheet.create({
  hint: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  section: { marginTop: 6, color: colors.data, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 12, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 },
  error: { color: colors.dangerText, fontSize: 14 },
  save: { marginTop: 8 },
  pressed: { opacity: 0.7 },
  textButton: { minHeight: MIN_TOUCH_SIZE, alignItems: 'center', justifyContent: 'center' },
  textButtonText: { color: colors.primaryText, fontSize: 15, fontWeight: '700' },
  danger: { color: colors.dangerText },
});
