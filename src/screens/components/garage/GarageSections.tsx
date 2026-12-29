import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudHeader } from '../../../components/hud/HudHeader';
import { HudPanel } from '../../../components/hud/HudPanel';
import { MotoLogo } from '../../../components/MotoLogo';
import { formatKilometres } from '../../../shared/lib/format';
import type { MotorcycleYearStats } from '../../../services/rideStorage';
import { colors, fonts } from '../../../shared/theme';

/** "Garaje" and how many motorcycles there are, in the HUD label (Figma "Garaje · Inventario"). */
export function GarageHeader({ count, compact = false }: { count: number | null; compact?: boolean }) {
  const section = count === null
    ? 'MÁQUINAS / INVENTARIO'
    : count === 0 ? 'INVENTARIO / SIN MOTOS' : `INVENTARIO / ${count === 1 ? '1 MOTO' : `${count} MOTOS`}`;
  return <HudHeader title="Garaje" code="05" section={section} compact={compact} />;
}

/** Shown when there are no motorcycles yet (Figma "Garaje vacío"). */
export function EmptyGarage({ compact = false }: { compact?: boolean }) {
  return (
    <View style={styles.emptyState}>
      <HudPanel style={styles.emptyPanel}>
        <Text style={styles.emptyLabel}>00 / INVENTARIO</Text>
        {/* Compact (iPhone SE, narrow or large-font Android): a smaller drawing, so the text clears AÑADIR MOTO. */}
        <View style={[styles.emptyLogo, compact && styles.emptyLogoCompact]}>
          <MotoLogo width={compact ? 130 : 190} color={colors.metal} />
        </View>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.noActive, compact && styles.noActiveCompact]}>SIN MOTO ACTIVA</Text>
      </HudPanel>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.emptyTitle, compact && styles.emptyTitleCompact]}>Tu garaje está vacío</Text>
      <Text style={styles.emptyBody}>
        Añade tu moto para sumar los kilómetros de cada salida a su odómetro.
      </Text>
    </View>
  );
}

/** This year's figures for the motorcycle in use (Figma): km, rides and top speed. */
export function GarageYearStats({ stats }: { stats: MotorcycleYearStats }) {
  const top = stats.maxSpeedKmh === null ? '--' : String(Math.round(stats.maxSpeedKmh));
  return (
    <HudPanel testID="garage-year-stats" corners={['tr']} cut={10} style={styles.stats}>
      <YearFigure value={formatKilometres(stats.distanceKm)} label="KM ESTE AÑO" lime />
      <View style={styles.divider} />
      <YearFigure value={String(stats.rides)} label="SALIDAS" />
      <View style={styles.divider} />
      <YearFigure value={top} label="MÁX. KM/H" />
    </HudPanel>
  );
}

function YearFigure({ value, label, lime = false }: { value: string; label: string; lime?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.figure}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1} style={[styles.figureValue, lime && styles.lime]}>
        {value}
      </Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.figureLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  emptyState: { gap: 8 },
  emptyPanel: { padding: 14, gap: 8 },
  emptyLabel: { color: colors.data, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  emptyLogo: { alignItems: 'center', paddingVertical: 12 },
  emptyLogoCompact: { paddingVertical: 4 },
  noActive: { paddingRight: 6, color: colors.title, fontFamily: fonts.display, fontSize: 32 },
  noActiveCompact: { fontSize: 26 },
  emptyTitle: { marginTop: 16, paddingRight: 6, color: colors.title, fontFamily: fonts.display, fontSize: 34 },
  emptyTitleCompact: { marginTop: 8, fontSize: 28 },
  emptyBody: { color: colors.textMuted, fontSize: 16, lineHeight: 22 },
  stats: { flexDirection: 'row', gap: 12, marginTop: 12, paddingHorizontal: 14, paddingVertical: 12 },
  divider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.metal },
  figure: { flex: 1, minWidth: 0, gap: 4 },
  figureValue: { paddingRight: 4, color: colors.text, fontFamily: fonts.figures, fontSize: 34 },
  lime: { color: colors.data },
  figureLabel: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 0.6 },
});
