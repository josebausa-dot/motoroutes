import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudHeader } from '../../../components/hud/HudHeader';
import { HudLabel } from '../../../components/hud/HudLabel';
import { HudPanel } from '../../../components/hud/HudPanel';
import { formatKilometres } from '../../../shared/lib/format';
import { colors, fonts, fontWeights } from '../../../shared/theme';
import { useCompactLayout } from '../../../hooks/useCompactLayout';

interface RidesHeaderProps {
  rideCount: number;
  totalDistanceKm: number;
  error: string | null;
  onRetry: () => void;
  /** Opens Resumen anual; the entry only shows with rides. */
  onOpenSummary?: () => void;
}

/**
 * Top of Rodadas (Figma "Rodadas · Historial"): the module header, one HUD panel
 * with the total km in lime and the number of rides, and TU HISTORIAL.
 */
export function RidesHeader({ rideCount, totalDistanceKm, error, onRetry, onOpenSummary }: RidesHeaderProps) {
  const compact = useCompactLayout();
  return (
    <View style={styles.header}>
      <HudHeader title="Rodadas" code="03" section="REGISTRO / HISTORIAL" compact={compact} />
      <HudPanel style={styles.summary}>
        <HudLabel text="ODÓMETRO / HISTORIAL" />
        <View style={styles.summaryRow}>
          <SummaryFigure value={formatKilometres(totalDistanceKm)} label="KM TOTALES" lime compact={compact} />
          <View style={styles.summaryDivider} />
          <SummaryFigure value={String(rideCount)} label="SALIDAS" compact={compact} />
        </View>
      </HudPanel>
      {error ? (
        <View style={styles.errorCard}>
          <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retryButton}>
            <Text style={styles.retryText}>REINTENTAR</Text>
          </Pressable>
        </View>
      ) : null}
      {rideCount > 0 && onOpenSummary ? <YearSummaryEntry onPress={onOpenSummary} /> : null}
      {rideCount > 0 ? (
        <View style={styles.sectionRow}>
          <Text style={styles.sectionLabel}>TU HISTORIAL</Text>
          <Text style={styles.sectionLabel}>ORDEN / RECIENTES</Text>
        </View>
      ) : null}
    </View>
  );
}

/** "MR // 03  RESUMEN 2026 ›": the entry to Resumen anual, under the odometer. */
function YearSummaryEntry({ onPress }: { onPress: () => void }) {
  const year = new Date().getFullYear();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Resumen anual ${year}`}
      accessibilityHint="Tus kilómetros, salidas y récords del año"
      onPress={onPress}
      style={({ pressed }) => pressed && styles.entryPressed}
    >
      <HudPanel corners={['tr']} cut={10} style={styles.entry}>
        <View style={styles.entryText}>
          <HudLabel code="03" text={`RESUMEN ${year}`} />
          <Text style={styles.entryHint}>Tu año en moto, para compartir</Text>
        </View>
        <Ionicons name="chevron-forward" size={22} color={colors.primary} />
      </HudPanel>
    </Pressable>
  );
}

/** A summary figure: the kilometres in lime (data); the number of rides in white, so it is not too much. */
function SummaryFigure({ value, label, lime = false, compact }: { value: string; label: string; lime?: boolean; compact: boolean }) {
  const fontSize = lime ? (compact ? 52 : 68) : (compact ? 40 : 52);
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={lime ? styles.kmFigure : styles.countFigure}>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.5}
        maxFontSizeMultiplier={1}
        style={[styles.summaryValue, { fontSize, lineHeight: Math.round(fontSize * 1.05) }, lime && styles.lime]}
      >
        {value}
      </Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

/** While loading: a spinner. Afterwards, with no rides: how to get the first one. */
export function RidesEmpty({ isLoading }: { isLoading: boolean }) {
  if (isLoading) {
    return <ActivityIndicator color={colors.primary} size="large" style={styles.loading} />;
  }
  return (
    <View style={styles.emptyState}>
      <Ionicons name="flag-outline" size={34} color={colors.primary} />
      <Text style={styles.emptyTitle}>Aún no hay rodadas</Text>
      <Text style={styles.emptyBody}>
        Graba tu próximo recorrido desde Salida y guárdalo para verlo aquí.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: 16, marginBottom: 12 },
  summary: { gap: 10, padding: 16 },
  summaryRow: { flexDirection: 'row', alignItems: 'stretch', gap: 16 },
  summaryDivider: { width: 1, backgroundColor: colors.metal },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 10 },
  entryText: { flex: 1, gap: 4 },
  entryHint: { color: colors.textMuted, fontSize: 14 },
  entryPressed: { opacity: 0.7 },
  kmFigure: { flex: 2, minWidth: 0, gap: 4 },
  countFigure: { flex: 1, minWidth: 0, gap: 4, justifyContent: 'flex-end' },
  summaryValue: { paddingRight: 6, color: colors.text, fontFamily: fonts.figures, fontVariant: ['tabular-nums'] },
  lime: { color: colors.data },
  summaryLabel: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  sectionLabel: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  loading: { marginTop: 44 },
  emptyState: { alignItems: 'center', paddingHorizontal: 16, paddingVertical: 36 },
  emptyTitle: { marginTop: 16, color: colors.text, fontSize: 17, fontWeight: fontWeights.bold, textAlign: 'center' },
  emptyBody: { marginTop: 8, color: colors.textMuted, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  errorCard: {
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    backgroundColor: colors.dangerSurface,
    padding: 16,
  },
  errorText: { color: colors.dangerText, fontSize: 13, lineHeight: 19 },
  retryButton: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: 6 },
  retryText: { color: colors.primaryText, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
});
