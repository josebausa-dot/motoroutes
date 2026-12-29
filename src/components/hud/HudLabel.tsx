import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '../Text';
import { colors, fonts } from '../../shared/theme';

/** The brand mark of HUD labels ("MR // 01"). */
export const HUD_MARK = 'MR //';

export interface HudLabelProps {
  /** The code after the mark ("01", "ON"); without it, no mark. */
  code?: string;
  /** The rest of the label ("COCKPIT / GRABACIÓN"). */
  text: string;
  tone?: 'data' | 'muted' | 'action';
  style?: StyleProp<ViewStyle>;
}

const toneColors = { data: colors.data, muted: colors.textMuted, action: colors.primary } as const;

/** HUD label in mono capitals (Figma "FR // 01   COCKPIT / GRABACIÓN"; here MR). */
export function HudLabel({ code, text, tone = 'data', style }: HudLabelProps) {
  const color = toneColors[tone];
  return (
    <View
      accessible
      accessibilityLabel={text.toLowerCase().replace(/ \/ /g, ', ')}
      style={[styles.row, style]}
    >
      {code ? <Text maxFontSizeMultiplier={1.3} style={[styles.text, { color }]}>{`${HUD_MARK} ${code}`}</Text> : null}
      <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.text, styles.rest, { color }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  text: { fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  rest: { flexShrink: 1 },
});
