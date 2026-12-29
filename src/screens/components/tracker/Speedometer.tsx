import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import Svg, { Line } from 'react-native-svg';
import { colors, fonts } from '../../../shared/theme';
import {
  litSegments,
  SPEEDOMETER_INTRO_MS,
  SPEEDOMETER_SEGMENTS,
  SPEEDOMETER_SWEEP_DEGREES,
  speedometerFraction,
} from './trackerLayout';

/** The arc starts at the bottom left and ends at the bottom right, open at the bottom. */
const START_DEGREES = 90 + (360 - SPEEDOMETER_SWEEP_DEGREES) / 2;

/** Height of the speedometer for its width: the arc is open at the bottom. */
export function speedometerHeight(size: number): number {
  const radius = size / 2 - 2;
  // The ends of the arc are its lowest points.
  const lowest = Math.sin((START_DEGREES * Math.PI) / 180) * radius;
  return Math.ceil(size / 2 + lowest + 4);
}

/** One segment of the arc: a short radial line, from the inner to the outer radius. */
export function segmentLine(size: number, index: number) {
  const center = size / 2;
  const outer = center - 4;
  const inner = outer * 0.8;
  const degrees = START_DEGREES + ((index + 0.5) * SPEEDOMETER_SWEEP_DEGREES) / SPEEDOMETER_SEGMENTS;
  const radians = (degrees * Math.PI) / 180;
  const at = (radius: number) => ({ x: center + radius * Math.cos(radians), y: center + radius * Math.sin(radians) });
  const from = at(inner);
  const to = at(outer);
  return { x1: from.x, y1: from.y, x2: to.x, y2: to.y };
}

/**
 * Start sweep (Figma "Arranque"): the arc fills and empties once when Salida
 * opens. With Reduce Motion it does not run: the arc shows the real state.
 * The speed figure is never hidden.
 */
function useIntroSweep(): number {
  const [intro, setIntro] = useState(0);
  useEffect(() => {
    let frame: number | null = null;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (reduced || cancelled) return;
      const started = Date.now();
      const step = () => {
        const t = Math.min(1, (Date.now() - started) / SPEEDOMETER_INTRO_MS);
        setIntro(t < 0.5 ? t * 2 : (1 - t) * 2);
        if (t < 1 && !cancelled) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    }).catch(() => undefined);
    return () => {
      cancelled = true;
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, []);
  return intro;
}

interface SpeedometerProps {
  /** Width in pt; the height follows (see speedometerHeight). */
  size: number;
  speedKmh: number | null;
}

/** Segmented speedometer (Figma "Salida · Grabando"): 30 segments over 240° that light up with the speed. */
export function Speedometer({ size, speedKmh }: SpeedometerProps) {
  const intro = useIntroSweep();
  const lit = litSegments(Math.max(speedometerFraction(speedKmh), intro));
  const speedText = speedKmh === null ? '--' : String(Math.round(speedKmh));
  const height = speedometerHeight(size);
  const fontSize = Math.round(size * 0.42);
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={speedKmh === null ? 'Velocidad sin datos' : `Velocidad ${speedText} kilómetros por hora`}
      style={[styles.dial, { width: size, height }]}
    >
      <Svg width={size} height={height} style={StyleSheet.absoluteFill}>
        {Array.from({ length: SPEEDOMETER_SEGMENTS }, (_, index) => (
          <Line
            key={index}
            testID={index < lit ? 'speedometer-segment-lit' : 'speedometer-segment'}
            {...segmentLine(size, index)}
            stroke={index < lit ? colors.primary : colors.metal}
            strokeWidth={Math.max(3, size / 30)}
          />
        ))}
      </Svg>
      <View style={[styles.reading, { top: size * 0.2 }]}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1}
          style={[styles.speed, { fontSize, lineHeight: Math.round(fontSize * 1.05), maxWidth: size * 0.64 }]}
        >
          {speedText}
        </Text>
        <Text maxFontSizeMultiplier={1.2} style={styles.unit}>KM/H</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dial: { alignItems: 'center' },
  reading: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  speed: {
    // Italic digits lean right: a little room so the last one is not clipped.
    paddingRight: 6,
    // The big speed stays pure white: the one figure read at a glance, in the sun.
    color: colors.textBright,
    fontFamily: fonts.figures,
    fontVariant: ['tabular-nums'],
  },
  unit: { marginTop: -2, color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
});
