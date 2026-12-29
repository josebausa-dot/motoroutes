import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Text } from '../../../components/Text';
import { HudPanel } from '../../../components/hud/HudPanel';
import { saveGroupCardMode, useGroupCardMode } from '../../../services/groupRides/live/groupCardSetting';
import { colors, fonts } from '../../../shared/theme';
import { STOPPED_SPEED_KMH } from './FuelAheadLine';
import { GroupCompanionsCard } from './GroupRideLiveUI';
import { formatGroupDistance } from '../../../services/groupRides/live/groupOrder';
import type { GroupAlert, GroupRiderRow, GroupSummary } from './useGroupRideLive';

/** How long a new group alert stays big over the map before the compact line takes over again. */
export const GROUP_ALERT_SHOW_MS = 8000;

/** Riders with something to watch: dropped back or stopped (not me). */
export function groupAlertCount(rows: GroupRiderRow[]): number {
  return rows.filter((row) => !row.isMe && (row.state === 'behind' || row.state === 'stopped')).length;
}

/**
 * "GRUPO · 4 · 12,4 KM": the group in one line. With a regroup point, how far
 * it is takes the place of the group's length ("GRUPO · 4 · REAGRUPAR · 4,2 KM").
 */
export function compactHeadline(riders: number, summary: GroupSummary, regroupLine: string | null = null): string {
  if (regroupLine) return `GRUPO · ${riders} · ${regroupLine}`;
  const distance = summary.spanMeters ?? summary.spreadMeters;
  return `GRUPO · ${riders}${distance === null ? '' : ` · ${formatGroupDistance(distance).toUpperCase()}`}`;
}

/**
 * Each new alert is shown big for a few seconds and then only counted in the
 * compact line (the voice is not affected: it is said as before). An alert that
 * goes away and comes back is new again.
 */
export function useGroupAlertFlash(alerts: GroupAlert[]): GroupAlert | null {
  const keys = alerts.map((alert) => alert.key).join('|');
  const [seen, setSeen] = useState(keys);
  const [shown, setShown] = useState<string | null>(alerts[0]?.key ?? null);
  if (keys !== seen) {
    // Different alerts: show the first one not there before (React's "adjust state on a prop change").
    const before = new Set(seen.split('|'));
    const fresh = alerts.find((alert) => !before.has(alert.key));
    setSeen(keys);
    if (fresh) setShown(fresh.key);
  }
  useEffect(() => {
    if (shown === null) return;
    const timer = setTimeout(() => setShown(null), GROUP_ALERT_SHOW_MS);
    return () => clearTimeout(timer);
  }, [shown]);
  return alerts.find((alert) => alert.key === shown) ?? null;
}

interface GroupDriveCardProps {
  rows: GroupRiderRow[];
  riders: number;
  summary: GroupSummary;
  speedKmh: number | null;
  simulating: boolean;
  /** Rows the list may take, so it never covers more than its share of the map. */
  maxRows: number;
  /** "REAGRUPAR · 4,2 KM", when there is a regroup point. */
  regroupLine?: string | null;
  onViewGroup: () => void;
  onLeave: () => void;
  /** Its height, for the map's padding. */
  onLayout?: (event: LayoutChangeEvent) => void;
}

/**
 * The group in Salida: one compact line by default ("GRUPO · 4 · 12,4 KM · ⚠ 1"),
 * so the map and the route stay in view; a tap opens the list and another one
 * folds it, and the choice is kept. With the bike stopped the list opens by
 * itself, unless it is folded during that stop.
 */
export function GroupDriveCard({ rows, riders, summary, speedKmh, simulating, maxRows, regroupLine = null, onViewGroup, onLeave, onLayout }: GroupDriveCardProps) {
  const mode = useGroupCardMode();
  const stopped = speedKmh === null || speedKmh < STOPPED_SPEED_KMH;
  const [foldedThisStop, setFoldedThisStop] = useState(false);
  if (!stopped && foldedThisStop) setFoldedThisStop(false);
  const expanded = mode === 'list' || (stopped && !foldedThisStop);
  const alerts = groupAlertCount(rows);

  const fold = () => {
    if (stopped) setFoldedThisStop(true);
    void saveGroupCardMode('compact');
  };
  const open = () => void saveGroupCardMode('list');

  if (expanded) {
    return (
      <View onLayout={onLayout}>
        <GroupCompanionsCard
          rows={rows}
          riders={riders}
          summary={summary}
          speedKmh={speedKmh}
          simulating={simulating}
          maxRows={maxRows}
          regroupLine={regroupLine}
          onCollapse={fold}
          onViewGroup={onViewGroup}
          onLeave={onLeave}
        />
      </View>
    );
  }

  const headline = compactHeadline(riders, summary, regroupLine);
  const distance = summary.spanMeters ?? summary.spreadMeters;
  const label = [
    `Grupo: ${riders} ${riders === 1 ? 'moto' : 'motos'}`,
    regroupLine
      ? regroupLine.toLowerCase().replace('reagrupar · ', 'reagrupamiento: ')
      : distance === null ? null : `${formatGroupDistance(distance)} ${summary.spanMeters === null ? 'repartido' : 'de cabeza a cola'}`,
    alerts ? `${alerts} ${alerts === 1 ? 'aviso' : 'avisos'}` : null,
  ].filter(Boolean).join(', ') + '. Toca para ver la lista.';
  return (
    <Pressable
      onLayout={onLayout}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded: false }}
      onPress={open}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <HudPanel corners={['tr']} cut={8} fill={colors.panelOverlay} style={styles.line}>
        <MaterialCommunityIcons name="account-group" size={20} color={colors.data} />
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.2} style={styles.headline}>
          {headline}
        </Text>
        {alerts ? (
          <View style={styles.alerts}>
            <MaterialCommunityIcons name="alert" size={18} color={colors.warningText} />
            <Text maxFontSizeMultiplier={1.2} style={styles.alertCount}>{alerts}</Text>
          </View>
        ) : null}
        {simulating ? <Text maxFontSizeMultiplier={1} style={styles.sim}>SIM</Text> : null}
        <MaterialCommunityIcons name="chevron-up" size={22} color={colors.textMuted} />
      </HudPanel>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.75 },
  line: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 },
  headline: { flex: 1, color: colors.data, fontFamily: fonts.figures, fontSize: 22, letterSpacing: 0.4 },
  alerts: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  alertCount: { color: colors.warningText, fontFamily: fonts.figures, fontSize: 22 },
  sim: { color: colors.primary, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
});

// The open list: its padding, the title and the buttons, and then each row.
const LIST_BASE_HEIGHT = 112;
const LIST_ROW_HEIGHT = 48;
/** The open list never takes more than this share of the map's height. */
export const LIST_MAX_SHARE = 0.45;

/** How many riders fit in the open list on a map this tall (1 to 3). */
export function groupListRows(mapHeight: number): number {
  if (mapHeight <= 0) return 3;
  const rows = Math.floor((mapHeight * LIST_MAX_SHARE - LIST_BASE_HEIGHT) / LIST_ROW_HEIGHT);
  return Math.max(1, Math.min(3, rows));
}
