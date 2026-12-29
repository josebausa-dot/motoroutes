import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import Svg, { Path } from 'react-native-svg';
import { colors, fonts, MIN_TOUCH_SIZE } from '../../shared/theme';
import { HudLabel } from './HudLabel';

export interface HudHeaderProps {
  title: string;
  /** Module code for the label ("01" → "MR // 01"). */
  code: string;
  /** The rest of the label ("COCKPIT / LISTO"). */
  section: string;
  /** Low screens (iPhone SE): a smaller title, so the content keeps its room. */
  compact?: boolean;
  /** A screen opened from another: an orange "‹" on the right goes back, instead of the bars. */
  onBack?: () => void;
  backLabel?: string;
  /** Long names (a ride): up to two lines. */
  lines?: 1 | 2;
  /** In place of the bars: a control of the module (the account in Quedadas). */
  accessory?: ReactNode;
}

/**
 * Module header (Figma "Cabecera de módulo"): the HUD label, the title in Barlow
 * Condensed, the mark of two diagonal bars, a short orange line and a metal rule.
 */
export function HudHeader({ title, code, section, compact = false, onBack, backLabel = 'Volver', lines = 1, accessory }: HudHeaderProps) {
  const titleSize = (compact ? 40 : 56) * (lines === 2 ? 0.72 : 1);
  return (
    <View style={styles.header}>
      <HudLabel code={code} text={section} />
      <View style={styles.titleRow}>
        <Text
          accessibilityRole="header"
          numberOfLines={lines}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          maxFontSizeMultiplier={1}
          style={[styles.title, { fontSize: titleSize, lineHeight: Math.round(titleSize * 1.08) }]}
        >
          {title}
        </Text>
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={backLabel}
            hitSlop={8}
            onPress={onBack}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          >
            <MaterialCommunityIcons name="chevron-left" size={32} color={colors.primary} />
          </Pressable>
        ) : accessory ?? <DiagonalBars height={compact ? 24 : 34} />}
      </View>
      <View style={styles.rule}>
        <View style={styles.accent} />
      </View>
    </View>
  );
}

/** Two parallel diagonal bars, orange and metal (decorative). */
function DiagonalBars({ height }: { height: number }) {
  const width = height * 1.6;
  const bar = height * 0.55;
  return (
    <Svg
      testID="hud-header-bars"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      width={width}
      height={height}
    >
      <Path d={`M 0 ${height} L ${height} 0 L ${height + bar} 0 L ${bar} ${height} Z`} fill={colors.primary} />
      <Path d={`M ${bar * 1.6} ${height} L ${height + bar * 1.6} 0 L ${width} 0 L ${width} ${height * 0.2} L ${bar * 1.6 + bar * 0.9} ${height} Z`} fill={colors.metal} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  header: { gap: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  // Italic letters lean right: a little room so the last one is not clipped.
  title: { flexShrink: 1, paddingRight: 6, color: colors.title, fontFamily: fonts.display, letterSpacing: 0.5, textTransform: 'uppercase' },
  back: { width: MIN_TOUCH_SIZE, height: MIN_TOUCH_SIZE, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  rule: { height: 1, backgroundColor: colors.metal, marginTop: 2 },
  accent: { width: 56, height: 3, marginTop: -1, backgroundColor: colors.primary },
});
