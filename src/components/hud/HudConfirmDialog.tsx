import { Modal, StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import { colors, fontWeights } from '../../shared/theme';
import { HudButton } from './HudButton';
import { HudPanel } from './HudPanel';

export interface HudConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** Deleting: the confirm button in red. */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * HUD confirmation (Figma "Rodadas · Confirmar eliminación"): a panel over the
 * dimmed screen with the question, what it means and two buttons.
 */
export function HudConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = 'CANCELAR',
  destructive = false,
  onConfirm,
  onCancel,
}: HudConfirmDialogProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <HudPanel style={styles.panel} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.buttons}>
            <HudButton variant="secondary" label={cancelLabel} onPress={onCancel} height={52} style={styles.button} />
            <HudButton
              variant={destructive ? 'danger' : 'action'}
              label={confirmLabel}
              onPress={onConfirm}
              height={52}
              style={styles.button}
            />
          </View>
        </HudPanel>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', backgroundColor: colors.backdrop, paddingHorizontal: 20 },
  panel: { gap: 12, padding: 20 },
  title: { color: colors.text, fontSize: 22, fontWeight: fontWeights.bold },
  message: { color: colors.text, fontSize: 15, lineHeight: 21, marginBottom: 12 },
  buttons: { flexDirection: 'row', gap: 10 },
  button: { flex: 1 },
});
