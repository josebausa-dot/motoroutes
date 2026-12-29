import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudButton } from '../../../components/hud/HudButton';
import { HudIconButton } from '../../../components/hud/HudIconButton';
import { HudPanel } from '../../../components/hud/HudPanel';
import type { PoiType } from '../../../services/poiService';
import type { StyledRoutingResult } from '../../../services/routingService';
import { formatMinutes, formatRideDistance } from '../../../shared/lib/format';
import { poiTypes } from './plannerShared';
import { PoiResultsBar } from './PoiResultsBar';
import { plannerStyles } from './plannerStyles';
import { colors, fonts, fontWeights } from '../../../shared/theme';

interface PoiCategoryStatus {
  error: string | null;
  isEmpty: boolean;
  retry: () => void;
}

interface PlannerMessagesProps {
  coordinateError: string | null;
  /** The POIs come from along the route, not from around the map centre. */
  alongRoute: boolean;
  poiCategories: Record<PoiType, PoiCategoryStatus>;
  isLoading: boolean;
  needsConfirmation: boolean;
  routeError: string | null;
  onRetryRoute: () => void;
  routeNotice: string | undefined;
  message: string | null;
}

/** Errors, notices and progress in a card under the chips; nothing when there is nothing to say. */
export function PlannerMessages(props: PlannerMessagesProps) {
  const items = [
    props.coordinateError ? <Text key="coordinates" accessibilityRole="alert" style={styles.coordinateError}>{props.coordinateError}</Text> : null,
    ...poiTypes.map((poi) => {
      const category = props.poiCategories[poi.value];
      return category.error ? (
        <View key={poi.value} style={plannerStyles.errorRow}>
          <Text accessibilityRole="alert" style={plannerStyles.errorText}>{poi.label}: {category.error}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`Reintentar ${poi.label}`} onPress={category.retry} style={plannerStyles.retry}>
            <Text style={plannerStyles.retryText}>Reintentar</Text>
          </Pressable>
        </View>
      ) : category.isEmpty ? (
        <Text key={poi.value} accessibilityLiveRegion="polite" style={plannerStyles.notice}>
          {props.alongRoute ? poi.routeEmptyMessage : poi.emptyMessage}
        </Text>
      ) : null;
    }),
    props.isLoading ? (
      <View key="loading" style={styles.status}><ActivityIndicator color={colors.primary} /><Text style={plannerStyles.statusText}>Calculando ruta...</Text></View>
    ) : null,
    props.needsConfirmation ? <Text key="confirm" style={plannerStyles.notice}>Confirma las coordenadas o selecciona el punto en el mapa.</Text> : null,
    props.routeError ? (
      <View key="route-error" style={plannerStyles.errorRow}>
        <Text accessibilityRole="alert" style={plannerStyles.errorText}>{props.routeError}</Text>
        <Pressable accessibilityRole="button" onPress={props.onRetryRoute} style={plannerStyles.retry}>
          <Text style={plannerStyles.retryText}>Reintentar</Text>
        </Pressable>
      </View>
    ) : null,
    props.routeNotice ? <Text key="notice" accessibilityRole="alert" style={plannerStyles.notice}>{props.routeNotice}</Text> : null,
    props.message ? <Text key="message" style={styles.successText} accessibilityLiveRegion="polite">{props.message}</Text> : null,
  ].filter((item) => item !== null);

  return items.length > 0 ? <HudPanel corners={['tr']} cut={10} style={styles.messages}>{items}</HudPanel> : null;
}

interface RouteSummaryProps {
  route: StyledRoutingResult | null;
  routeStyleLabel: string;
  waypointCount: number;
  hint: string;
  /** "12 gasolineras en la ruta": what the POI buttons found, with the link to the list. */
  poiSummary: string | null;
  onOpenPoiList: () => void;
  /** Low screens (iPhone SE): smaller figures. */
  compact?: boolean;
  /** Narrow or large-font Android: the hint in two smaller lines at most. */
  dense?: boolean;
  onSave: () => void;
  onStart: () => void;
}

/**
 * Route panel (Figma "Planificar · Ruta calculada"): what the POI buttons
 * found, km and time in lime, style · points of passage · turns; under it, save
 * and INICIAR EN SALIDA. Before there is a route, only how to make one.
 */
export function RouteSummary({ route, routeStyleLabel, waypointCount, hint, poiSummary, onOpenPoiList, compact = false, dense = false, onSave, onStart }: RouteSummaryProps) {
  const poiBar = poiSummary ? <PoiResultsBar summary={poiSummary} onPress={onOpenPoiList} /> : null;
  if (!route) {
    return (
      <HudPanel style={styles.panel}>
        {poiBar}
        {poiBar ? <View style={styles.rule} /> : null}
        <Text numberOfLines={dense ? 2 : undefined} style={[styles.hint, dense && styles.hintCompact]}>{hint}</Text>
      </HudPanel>
    );
  }
  const details = [
    routeStyleLabel,
    waypointCount > 0 ? `${waypointCount} ${waypointCount === 1 ? 'punto' : 'puntos'} de paso` : null,
    `${route.turnCount} ${route.turnCount === 1 ? 'giro' : 'giros'}`,
  ].filter(Boolean).join(' · ');
  const distanceSize = compact ? 40 : 52;
  const timeSize = compact ? 28 : 34;

  return (
    <View style={styles.block}>
      <HudPanel style={styles.panel}>
        <View accessibilityLiveRegion="polite" style={styles.panelContent}>
          {poiBar}
          {poiBar ? <View style={styles.rule} /> : null}
          <View style={styles.figures}>
            <View accessible accessibilityLabel={`${formatRideDistance(route.distanceKm)} km`} style={styles.figureRow}>
              <Text numberOfLines={1} maxFontSizeMultiplier={1} style={[styles.distance, { fontSize: distanceSize, lineHeight: Math.round(distanceSize * 1.05) }]}>
                {formatRideDistance(route.distanceKm)}
              </Text>
              <Text style={styles.unit}>KM</Text>
            </View>
            <View style={styles.divider} />
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1} style={[styles.time, { fontSize: timeSize }]}>
              {formatMinutes(route.estimatedMinutes)}
            </Text>
          </View>
          <Text style={styles.details}>{details}</Text>
        </View>
      </HudPanel>
      <View style={styles.buttons}>
        <HudIconButton icon="bookmark-outline" label="Guardar Ruta" size={BUTTON_HEIGHT} onPress={onSave} />
        <HudButton label="INICIAR EN SALIDA" icon="play" accessibilityLabel="Iniciar en Salida" onPress={onStart} height={BUTTON_HEIGHT} style={styles.start} />
      </View>
    </View>
  );
}

const BUTTON_HEIGHT = 56;

const styles = StyleSheet.create({
  coordinateError: { color: colors.warningText, fontSize: 13, fontWeight: '700' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  successText: { color: colors.text, fontSize: 12 },
  messages: { gap: 6, paddingHorizontal: 12, paddingVertical: 8 },
  block: { gap: 12 },
  panel: { paddingHorizontal: 14, paddingVertical: 6, paddingBottom: 12 },
  panelContent: { gap: 6 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.metal },
  hint: { paddingTop: 6, color: colors.textMuted, fontSize: 14, fontWeight: fontWeights.semibold },
  hintCompact: { paddingTop: 4, fontSize: 13 },
  figures: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 4 },
  figureRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, flexShrink: 1 },
  distance: { paddingRight: 4, color: colors.data, fontFamily: fonts.figures, fontVariant: ['tabular-nums'] },
  unit: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11 },
  divider: { width: 1, alignSelf: 'stretch', backgroundColor: colors.metal },
  // Kilometres and time of the route in lime (data), like the planned route itself.
  time: { flexShrink: 1, paddingRight: 4, color: colors.data, fontFamily: fonts.figures },
  details: { color: colors.text, fontSize: 13 },
  buttons: { flexDirection: 'row', gap: 10 },
  start: { flex: 1 },
});
