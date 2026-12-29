import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import Svg, { Line, Polyline } from 'react-native-svg';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { HudPanel } from '../../../components/hud/HudPanel';
import { colors, fonts } from '../../../shared/theme';
import { describeLeanPeak, type LeanChartSample, type LeanProfile } from '../../../utils/leanProfile';

const CHART_HEIGHT = 88;

/** "INCLINACIÓN MÁXIMA 42°" with "IZQ. 42° / DER. 39°" (Figma "Rodadas · Detalle e inclinación"). */
export function LeanMaxPanel({ profile, compact = false }: { profile: LeanProfile; compact?: boolean }) {
  const max = Math.round(Math.max(profile.maxLeftDeg, profile.maxRightDeg));
  const left = Math.round(profile.maxLeftDeg);
  const right = Math.round(profile.maxRightDeg);
  const size = compact ? 40 : 52;
  return (
    <HudPanel style={styles.panel}>
      <View
        accessible
        accessibilityLabel={`Inclinación máxima: ${max} grados. Izquierda ${left}, derecha ${right}`}
        style={styles.maxRow}
      >
        <View>
          <Text style={styles.label}>INCLINACIÓN MÁXIMA</Text>
          <Text maxFontSizeMultiplier={1} style={[styles.maxValue, { fontSize: size, lineHeight: Math.round(size * 1.08) }]}>{max}°</Text>
        </View>
        <Text style={styles.sides}>IZQ. {left}° / DER. {right}°</Text>
      </View>
    </HudPanel>
  );
}

/** Pieces of the line between the stretches without lean (they stay as gaps). */
function chartSegments(series: LeanChartSample[], width: number, scaleDeg: number): string[] {
  const segments: string[] = [];
  let current: string[] = [];
  const step = series.length > 1 ? width / (series.length - 1) : 0;
  series.forEach((sample, index) => {
    if (sample.leanDeg === null) {
      if (current.length > 0) segments.push(current.join(' '));
      current = [];
      return;
    }
    // Left lean (negative) goes up, as the Figma legend says.
    const y = CHART_HEIGHT / 2 + (sample.leanDeg / scaleDeg) * (CHART_HEIGHT / 2 - 4);
    current.push(`${(index * step).toFixed(1)},${y.toFixed(1)}`);
  });
  if (current.length > 0) segments.push(current.join(' '));
  // A single point still shows, as a short dash.
  return segments.map((segment) => (segment.includes(' ') ? segment : `${segment} ${segment}`));
}

/** "INCLINACIÓN A LO LARGO DE LA RUTA": left up, right down, in lime. */
export function LeanChart({ profile }: { profile: LeanProfile }) {
  const [width, setWidth] = useState(0);
  const peakSide = profile.peak.leanDeg < 0 ? 'izquierda' : 'derecha';
  const scaleDeg = Math.max(30, Math.ceil(Math.max(profile.maxLeftDeg, profile.maxRightDeg) / 10) * 10);
  return (
    <HudPanel style={styles.panel}>
      <Text style={styles.label}>INCLINACIÓN A LO LARGO DE LA RUTA</Text>
      <Text style={styles.legend}>↑ IZQUIERDA  /  ↓ DERECHA</Text>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Gráfico de inclinación a lo largo de ${Math.round(profile.totalKm)} km. La mayor, ${Math.round(Math.abs(profile.peak.leanDeg))} grados a la ${peakSide} en el kilómetro ${Math.round(profile.peak.km)}`}
        testID="lean-chart"
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={styles.chart}
      >
        {width > 0 ? (
          <Svg width={width} height={CHART_HEIGHT}>
            {[4, CHART_HEIGHT / 2, CHART_HEIGHT - 4].map((y) => (
              <Line key={y} x1={0} x2={width} y1={y} y2={y} stroke={colors.metal} strokeWidth={1} />
            ))}
            {chartSegments(profile.series, width, scaleDeg).map((points, index) => (
              <Polyline key={index} points={points} fill="none" stroke={colors.data} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            ))}
          </Svg>
        ) : null}
      </View>
    </HudPanel>
  );
}

/** "TU CURVA MÁS TUMBADA": km · place, the lean and its speed, and "Ver en el mapa ›". */
export function LeanPeakCard({ profile, place, onOpenMap }: { profile: LeanProfile; place: string | null; onOpenMap: () => void }) {
  const where = [`km ${Math.round(profile.peak.km)}`, place].filter(Boolean).join(' · ');
  return (
    <HudPanel style={styles.panel}>
      <Text style={[styles.label, styles.limeLabel]}>TU CURVA MÁS TUMBADA</Text>
      <View accessible style={styles.peakText}>
        <Text style={styles.peakLine}>{where}</Text>
        <Text style={styles.peakLine}>{describeLeanPeak(profile.peak)}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ver la curva más tumbada en el mapa"
        hitSlop={8}
        onPress={onOpenMap}
        style={({ pressed }) => [styles.link, pressed && styles.pressed]}
      >
        <Text style={styles.linkText}>Ver en el mapa</Text>
        <MaterialCommunityIcons name="chevron-right" size={18} color={colors.primary} />
      </Pressable>
    </HudPanel>
  );
}

const styles = StyleSheet.create({
  panel: { paddingHorizontal: 14, paddingVertical: 12, gap: 6 },
  label: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  limeLabel: { color: colors.data },
  maxRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  maxValue: { color: colors.data, fontFamily: fonts.figures, fontVariant: ['tabular-nums'], paddingRight: 4 },
  sides: { color: colors.data, fontFamily: fonts.mono, fontSize: 12, marginBottom: 6 },
  legend: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11 },
  chart: { height: CHART_HEIGHT, marginTop: 4 },
  peakText: { gap: 2 },
  peakLine: { color: colors.text, fontSize: 16, lineHeight: 22 },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 2 },
  linkText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  pressed: { opacity: 0.7 },
});
