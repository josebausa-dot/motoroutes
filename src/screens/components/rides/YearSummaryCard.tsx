import type { ComponentRef, Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudLabel } from '../../../components/hud/HudLabel';
import { HudPanel } from '../../../components/hud/HudPanel';
import { formatEuros, formatKilometres, formatMinutes, formatRideDistance, MONTHS } from '../../../shared/lib/format';
import { colors, fonts } from '../../../shared/theme';
import type { YearComparison, YearSummary } from '../../../utils/yearSummary';

/** The card is 4:5, the shape of the image that is shared (1080 × 1350). */
export const SUMMARY_CARD_RATIO = 4 / 5;

/** Hours in the saddle: "45 min", "3 h 20 min" or, from 10 h, "37 h". */
export function formatSaddleTime(seconds: number): string {
  return seconds >= 10 * 3600 ? `${Math.round(seconds / 3600)} h` : formatMinutes(seconds / 60);
}

/** "▲ 12 %", "▼ 8 %" or "= 0 %": the change against the year before. */
export function formatChange(percent: number): string {
  return `${percent > 0 ? '▲' : percent < 0 ? '▼' : '='} ${Math.abs(percent)} %`;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The small figures of the card: only those with data, in this order. */
export function summaryCells(summary: YearSummary): { label: string; value: string }[] {
  const cells: ({ label: string; value: string } | null)[] = [
    { label: 'SALIDAS', value: String(summary.rides) },
    { label: 'EN MOTO', value: formatSaddleTime(summary.durationSeconds) },
    summary.longest ? { label: 'LA MÁS LARGA', value: `${formatRideDistance(summary.longest.distanceKm)} km` } : null,
    summary.maxSpeedKmh !== null ? { label: 'VEL. MÁXIMA', value: `${Math.round(summary.maxSpeedKmh)} km/h` } : null,
    summary.maxLeanDeg !== null ? { label: 'INCLINACIÓN MÁX.', value: `${Math.round(summary.maxLeanDeg)}°` } : null,
    summary.topMonth ? { label: 'MEJOR MES', value: capitalize(MONTHS[summary.topMonth.month]) } : null,
    summary.topMotorcycle ? { label: 'MOTO', value: summary.topMotorcycle.name } : null,
    summary.fuel ? { label: 'GASOLINA', value: formatEuros(summary.fuel.euros) } : null,
  ];
  return cells.filter((cell): cell is { label: string; value: string } => cell !== null);
}

interface YearSummaryCardProps {
  summary: YearSummary;
  comparison: YearComparison | null;
  width: number;
  /** The card's view, to capture it as an image. */
  ref?: Ref<ComponentRef<typeof View>>;
  /** Once laid out (the copy drawn for the image is captured then). */
  onLayout?: () => void;
  testID?: string;
}

/**
 * The year in one HUD card (the image to share): "MR // RESUMEN 2026", the km in
 * lime, the rest of the figures and the change in km against the year before.
 * Only figures: no map and no places.
 */
export function YearSummaryCard({ summary, comparison, width, ref, onLayout, testID }: YearSummaryCardProps) {
  const cells = summaryCells(summary);
  const empty = summary.rides === 0;
  // Everything grows with the card, so an iPhone SE (343 pt) and the image look the same.
  const scale = width / 400;
  const sized = (fontSize: number) => ({ fontSize: fontSize * scale, lineHeight: fontSize * scale * 1.12 });
  return (
    // collapsable={false}: a real native view, so it can be captured as an image.
    <View ref={ref} testID={testID} collapsable={false} onLayout={onLayout} style={{ width, height: width / SUMMARY_CARD_RATIO }}>
      <HudPanel corners={['tr', 'bl']} cut={18 * scale} style={[styles.card, { padding: 20 * scale, gap: 10 * scale }]}>
        <View style={styles.top}>
          <HudLabel code="03" text={`RESUMEN ${summary.year}`} />
          <Text maxFontSizeMultiplier={1} style={styles.brand}>MOTOROUTES</Text>
        </View>
        <Text maxFontSizeMultiplier={1} style={[styles.title, sized(30)]}>{empty ? `Sin salidas en ${summary.year}` : 'Tu año en moto'}</Text>

        {!empty ? (
          <>
            <View accessible accessibilityLabel={`${formatKilometres(summary.distanceKm)} kilómetros`} style={styles.kmRow}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} maxFontSizeMultiplier={1} style={[styles.km, sized(84)]}>
                {formatKilometres(summary.distanceKm)}
              </Text>
              <Text maxFontSizeMultiplier={1} style={styles.kmUnit}>KM</Text>
            </View>
            <View style={[styles.grid, { rowGap: 10 * scale }]}>
              {cells.map((cell) => (
                <View key={cell.label} accessible accessibilityLabel={`${cell.label}: ${cell.value}`} style={styles.cell}>
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1} style={[styles.value, sized(26)]}>
                    {cell.value}
                  </Text>
                  <Text numberOfLines={1} maxFontSizeMultiplier={1} style={styles.label}>{cell.label}</Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <Text maxFontSizeMultiplier={1.3} style={styles.emptyText}>Graba una salida y aquí verás tus kilómetros del año.</Text>
        )}

        <View style={styles.footer}>
          {comparison?.distanceKm !== null && comparison?.distanceKm !== undefined ? (
            <Text maxFontSizeMultiplier={1} style={[styles.change, comparison.distanceKm < 0 && styles.changeDown]}>
              {`${formatChange(comparison.distanceKm)} KM VS ${comparison.previousYear}`}
            </Text>
          ) : <View />}
          <Text maxFontSizeMultiplier={1} style={styles.disclaimer}>Calculado en el móvil</Text>
        </View>
      </HudPanel>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  brand: { color: colors.primary, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.2 },
  // Italic letters lean right: a little room so the last one is not clipped.
  title: { paddingRight: 6, color: colors.title, fontFamily: fonts.display, textTransform: 'uppercase' },
  kmRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  km: { flexShrink: 1, paddingRight: 6, color: colors.data, fontFamily: fonts.figures },
  kmUnit: { marginBottom: 12, color: colors.data, fontFamily: fonts.mono, fontSize: 14, letterSpacing: 1 },
  grid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start' },
  cell: { width: '50%', paddingRight: 10, gap: 2 },
  value: { paddingRight: 4, color: colors.text, fontFamily: fonts.figures },
  label: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 0.8 },
  emptyText: { flex: 1, color: colors.textMuted, fontSize: 15, lineHeight: 21 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.metal, paddingTop: 8 },
  change: { color: colors.data, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.6 },
  changeDown: { color: colors.textMuted },
  disclaimer: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 10 },
});
