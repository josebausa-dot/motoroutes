import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { colors } from '../shared/theme';

const VIEWBOX_WIDTH = 158;
const VIEWBOX_HEIGHT = 108;

const hidden = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

/**
 * The garage motorcycle (docs/design/moto-garaje.svg), `width` points wide, in
 * one colour. The wheels are rings, so whatever is behind shows through the hubs.
 * Decorative: the text next to it says what it is.
 */
export function MotoLogo({ width, color = colors.primary }: { width: number; color?: string }) {
  return (
    <Svg
      testID="moto-logo"
      width={width}
      height={(width * VIEWBOX_HEIGHT) / VIEWBOX_WIDTH}
      viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
      {...hidden}
    >
      {/* Wheels: 28 outer radius, 16 inner, as in the SVG. */}
      <Circle cx={28} cy={79.5} r={22} stroke={color} strokeWidth={12} fill="none" />
      <Circle cx={130} cy={79.5} r={22} stroke={color} strokeWidth={12} fill="none" />
      {/* Swingarm and chain line */}
      <Path d="M61 47.5L28 79.5L73 65.5" stroke={color} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {/* Tank, seat and engine */}
      <Path d="M10 25.5H48L60 33.5L69 21.5L88 15.5L105 22.5L116 41.5L96 50.5L83 70.5H63L48 48.5L23 40.5L10 25.5Z" fill={color} />
      {/* Fork and handlebar */}
      <Path d="M98 5.5H111L130 79.5" stroke={color} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

interface MotoBadgeProps {
  /** Side of the square in points. */
  size: number;
  /** The motorcycle in use: a small lime ✓ seal in the corner. */
  inUse?: boolean;
  /** Soft lime glow around it (the big one of the empty garage). */
  halo?: boolean;
}

/**
 * Figma "Logo de moto", option D: the orange motorcycle in a dark rounded square
 * with a soft lime border and a lime ground line under the wheels.
 */
export function MotoBadge({ size, inUse = false, halo = false }: MotoBadgeProps) {
  const seal = Math.round(size * 0.27);
  const line = Math.max(2, Math.round(size * 0.025));
  return (
    <View
      testID={inUse ? 'moto-badge-in-use' : 'moto-badge'}
      {...hidden}
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.26),
          borderWidth: size >= 96 ? 1.5 : 1,
          paddingBottom: Math.round(size * 0.15),
        },
        halo && styles.halo,
      ]}
    >
      <MotoLogo width={Math.round(size * 0.7)} />
      <View
        style={[
          styles.ground,
          { width: Math.round(size * 0.78), height: line, borderRadius: line / 2, bottom: Math.round(size * 0.12) },
        ]}
      />
      {inUse ? (
        <View
          testID="moto-badge-seal"
          style={[
            styles.seal,
            { width: seal, height: seal, borderRadius: seal / 2, top: Math.round(size * 0.07), left: Math.round(size * 0.07) },
          ]}
        >
          <Svg width={seal * 0.62} height={seal * 0.62} viewBox="0 0 24 24">
            <Path d="M5 12.5L10 17.5L19 7.5" stroke={colors.onData} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </Svg>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    borderColor: colors.dataBorder,
    backgroundColor: colors.surface,
  },
  // iOS shadow in lime: a soft glow, as in the empty garage of Figma.
  halo: {
    shadowColor: colors.data,
    shadowOpacity: 0.28,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 0 },
  },
  ground: { position: 'absolute', backgroundColor: colors.data },
  seal: { position: 'absolute', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.data },
});
