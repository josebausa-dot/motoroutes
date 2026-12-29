import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudButton } from '../../../components/hud/HudButton';
import { HudPanel } from '../../../components/hud/HudPanel';
import { Marker } from 'react-native-maps';
import { avatarInitial } from '../../../services/account/accountService';
import { colors, fonts } from '../../../shared/theme';
import { STOPPED_SPEED_KMH } from './FuelAheadLine';
import { useCompactLayout } from '../../../hooks/useCompactLayout';
import { groupHeadline, pickDriveRows } from './groupLiveView';
import type { CompanionView, GroupAlert, GroupRiderRow, GroupSummary } from './useGroupRideLive';

/** "⚠ Ana se ha parado · 1,2 km detrás" over the map (Figma "Salida en grupo"). */
export function GroupAlertBanner({ alert }: { alert: GroupAlert }) {
  return (
    <HudPanel corners={['br']} cut={10} fill={colors.warningSurface} borderColor={colors.warningBorder} style={styles.alert}>
      <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={styles.alertRow}>
        <MaterialCommunityIcons name="alert" size={20} color={colors.warning} />
        <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={styles.alertText}>{alert.text}</Text>
      </View>
    </HudPanel>
  );
}

interface CompanionsCardProps {
  rows: GroupRiderRow[];
  riders: number;
  summary: GroupSummary;
  speedKmh: number | null;
  simulating?: boolean;
  /** Rows shown at most (the map's height decides; 3 by default, 2 on a small screen). */
  maxRows?: number;
  /** Folds the list back into the compact line. */
  onCollapse?: () => void;
  /** "REAGRUPAR · 4,2 KM", when there is a regroup point. */
  regroupLine?: string | null;
  onViewGroup: () => void;
  onLeave: () => void;
}

/** "Ana: 42 % de la ruta, a 1,2 km del 1.º", for VoiceOver. */
export function rowLabel(row: GroupRiderRow): string {
  return `${row.name}: ${row.percent === null ? '' : `${row.percent} % de la ruta, `}${row.detail}`;
}

/**
 * One rider at a glance (Figma "Salida en grupo", in big letters for the
 * handlebar): their initial on their colour, the name, where they are in the
 * group in mono, and the % of the route in big lime figures.
 */
function GroupRow({ row }: { row: GroupRiderRow }) {
  const alert = row.state !== 'ok';
  return (
    <View accessible accessibilityLabel={rowLabel(row)} style={styles.row}>
      <View style={[styles.dot, row.isMe ? styles.meDot : { backgroundColor: row.state === 'noSignal' ? colors.textSubtle : row.color ?? colors.metal }]}>
        <Text maxFontSizeMultiplier={1} style={[styles.dotText, row.isMe && styles.meDotText]}>{row.isMe ? 'TÚ' : avatarInitial(row.name)}</Text>
      </View>
      <View style={styles.lineBlock}>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.name}>{row.name}</Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[styles.where, alert && styles.lineAlert]}>{row.detail}</Text>
      </View>
      {row.percent !== null ? (
        <Text maxFontSizeMultiplier={1} style={[styles.percent, alert && styles.lineAlert]}>{`${row.percent}%`}</Text>
      ) : null}
    </View>
  );
}

/**
 * The group over the map: "GRUPO · 4 MOTOS · 12,4 KM CABEZA–COLA" and up to
 * three riders, two on a small screen (alerts first, then me). Riding, nothing to touch; stopped
 * (< 5 km/h), VER GRUPO and SALIR DEL GRUPO.
 */
export function GroupCompanionsCard({ rows, riders, summary, speedKmh, simulating = false, maxRows, onCollapse, regroupLine = null, onViewGroup, onLeave }: CompanionsCardProps) {
  const stopped = speedKmh === null || speedKmh < STOPPED_SPEED_KMH;
  // On a small screen (iPhone SE) two rows, so the card does not cover the map.
  const screenRows = useCompactLayout() ? 2 : 3;
  const shown = pickDriveRows(rows, Math.max(1, Math.min(screenRows, maxRows ?? screenRows)));
  const extra = rows.length - shown.length;
  const waiting = rows.filter((row) => !row.isMe).length === 0;
  return (
    <HudPanel corners={['tr']} cut={10} fill={colors.panelOverlay} style={styles.card}>
      <Pressable
        disabled={!onCollapse}
        accessibilityRole={onCollapse ? 'button' : undefined}
        accessibilityLabel={onCollapse ? `${groupHeadline(riders, summary)}. Toca para plegar la lista.` : undefined}
        accessibilityState={onCollapse ? { expanded: true } : undefined}
        onPress={onCollapse}
        hitSlop={8}
        style={styles.headRow}
      >
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.2} style={styles.headline}>
          {groupHeadline(riders, summary)}
        </Text>
        {simulating ? <Text maxFontSizeMultiplier={1} style={styles.simBadge}>SIMULACIÓN</Text> : null}
        {onCollapse ? <MaterialCommunityIcons name="chevron-down" size={22} color={colors.textMuted} /> : null}
      </Pressable>
      {regroupLine ? (
        <View style={styles.regroupRow}>
          <MaterialCommunityIcons name="flag-checkered" size={18} color={colors.primary} />
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.regroup}>{regroupLine}</Text>
        </View>
      ) : null}
      {waiting ? (
        <Text style={styles.waiting}>Esperando la posición de tus compañeros…</Text>
      ) : shown.map((row) => <GroupRow key={row.userId} row={row} />)}
      {extra > 0 && !waiting ? <Text style={styles.more}>y {extra} más</Text> : null}
      {stopped || simulating ? (
        <View style={styles.buttons}>
          <HudButton label="VER GRUPO" variant="secondary" height={44} onPress={onViewGroup} style={styles.button} />
          <HudButton
            label={simulating ? 'PARAR SIMULACIÓN' : 'SALIR DEL GRUPO'}
            variant="secondary"
            destructive
            height={44}
            onPress={onLeave}
            style={styles.button}
          />
        </View>
      ) : (
        <Text style={styles.hint}>En marcha solo se mira. Para reagrupar o salir, detente.</Text>
      )}
    </HudPanel>
  );
}

/** The companions on the map: their initial on their colour (grey without signal), corner cut like the HUD. */
export function GroupMarkers({ companions }: { companions: CompanionView[] }) {
  return companions.map((companion) => (
    <Marker
      // A new key when the state changes, so the marker redraws with tracksViewChanges off.
      key={`${companion.userId}-${companion.state}`}
      testID={`companion-${companion.userId}`}
      coordinate={companion.coordinate}
      title={companion.line}
      anchor={{ x: 0.5, y: 0.5 }}
      tracksViewChanges={false}
      zIndex={20}
    >
      <View style={[styles.marker, { backgroundColor: companion.state === 'noSignal' ? colors.textSubtle : companion.color }]}>
        <Text style={styles.markerText}>{avatarInitial(companion.name)}</Text>
      </View>
    </Marker>
  ));
}

const styles = StyleSheet.create({
  alert: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 10 },
  alertRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // Group notices in Salida stay pure white, like the hazards.
  alertText: { flex: 1, color: colors.textBright, fontSize: 16, fontWeight: '700' },
  card: { gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  headline: { flex: 1, color: colors.data, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.6 },
  regroupRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  regroup: { flex: 1, color: colors.text, fontFamily: fonts.figures, fontSize: 22 },
  simBadge: { color: colors.primary, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  waiting: { color: colors.textMuted, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  dot: { width: 32, height: 32, borderTopRightRadius: 8, alignItems: 'center', justifyContent: 'center' },
  meDot: { borderWidth: 2, borderColor: colors.data, backgroundColor: colors.background },
  dotText: { color: colors.onPrimary, fontSize: 14, fontWeight: '800' },
  meDotText: { color: colors.data, fontSize: 11 },
  lineBlock: { flex: 1, minWidth: 0, gap: 1 },
  name: { color: colors.text, fontSize: 18, fontWeight: '700' },
  where: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 13 },
  // The % of the route: the figure to read from the handlebar.
  percent: { minWidth: 64, paddingRight: 4, textAlign: 'right', color: colors.data, fontFamily: fonts.figures, fontSize: 32, lineHeight: 36 },
  lineAlert: { color: colors.warningText },
  more: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 12, marginLeft: 42 },
  hint: { color: colors.textMuted, fontSize: 13 },
  buttons: { flexDirection: 'row', gap: 10 },
  button: { flex: 1 },
  marker: {
    width: 34,
    height: 34,
    borderTopRightRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.background,
  },
  markerText: { color: colors.onPrimary, fontSize: 15, fontWeight: '800' },
});
