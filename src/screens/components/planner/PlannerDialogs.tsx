import { KeyboardAvoidingView, Modal, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../../../components/Text';
import { HudButton, HudField, HudModalCard } from '../../../components/hud';
import { plannerStyles as styles } from './plannerStyles';

interface SavePlanModalProps {
  visible: boolean;
  name: string;
  onChangeName: (name: string) => void;
  error: string | null;
  busy: boolean;
  onSave: () => void;
  onClose: () => void;
}

/**
 * "Guardar ruta": names the calculated route and saves it on the device.
 * iPhone: centred, and it moves up for the keyboard. Android: a Modal is a window
 * of its own, which some phones shrink for the keyboard and others do not, so the
 * card goes at the top, above where the keyboard appears (HudField keeps the
 * name field at its own height there).
 */
export function SavePlanModal({ visible, name, onChangeName, error, busy, onSave, onClose }: SavePlanModalProps) {
  const disabled = busy || !name.trim();
  const android = Platform.OS === 'android';
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        testID="save-plan-backdrop"
        style={[styles.modalBackdrop, android && [androidStyles.backdrop, { paddingTop: insets.top + 16 }]]}
        behavior={android ? undefined : 'padding'}
      >
        <HudModalCard title="Guardar ruta" code="02" label="PLANIFICAR / GUARDAR" onClose={onClose} closeDisabled={busy}>
          <Text style={styles.modalDescription}>Elige un nombre para tu ruta planificada.</Text>
          <HudField
            label="NOMBRE"
            accessibilityLabel="Nombre de la ruta planificada"
            autoCapitalize="sentences"
            maxLength={60}
            placeholder="Ej. Vuelta por la sierra"
            value={name}
            onChangeText={onChangeName}
            onSubmitEditing={onSave}
            returnKeyType="done"
            editable={!busy}
          />
          {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
          <View style={styles.actions}>
            <HudButton variant="secondary" label="Cancelar" disabled={busy} onPress={onClose} height={52} style={styles.actionButton} />
            <HudButton label="Guardar" busy={busy} disabled={disabled} onPress={onSave} height={52} style={styles.actionButton} />
          </View>
        </HudModalCard>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const androidStyles = StyleSheet.create({
  backdrop: { justifyContent: 'flex-start' },
});
