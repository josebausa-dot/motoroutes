import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../../../components/Text';
import { HudButton } from '../../../components/hud/HudButton';
import { HudModalCard } from '../../../components/hud/HudModalCard';
import { HudPanel } from '../../../components/hud/HudPanel';
import { formatGroupDistance } from '../../../services/groupRides/live/groupOrder';
import { colors, fonts } from '../../../shared/theme';
import { groupHeadline } from './groupLiveView';
import { rowLabel } from './GroupRideLiveUI';
import { trackerStyles } from './trackerStyles';
import type { GroupRiderRow, GroupSummary } from './useGroupRideLive';

export interface RegroupSheetProps {
  /** "REAGRUPAR · 4,2 KM", or null without a regroup point. */
  line: string | null;
  exists: boolean;
  /** The ride's creator (or the simulation). */
  canMark: boolean;
  /** Marking needs the bike stopped. */
  stopped: boolean;
  busy: boolean;
  error: string | null;
  onMarkHere: () => void;
  onClear: () => void;
}

interface GroupRideSheetProps {
  visible: boolean;
  rows: GroupRiderRow[];
  riders: number;
  summary: GroupSummary;
  regroup?: RegroupSheetProps;
  onShowOnMap: () => void;
  onClose: () => void;
}

/** "a 1,2 km del 1.º · a 800 m del último", or the state when there is an alert. */
function gapsLine(row: GroupRiderRow): string {
  if (row.state !== 'ok' || row.rank === null) return row.detail;
  const parts = [
    row.toFirstMeters ? `a ${formatGroupDistance(row.toFirstMeters)} del 1.º` : 'en cabeza',
    row.toLastMeters ? `a ${formatGroupDistance(row.toLastMeters)} del último` : 'el último',
  ];
  return parts.join(' · ');
}

/**
 * VER GRUPO (only when stopped): every rider in the order of the group, with
 * their place, the % of the route and the gaps to the first and the last.
 */
export function GroupRideSheet({ visible, rows, riders, summary, regroup, onShowOnMap, onClose }: GroupRideSheetProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={trackerStyles.modalBackdrop}>
        <SafeAreaView style={trackerStyles.modalSafeArea}>
          <HudModalCard title="Grupo" code="01" label="COCKPIT / GRUPO" onClose={onClose} style={styles.card}>
            <Text style={styles.headline}>{groupHeadline(riders, summary)}</Text>
            {regroup?.line ? <Text style={styles.regroup}>{regroup.line}</Text> : null}
            <ScrollView contentContainerStyle={styles.list}>
              {rows.map((row) => (
                <HudPanel
                  key={row.userId}
                  corners={['tr']}
                  cut={8}
                  fill={row.isMe ? colors.dataSurface : colors.surface}
                  borderColor={row.state !== 'ok' ? colors.warningBorder : row.isMe ? colors.dataBorder : colors.border}
                  style={styles.row}
                >
                  <View accessible accessibilityLabel={rowLabel(row)} style={styles.rowInner}>
                    <Text style={styles.rank}>{row.rank === null ? '–' : `${row.rank}.º`}</Text>
                    <View style={[styles.swatch, { backgroundColor: row.isMe ? colors.data : row.color ?? colors.metal }]} />
                    <View style={styles.text}>
                      <Text numberOfLines={1} style={styles.name}>{row.name}</Text>
                      <Text numberOfLines={2} style={[styles.gaps, row.state !== 'ok' && styles.alert]}>{gapsLine(row)}</Text>
                    </View>
                    {row.percent !== null ? <Text style={styles.percent}>{`${row.percent}%`}</Text> : null}
                  </View>
                </HudPanel>
              ))}
            </ScrollView>
            <HudButton
              label="VER EN EL MAPA"
              variant="secondary"
              icon="map-search-outline"
              height={48}
              onPress={() => {
                onClose();
                onShowOnMap();
              }}
            />
            {regroup?.canMark ? <RegroupButtons {...regroup} /> : null}
          </HudModalCard>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

/** Only the ride's creator: mark the regroup point where they are stopped, or take it away. */
function RegroupButtons({ exists, stopped, busy, error, onMarkHere, onClear }: RegroupSheetProps) {
  return (
    <View style={styles.regroupButtons}>
      {stopped ? (
        <HudButton
          label={exists ? 'REAGRUPAR AQUÍ (CAMBIAR)' : 'REAGRUPAR AQUÍ'}
          icon="flag-checkered"
          height={48}
          busy={busy}
          accessibilityHint="Marca tu posición como punto de reagrupamiento para todo el grupo"
          onPress={onMarkHere}
        />
      ) : (
        <Text style={styles.hint}>Para marcar el punto de reagrupamiento, detente.</Text>
      )}
      {exists ? (
        <HudButton label="QUITAR REAGRUPAMIENTO" variant="secondary" destructive height={48} disabled={busy} onPress={onClear} />
      ) : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  regroup: { color: colors.text, fontFamily: fonts.figures, fontSize: 22 },
  regroupButtons: { gap: 8 },
  hint: { color: colors.textMuted, fontSize: 14 },
  error: { color: colors.warningText, fontSize: 14 },
  card: { maxHeight: '100%', gap: 12 },
  headline: { color: colors.data, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.6 },
  list: { gap: 8 },
  row: { paddingHorizontal: 12, paddingVertical: 10 },
  rowInner: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  rank: { width: 34, color: colors.textMuted, fontFamily: fonts.mono, fontSize: 14 },
  swatch: { width: 10, height: 28, borderTopRightRadius: 4 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  name: { color: colors.title, fontSize: 17, fontWeight: '700' },
  gaps: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 12 },
  alert: { color: colors.warningText },
  percent: { paddingRight: 4, color: colors.data, fontFamily: fonts.figures, fontSize: 28 },
});
