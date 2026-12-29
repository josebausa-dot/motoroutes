import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudPanel } from '../../../components/hud/HudPanel';
import {
  BEHIND_KM_OPTIONS,
  saveGroupAlertSettings,
  STOPPED_MINUTES_OPTIONS,
  useGroupAlertSettings,
} from '../../../services/groupRides/live/groupAlertSettings';
import { colors, fonts } from '../../../shared/theme';

interface ChoiceRowProps<T extends number> {
  title: string;
  options: readonly T[];
  value: T;
  unit: string;
  spokenUnit: string;
  onChange: (value: T) => void;
}

function ChoiceRow<T extends number>({ title, options, value, unit, spokenUnit, onChange }: ChoiceRowProps<T>) {
  return (
    <View style={styles.choiceBlock}>
      <Text style={styles.choiceTitle}>{title}</Text>
      <View accessibilityRole="radiogroup" style={styles.choices}>
        {options.map((option) => {
          const selected = option === value;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`${title}: ${option} ${spokenUnit}`}
              onPress={() => onChange(option)}
              style={({ pressed }) => [styles.choice, selected && styles.choiceSelected, pressed && styles.pressed]}
            >
              <Text maxFontSizeMultiplier={1.2} style={[styles.choiceText, selected && styles.choiceTextSelected]}>{`${option} ${unit}`}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * "Avisos del grupo" in Controles de salida: when this phone warns that someone
 * dropped behind the rider ahead of them, or stands still. Kept on the phone.
 */
export function GroupAlertSettingsPanel() {
  const settings = useGroupAlertSettings();
  return (
    <HudPanel corners={['tr']} cut={10} fill={colors.surface} style={styles.panel}>
      <Text style={styles.title}>Avisos del grupo</Text>
      <Text style={styles.detail}>En una salida en grupo, cuándo te avisa este móvil (también en voz alta).</Text>
      <ChoiceRow
        title="SE QUEDA ATRÁS MÁS DE"
        options={BEHIND_KM_OPTIONS}
        value={settings.behindKm}
        unit="km"
        spokenUnit="kilómetros"
        onChange={(behindKm) => void saveGroupAlertSettings({ behindKm })}
      />
      <ChoiceRow
        title="PARADO MÁS DE"
        options={STOPPED_MINUTES_OPTIONS}
        value={settings.stoppedMinutes}
        unit="min"
        spokenUnit="minutos"
        onChange={(stoppedMinutes) => void saveGroupAlertSettings({ stoppedMinutes })}
      />
    </HudPanel>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  title: { color: colors.title, fontSize: 16, fontWeight: '700' },
  detail: { color: colors.textMuted, fontSize: 12, lineHeight: 16 },
  choiceBlock: { gap: 6 },
  choiceTitle: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  choices: { flexDirection: 'row', gap: 8 },
  choice: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderTopRightRadius: 8,
    backgroundColor: colors.panel,
  },
  choiceSelected: { borderColor: colors.primary, backgroundColor: colors.primarySurface },
  choiceText: { color: colors.text, fontFamily: fonts.mono, fontSize: 13 },
  choiceTextSelected: { color: colors.primary },
  pressed: { opacity: 0.7 },
});
