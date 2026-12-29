import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '../Text';
import { colors, fonts } from '../../shared/theme';
import { HudIconButton } from './HudIconButton';
import { HudLabel } from './HudLabel';
import { HudPanel } from './HudPanel';

export interface HudModalCardProps {
  title: string;
  /** Module code and the rest of the label ("01", "COCKPIT / CONTROLES"). */
  code: string;
  label: string;
  /** The X in the corner; without it, the card closes from its own buttons. */
  onClose?: () => void;
  closeDisabled?: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * The card of a dialog or sheet (HUD rules, no exact Figma screen): a cut-corner
 * panel with the mono label, the title in Barlow Condensed and the X.
 */
export function HudModalCard({ title, code, label, onClose, closeDisabled = false, children, style, testID }: HudModalCardProps) {
  return (
    <HudPanel testID={testID} accessibilityViewIsModal corners={['tr', 'bl']} style={[styles.card, style]}>
      <View style={styles.header}>
        <View style={styles.titles}>
          <HudLabel code={code} text={label} />
          <Text accessibilityRole="header" numberOfLines={2} maxFontSizeMultiplier={1.2} style={styles.title}>{title}</Text>
        </View>
        {onClose ? <HudIconButton icon="close" label="Cerrar" disabled={closeDisabled} onPress={onClose} /> : null}
      </View>
      {children}
    </HudPanel>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14, padding: 18 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  titles: { flex: 1, minWidth: 0, gap: 6 },
  // Italic letters lean right: a little room so the last one is not clipped.
  title: { paddingRight: 6, color: colors.title, fontFamily: fonts.display, fontSize: 30, lineHeight: 34, textTransform: 'uppercase' },
});
