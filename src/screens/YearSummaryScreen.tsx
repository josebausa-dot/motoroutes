import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../components/Text';
import { HudButton } from '../components/hud/HudButton';
import { HudHeader } from '../components/hud/HudHeader';
import { HudIconButton } from '../components/hud/HudIconButton';
import { HudLabel } from '../components/hud/HudLabel';
import { HudPanel } from '../components/hud/HudPanel';
import { useCompactLayout } from '../hooks/useCompactLayout';
import type { RidesStackParamList } from '../navigation/types';
import { formatDecimal, formatKilometres, formatRideDate, formatRideDistance } from '../shared/lib/format';
import { colors, fonts } from '../shared/theme';
import type { YearComparison, YearSummary } from '../utils/yearSummary';
import { formatChange, YearSummaryCard } from './components/rides/YearSummaryCard';
import { shareCardWidth, useShareYearCard } from './components/rides/useShareYearCard';
import { useYearSummary } from './components/rides/useYearSummary';

type YearSummaryScreenProps = NativeStackScreenProps<RidesStackParamList, 'YearSummary'>;

const MARGIN = 16;
/** The card does not grow past this on big screens (iPad, Android tablets). */
const MAX_CARD_WIDTH = 440;

/**
 * Resumen anual (Rodadas): the year chosen with ‹ ›, its HUD card (the image to
 * share) and, under it, the details and the comparison with the year before.
 * Everything is worked out on the phone; nothing is sent anywhere.
 */
export default function YearSummaryScreen({ navigation }: YearSummaryScreenProps) {
  const compact = useCompactLayout();
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(width - MARGIN * 2, MAX_CARD_WIDTH);
  const state = useYearSummary();
  const { cardRef, preparing, action, error: shareError, notice, share, save, onCardReady } = useShareYearCard(state.year);

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      {preparing && state.summary ? (
        // The copy for the image, at 1080 px, behind the (opaque) scroll view: hidden from the eye and from VoiceOver.
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.shareCopy}>
          <YearSummaryCard
            ref={cardRef}
            testID="year-summary-share-copy"
            summary={state.summary}
            comparison={state.comparison}
            width={shareCardWidth()}
            onLayout={() => void onCardReady()}
          />
        </View>
      ) : null}
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <HudHeader title="Resumen anual" code="03" section="REGISTRO / RESUMEN" compact={compact} onBack={() => navigation.goBack()} />

        <View style={styles.selector}>
          <HudIconButton
            icon="chevron-left"
            label={state.olderYear ? `Ver ${state.olderYear}` : 'No hay años anteriores'}
            disabled={state.olderYear === null}
            onPress={() => state.olderYear && state.chooseYear(state.olderYear)}
            size={44}
          />
          <Text accessibilityRole="header" accessibilityLabel={`Año ${state.year}`} maxFontSizeMultiplier={1} style={styles.year}>
            {state.year}
          </Text>
          <HudIconButton
            icon="chevron-right"
            label={state.newerYear ? `Ver ${state.newerYear}` : 'No hay años posteriores'}
            disabled={state.newerYear === null}
            onPress={() => state.newerYear && state.chooseYear(state.newerYear)}
            size={44}
          />
        </View>

        {state.error ? (
          <View style={styles.errorRow}>
            <Text accessibilityRole="alert" style={styles.error}>{state.error}</Text>
            <Pressable accessibilityRole="button" onPress={() => void state.retry()} style={styles.retry}>
              <Text style={styles.retryText}>REINTENTAR</Text>
            </Pressable>
          </View>
        ) : null}
        {state.isLoading ? <ActivityIndicator color={colors.primary} size="large" style={styles.loading} /> : null}

        {state.summary ? (
          <>
            <View style={styles.cardSlot}>
              <YearSummaryCard summary={state.summary} comparison={state.comparison} width={cardWidth} />
            </View>
            {state.summary.rides > 0 ? (
              <HudButton
                label="COMPARTIR IMAGEN"
                icon="share-variant"
                accessibilityHint="Abre WhatsApp, Instagram y otras apps con la tarjeta como imagen"
                busy={action === 'share'}
                disabled={preparing}
                onPress={share}
              />
            ) : null}
            {state.summary.rides > 0 && save ? (
              <HudButton
                label="GUARDAR EN GALERÍA"
                variant="secondary"
                icon="download"
                accessibilityHint="Guarda la tarjeta como imagen en la galería del móvil"
                busy={action === 'save'}
                disabled={preparing}
                onPress={save}
              />
            ) : null}
            {shareError ? <Text accessibilityRole="alert" style={styles.error}>{shareError}</Text> : null}
            {notice ? <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text> : null}
            <SummaryDetails summary={state.summary} />
            {state.comparison ? <ComparisonPanel comparison={state.comparison} /> : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

/** What does not fit on the card: which ride was the longest, the motorcycle's km and the refuels. */
function SummaryDetails({ summary }: { summary: YearSummary }) {
  const lines = [
    summary.longest
      ? `La más larga: «${summary.longest.name}», ${formatRideDistance(summary.longest.distanceKm)} km, ${formatRideDate(summary.longest.date, 'long')}.`
      : null,
    summary.topMotorcycle
      ? `Moto más usada: ${summary.topMotorcycle.name}, ${formatKilometres(summary.topMotorcycle.distanceKm)} km en ${summary.topMotorcycle.rides} ${summary.topMotorcycle.rides === 1 ? 'salida' : 'salidas'}.`
      : null,
    summary.fuel
      ? `Gasolina: ${formatDecimal(summary.fuel.liters, 1)} l en ${summary.fuel.refuels} ${summary.fuel.refuels === 1 ? 'repostaje' : 'repostajes'}.`
      : null,
  ].filter((line): line is string => line !== null);
  if (lines.length === 0) return null;
  return (
    <HudPanel corners={['tr']} cut={10} style={styles.panel}>
      <HudLabel text="DETALLE" tone="muted" />
      {lines.map((line) => <Text key={line} style={styles.detail}>{line}</Text>)}
    </HudPanel>
  );
}

/** "Frente a 2025": the change in km, rides, time and fuel, where both years have it. */
function ComparisonPanel({ comparison }: { comparison: YearComparison }) {
  const rows = [
    { label: 'KM', change: comparison.distanceKm },
    { label: 'SALIDAS', change: comparison.rides },
    { label: 'TIEMPO EN MOTO', change: comparison.durationSeconds },
    { label: 'GASOLINA', change: comparison.fuelEuros },
  ].filter((row): row is { label: string; change: number } => row.change !== null);
  return (
    <HudPanel corners={['tr']} cut={10} style={styles.panel}>
      <HudLabel text={`FRENTE A ${comparison.previousYear}`} tone="muted" />
      {rows.map((row) => (
        <View key={row.label} accessible accessibilityLabel={`${row.label}: ${formatChange(row.change)}`} style={styles.changeRow}>
          <Text style={styles.changeLabel}>{row.label}</Text>
          <Text style={[styles.changeValue, row.change < 0 && styles.changeDown]}>{formatChange(row.change)}</Text>
        </View>
      ))}
    </HudPanel>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1, backgroundColor: colors.background },
  shareCopy: { position: 'absolute', top: 0, left: 0 },
  content: { gap: 14, paddingHorizontal: MARGIN, paddingTop: 8, paddingBottom: MARGIN * 2 },
  selector: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  year: { paddingRight: 6, color: colors.title, fontFamily: fonts.figures, fontSize: 40, lineHeight: 44 },
  loading: { marginTop: 40 },
  errorRow: { gap: 8, alignItems: 'center' },
  error: { color: colors.warningText, fontSize: 14, textAlign: 'center' },
  notice: { color: colors.data, fontFamily: fonts.mono, fontSize: 13, textAlign: 'center' },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  retryText: { color: colors.primaryText, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },
  cardSlot: { alignItems: 'center' },
  panel: { gap: 8, padding: 14 },
  detail: { color: colors.text, fontSize: 15, lineHeight: 21 },
  changeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 },
  changeLabel: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },
  changeValue: { color: colors.data, fontFamily: fonts.mono, fontSize: 14 },
  changeDown: { color: colors.textMuted },
});
