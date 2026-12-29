import { StyleSheet } from 'react-native';
import { Text } from './Text';
import { avatarInitial } from '../services/account/accountService';
import { colors, fonts } from '../shared/theme';
import { HudPanel } from './hud/HudPanel';

/**
 * The rider's initial in lime on a cut square (Figma "Detalle de quedada");
 * screen readers get the name from its context.
 */
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <HudPanel
      corners={['tr']}
      cut={Math.max(6, Math.round(size * 0.22))}
      fill={colors.dataSurface}
      borderColor={colors.dataBorder}
      style={[styles.box, { width: size, height: size }]}
    >
      <Text
        accessibilityElementsHidden
        importantForAccessibility="no"
        maxFontSizeMultiplier={1}
        style={[styles.initial, { fontSize: Math.round(size * 0.5) }]}
      >
        {avatarInitial(name)}
      </Text>
    </HudPanel>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  initial: { paddingRight: 2, color: colors.data, fontFamily: fonts.figures },
});
