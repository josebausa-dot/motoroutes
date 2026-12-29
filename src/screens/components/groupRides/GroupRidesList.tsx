import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudButton } from '../../../components/hud/HudButton';
import { HudPanel } from '../../../components/hud/HudPanel';
import type { GroupRidesState } from '../../../hooks/useGroupRides';
import { formatRideDate } from '../../../shared/lib/format';
import { isRideCreator } from '../../../services/groupRides/groupRideMembers';
import { deleteGroupRide, dismissGroupRide, respondToGroupRide } from '../../../services/groupRides/groupRideService';
import { formatStartTime, isPast } from '../../../services/groupRides/groupRideText';
import type { GroupRide } from '../../../types/groupRide';
import { colors, fonts } from '../../../shared/theme';
import { GroupRideCard, PastGroupRideRow } from './GroupRideCard';
import { useGroupRideAction } from './useGroupRideAction';
import { removalConfirmation, useHudConfirm } from './useHudConfirm';

interface GroupRidesListProps {
  list: GroupRidesState;
  onCreate: () => void;
  onJoin: () => void;
  onOpen: (rideId: string) => void;
}

/**
 * Signed in (Figma "Quedadas"): + NUEVA, UNIRSE CON CÓDIGO, PRÓXIMAS and, folded
 * at the end, PASADAS (4 hours after the start, or cancelled), each with a bin.
 */
export function GroupRidesList({ list, onCreate, onJoin, onOpen }: GroupRidesListProps) {
  const action = useGroupRideAction();
  const confirmation = useHudConfirm();
  const [pastOpen, setPastOpen] = useState(false);
  const upcoming = list.rides.filter((ride) => !isPast(ride));
  // Most recent first.
  const past = list.rides.filter((ride) => isPast(ride)).reverse();
  const creator = (ride: GroupRide) => isRideCreator(ride, list.userId);
  const askRemove = (ride: GroupRide) => confirmation.ask(removalConfirmation(ride, list.userId, () => {
    void action.run(() => (creator(ride) ? deleteGroupRide : dismissGroupRide)(ride.id));
  }));

  return (
    <>
      <View style={styles.actions}>
        <HudButton label="+ NUEVA" onPress={onCreate} height={52} style={styles.create} />
        <HudButton label="UNIRSE CON CÓDIGO" variant="secondary" onPress={onJoin} height={52} style={styles.join} />
      </View>

      {list.offlineSince ? (
        <HudPanel corners={['tr']} cut={10} fill={colors.warningSurface} borderColor={colors.warningBorder} style={styles.offline}>
          <View accessibilityRole="alert" style={styles.offlineRow}>
            <MaterialCommunityIcons name="cloud-off-outline" size={18} color={colors.warningText} />
            <Text style={styles.offlineText}>
              Sin conexión: quedadas guardadas el {formatRideDate(list.offlineSince, 'short')} a las {formatStartTime(list.offlineSince)}.
            </Text>
          </View>
        </HudPanel>
      ) : list.error ? (
        <Text accessibilityRole="alert" style={styles.error}>{list.error}</Text>
      ) : null}
      {action.error ? <Text accessibilityRole="alert" style={styles.error}>{action.error}</Text> : null}

      {upcoming.length > 0 ? (
        <View style={styles.sectionRow}>
          <Text accessibilityRole="header" style={styles.section}>PRÓXIMAS</Text>
          <Text style={styles.count}>{String(upcoming.length).padStart(2, '0')} / {upcoming.length === 1 ? 'EVENTO' : 'EVENTOS'}</Text>
        </View>
      ) : null}
      {upcoming.map((ride) => (
        <GroupRideCard
          key={ride.id}
          ride={ride}
          userId={list.userId}
          busy={action.busy}
          onOpen={() => onOpen(ride.id)}
          onRespond={(answer) => void action.run(() => respondToGroupRide(ride.id, answer))}
        />
      ))}
      {upcoming.length === 0 && !list.loading ? (
        <HudPanel style={styles.empty}>
          <Text style={styles.emptyLabel}>00 / PRÓXIMAS</Text>
          <Text style={styles.emptyTitle}>No tienes quedadas próximas</Text>
          <Text style={styles.emptyBody}>Crea una e invita por WhatsApp, o únete con el código que te hayan pasado.</Text>
        </HudPanel>
      ) : null}

      {past.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Pasadas, ${past.length}`}
          accessibilityState={{ expanded: pastOpen }}
          accessibilityHint={pastOpen ? 'Pliega las quedadas pasadas' : 'Muestra las quedadas pasadas'}
          onPress={() => setPastOpen((open) => !open)}
          style={({ pressed }) => [styles.sectionRow, styles.pastHeader, pressed && styles.pressed]}
        >
          <Text style={styles.section}>PASADAS · {past.length}</Text>
          <MaterialCommunityIcons name={pastOpen ? 'chevron-up' : 'chevron-down'} size={22} color={colors.textMuted} />
        </Pressable>
      ) : null}
      {pastOpen ? past.map((ride) => (
        <PastGroupRideRow
          key={ride.id}
          ride={ride}
          onOpen={() => onOpen(ride.id)}
          removeLabel={creator(ride) ? 'Borrar' : 'Quitar de mi lista'}
          onRemove={() => askRemove(ride)}
          busy={action.busy}
        />
      )) : null}
      {confirmation.dialog}
    </>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: 12 },
  create: { flex: 1 },
  join: { flex: 1.5 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 6 },
  pastHeader: { minHeight: 44 },
  pressed: { opacity: 0.75 },
  section: { color: colors.text, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },
  count: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.6 },
  offline: { padding: 12 },
  offlineRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  offlineText: { flex: 1, color: colors.warningText, fontSize: 13 },
  error: { color: colors.warningText, fontSize: 14, textAlign: 'center' },
  empty: { gap: 8, padding: 16 },
  emptyLabel: { color: colors.data, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  emptyTitle: { paddingRight: 4, color: colors.title, fontFamily: fonts.display, fontSize: 26 },
  emptyBody: { color: colors.textMuted, fontSize: 15, lineHeight: 21 },
});
