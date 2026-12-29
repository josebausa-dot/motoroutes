import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudPanel } from '../../../components/hud/HudPanel';
import type { GroupRideResponse } from '../../../types/groupRide';
import { colors, MIN_TOUCH_SIZE } from '../../../shared/theme';

interface ResponseButtonsProps {
  response: GroupRideResponse | null;
  disabled?: boolean;
  onRespond: (answer: 'going' | 'not_going') => void;
}

/** VOY / NO VOY (Figma): the chosen one filled in orange; while unanswered, VOY in lime. */
export function ResponseButtons({ response, disabled = false, onRespond }: ResponseButtonsProps) {
  return (
    <View style={styles.row}>
      {(['going', 'not_going'] as const).map((answer) => {
        const selected = response === answer;
        const suggested = answer === 'going' && response === 'pending';
        return (
          <Pressable
            key={answer}
            accessibilityRole="button"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onRespond(answer)}
            style={({ pressed }) => [styles.button, disabled && styles.disabled, pressed && styles.pressed]}
          >
            <HudPanel
              corners={['br']}
              cut={8}
              fill={selected ? colors.primary : colors.panel}
              borderColor={selected ? colors.primary : suggested ? colors.dataBorder : colors.border}
              style={styles.shape}
            >
              <Text style={[styles.text, suggested && styles.suggestedText, selected && styles.selectedText]}>
                {answer === 'going' ? 'VOY' : 'NO VOY'}
              </Text>
            </HudPanel>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  button: { flex: 1 },
  shape: { minHeight: MIN_TOUCH_SIZE + 4, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.75 },
  text: { color: colors.text, fontSize: 16, fontWeight: '700', letterSpacing: 0.6 },
  suggestedText: { color: colors.data },
  selectedText: { color: colors.onPrimary },
});
