import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import Svg, { Line } from 'react-native-svg';
import { HudPanel } from '../../../components/hud/HudPanel';
import { HelmetLogo } from '../../../components/HelmetLogo';
import { colors, fonts } from '../../../shared/theme';

const STRIPES = Array.from({ length: 14 }, (_, index) => index * 36 - 120);

/**
 * The first screen's panel (Figma "Bienvenida"): metal diagonal stripes, the
 * MotoRoutes helmet in the middle and a short lime bar. Decorative.
 */
export function WelcomeHelmetPanel({ helmetSize }: { helmetSize: number }) {
  return (
    <HudPanel corners={['tr']} clipContent style={styles.panel}>
      <Svg
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        width="100%"
        height="100%"
        viewBox="0 0 400 240"
        preserveAspectRatio="xMidYMid slice"
        style={StyleSheet.absoluteFill}
      >
        {STRIPES.map((x) => (
          <Line key={x} x1={x} y1={240} x2={x + 200} y2={0} stroke={colors.metal} strokeWidth={1} opacity={0.6} />
        ))}
        <Line x1={276} y1={206} x2={316} y2={150} stroke={colors.data} strokeWidth={8} />
      </Svg>
      <Text style={styles.label}>MR / CADA CURVA CUENTA</Text>
      <View style={styles.helmet}>
        <HelmetLogo size={helmetSize} />
      </View>
    </HudPanel>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1, minHeight: 110, backgroundColor: colors.panel },
  label: { position: 'absolute', top: 12, left: 14, color: colors.text, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  helmet: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 16 },
});
