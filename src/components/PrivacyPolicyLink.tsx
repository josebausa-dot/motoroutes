import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Linking, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from './Text';
import { colors, fonts, MIN_TOUCH_SIZE } from '../shared/theme';

/** The published privacy policy (docs/PRIVACIDAD.md); also in App Store Connect. */
export const PRIVACY_POLICY_URL = 'https://wool-vest-010.notion.site/PRIVACIDAD-58b73ff18e8782e4a09c01913325db64';

/** "POLÍTICA DE PRIVACIDAD ↗" in orange mono, as HUD links: opens the published policy in the browser. */
export function PrivacyPolicyLink({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint="Se abre en el navegador"
      hitSlop={8}
      onPress={() => {
        Linking.openURL(PRIVACY_POLICY_URL).catch(() => undefined);
      }}
      style={({ pressed }) => [styles.link, style, pressed && styles.pressed]}
    >
      <Text style={styles.text}>Política de privacidad</Text>
      <MaterialCommunityIcons name="arrow-top-right" size={14} color={colors.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { minHeight: MIN_TOUCH_SIZE, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4 },
  text: { color: colors.primaryText, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' },
  pressed: { opacity: 0.7 },
});
