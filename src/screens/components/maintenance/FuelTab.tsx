import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import Svg, { Rect } from 'react-native-svg';
import { HudPanel } from '../../../components/hud/HudPanel';
import { formatDayMonth, formatDecimal, formatEuros, formatKilometres } from '../../../shared/lib/format';
import { colors, fonts } from '../../../shared/theme';
import type { FuelLog } from '../../../types/maintenance';
import { averageConsumption, averagePrice, monthlySpend, newestFirst, spentInMonth, type MonthSpend } from '../../../utils/fuel';

interface FuelTabProps {
  logs: FuelLog[];
  now: Date;
  onOpenLog: (logId: string) => void;
}

/**
 * Figma "Repostajes MT-07": average consumption, this month and €/l in one HUD
 * panel, spend per month and the last refuels with the total in lime.
 */
export function FuelTab({ logs, now, onOpenLog }: FuelTabProps) {
  const consumption = averageConsumption(logs);
  const price = averagePrice(logs);
  const month = spentInMonth(logs, now);
  const sorted = newestFirst(logs);
  // Km since the refuel before (by odometer), for "13,2 l · 286 km".
  const byOdometer = [...logs].sort((first, second) => first.odometerKm - second.odometerKm);
  const kmSince = (log: FuelLog) => {
    const index = byOdometer.findIndex((item) => item.id === log.id);
    return index > 0 ? log.odometerKm - byOdometer[index - 1].odometerKm : null;
  };

  return (
    <View style={styles.tab}>
      <HudPanel corners={['tr']} cut={10} style={styles.stats}>
        <Stat value={consumption === null ? '--' : formatDecimal(consumption, 1)} label="L/100 KM" />
        <View style={styles.divider} />
        <Stat value={`${Math.round(month)} €`} label="ESTE MES" />
        <View style={styles.divider} />
        <Stat value={price === null ? '--' : formatDecimal(price, 2)} label="€/L MEDIO" />
      </HudPanel>
      {consumption === null ? (
        <Text style={styles.hint}>El consumo real sale entre dos repostajes con el depósito lleno.</Text>
      ) : null}

      <SpendChart months={monthlySpend(logs, now)} />

      <Text style={styles.section}>ÚLTIMOS REPOSTAJES</Text>
      {sorted.length === 0 ? <Text style={styles.hint}>Aún no hay repostajes. Pulsa REPOSTAR al llenar el depósito.</Text> : null}
      {sorted.map((log) => {
        const km = kmSince(log);
        const detail = `${formatDecimal(log.liters, 1)} l${km !== null && km > 0 ? ` · ${formatKilometres(km)} km` : ''}`;
        return (
          <Pressable
            key={log.id}
            accessibilityRole="button"
            accessibilityLabel={`${formatDayMonth(log.date, now)}, ${log.station || 'gasolinera sin nombre'}: ${formatEuros(log.totalEuros)}, ${detail}`}
            accessibilityHint="Edita el repostaje"
            onPress={() => onOpenLog(log.id)}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <HudPanel corners={['tr']} cut={10} style={styles.logRow}>
              <Text style={styles.logDate}>{formatDayMonth(log.date, now)}</Text>
              <View style={styles.logText}>
                <Text numberOfLines={1} style={styles.station}>{log.station || 'Sin gasolinera'}</Text>
                <Text numberOfLines={1} style={styles.muted}>{detail}</Text>
              </View>
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.euros}>{formatEuros(log.totalEuros)}</Text>
            </HudPanel>
          </Pressable>
        );
      })}
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.stat}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={styles.statValue}>{value}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const CHART_HEIGHT = 76;

/** GASTO POR MES: one bar per month, this month in lime (react-native-svg, no chart library). */
export function SpendChart({ months }: { months: MonthSpend[] }) {
  const [width, setWidth] = useState(0);
  const max = Math.max(...months.map((month) => month.total), 1);
  const slot = width / months.length;
  const barWidth = Math.min(28, slot * 0.6);
  const summary = months.map((month) => `${month.label} ${Math.round(month.total)} €`).join(', ');
  return (
    <View accessible accessibilityLabel={`Gasto por mes: ${summary}`}>
      <HudPanel corners={['tr']} cut={10} style={styles.chartCard}>
      <Text style={styles.statLabel}>GASTO POR MES</Text>
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={styles.chart}>
        {width > 0 ? (
          <Svg width={width} height={CHART_HEIGHT}>
            {months.map((month, index) => {
              // An empty month still shows a sliver, so the axis reads as months.
              const height = Math.max(3, (month.total / max) * CHART_HEIGHT);
              return (
                <Rect
                  key={month.label}
                  testID={`bar-${month.label}`}
                  x={index * slot + (slot - barWidth) / 2}
                  y={CHART_HEIGHT - height}
                  width={barWidth}
                  height={height}
                  rx={4}
                  fill={month.current ? colors.data : colors.dataBorder}
                />
              );
            })}
          </Svg>
        ) : null}
      </View>
      <View style={styles.labels}>
        {months.map((month) => (
          <Text key={month.label} style={[styles.monthLabel, month.current && styles.monthCurrent]}>{month.label}</Text>
        ))}
      </View>
      </HudPanel>
    </View>
  );
}

const styles = StyleSheet.create({
  tab: { gap: 10 },
  stats: { flexDirection: 'row', alignItems: 'stretch', gap: 10, paddingHorizontal: 12, paddingVertical: 12 },
  divider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.metal },
  stat: { flex: 1, minWidth: 0, gap: 4 },
  statValue: { paddingRight: 4, color: colors.data, fontFamily: fonts.figures, fontSize: 34 },
  statLabel: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 0.6 },
  hint: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  chartCard: { gap: 8, padding: 12 },
  chart: { height: CHART_HEIGHT },
  labels: { flexDirection: 'row' },
  monthLabel: { flex: 1, color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, textAlign: 'center' },
  monthCurrent: { color: colors.data },
  section: { marginTop: 8, color: colors.data, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },
  logRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10 },
  pressed: { opacity: 0.75 },
  logDate: { width: 48, color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11 },
  logText: { flex: 1, minWidth: 0, gap: 4 },
  station: { color: colors.text, fontSize: 15, fontWeight: '700' },
  muted: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11 },
  euros: { paddingRight: 2, color: colors.data, fontFamily: fonts.figures, fontSize: 22 },
});
