import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Switch, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudButton } from '../../../components/hud/HudButton';
import { HudLabel } from '../../../components/hud/HudLabel';
import { HudPanel } from '../../../components/hud/HudPanel';
import { readVoiceAlerts } from '../../../services/groupRides/live/groupLiveSession';
import { colors, fonts, MIN_TOUCH_SIZE } from '../../../shared/theme';

interface GroupShareConsentProps {
  visible: boolean;
  /** Members who said VOY, without the rider. */
  others: number;
  onAccept: (voiceAlerts: boolean) => void;
  onCancel: () => void;
}

/**
 * Asked every time before sharing: who sees the position, when it stops, and
 * that nothing is stored. The voice switch is remembered.
 */
export function GroupShareConsent({ visible, others, onAccept, onCancel }: GroupShareConsentProps) {
  const [voice, setVoice] = useState(true);
  useEffect(() => {
    if (!visible) return;
    let active = true;
    void readVoiceAlerts().then((enabled) => {
      if (active) setVoice(enabled);
    });
    return () => {
      active = false;
    };
  }, [visible]);

  const people = others === 1 ? 'la otra persona que va' : `las ${others} personas que van`;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <HudPanel accessibilityViewIsModal corners={['tr']} style={styles.sheet}>
          <HudLabel code="04" text="PRIVACIDAD / UBICACIÓN" />
          <Text accessibilityRole="header" style={styles.title}>Compartir tu ubicación</Text>
          <Text style={styles.body}>
            Mientras grabas la salida, {others > 0 ? people : 'quienes vayan'} a esta quedada verán en su mapa dónde estás y a qué velocidad vas.
          </Text>
          <Text style={styles.body}>
            Se deja de compartir al pausar o terminar la salida, al salir del grupo y, como mucho, 12 horas después de la hora de salida.
            Tu ubicación no se guarda en el servidor: solo se envía a ellos.
          </Text>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Avisos por voz (alguien se para, se queda atrás o pierde la señal)</Text>
            <Switch
              accessibilityLabel="Avisos por voz"
              value={voice}
              onValueChange={setVoice}
              trackColor={{ true: colors.primary, false: colors.border }}
            />
          </View>
          <HudButton label="COMPARTIR Y EMPEZAR" icon="motorbike" onPress={() => onAccept(voice)} />
          <Pressable accessibilityRole="button" onPress={onCancel} style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
            <Text style={styles.secondaryText}>Cancelar</Text>
          </Pressable>
        </HudPanel>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.backdrop, padding: 12, paddingBottom: 32 },
  sheet: { gap: 14, padding: 20 },
  // Italic letters lean right: a little room so the last one is not clipped.
  title: { paddingRight: 6, color: colors.title, fontFamily: fonts.display, fontSize: 30 },
  body: { color: colors.textMuted, fontSize: 15, lineHeight: 22 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  switchLabel: { flex: 1, color: colors.text, fontSize: 15 },
  secondary: { minHeight: MIN_TOUCH_SIZE, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  pressed: { opacity: 0.75 },
});
