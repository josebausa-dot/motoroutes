import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { formatRideDate } from '../../../shared/lib/format';
import { creatorName, goingLabel, membersWith, myResponse } from '../../../services/groupRides/groupRideMembers';
import { formatStartTime, formatStartsAt, routeSummary } from '../../../services/groupRides/groupRideText';
import type { GroupRide } from '../../../types/groupRide';
import { colors, fonts } from '../../../shared/theme';
import { HudIconButton } from '../../../components/hud/HudIconButton';
import { HudPanel } from '../../../components/hud/HudPanel';
import { AvatarStack } from './AvatarStack';
import { DateBadge } from './DateBadge';
import { ResponseButtons } from './ResponseButtons';

interface GroupRideCardProps {
  ride: GroupRide;
  userId: string | null;
  busy: boolean;
  onOpen: () => void;
  onRespond: (answer: 'going' | 'not_going') => void;
}

/**
 * An upcoming group ride (Figma "Quedadas · Próximas"): the date square, the name,
 * time and meeting point, the route in lime and, under a rule, who goes. The one
 * the rider goes to is outlined in orange; one not answered yet shows
 * "Te ha invitado…" and VOY / NO VOY.
 */
export function GroupRideCard({ ride, userId, busy, onOpen, onRespond }: GroupRideCardProps) {
  const response = myResponse(ride, userId);
  const pending = response === 'pending' && !ride.cancelledAt;
  const route = routeSummary(ride);
  const inviter = creatorName(ride);
  const status = ride.cancelledAt ? 'CANCELADA' : response === 'going' ? 'VOY' : response === 'not_going' ? 'NO VOY' : null;
  const detail = pending ? `Te ha invitado ${inviter ?? 'un amigo'} · ${goingLabel(ride)}` : route;
  const going = response === 'going' && !ride.cancelledAt;

  return (
    <HudPanel
      fill={going ? colors.primarySurface : colors.panel}
      borderColor={going ? colors.primaryBorder : colors.border}
      style={styles.card}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[
          ride.name,
          formatStartsAt(ride.startsAt),
          `encuentro en ${ride.meeting.name}`,
          detail,
          status ? `Tu respuesta: ${status}` : null,
        ].filter(Boolean).join('. ')}
        accessibilityHint="Abre la quedada"
        onPress={onOpen}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <DateBadge startsAt={ride.startsAt} />
        <View style={styles.texts}>
          <Text numberOfLines={2} maxFontSizeMultiplier={1.2} style={[styles.name, ride.cancelledAt && styles.cancelledName]}>{ride.name}</Text>
          <Text numberOfLines={1} style={styles.meeting}>{formatStartTime(ride.startsAt)} · {ride.meeting.name}</Text>
          {detail ? <Text numberOfLines={1} style={[styles.detail, pending && styles.detailMuted]}>{detail}</Text> : null}
        </View>
      </Pressable>

      <View style={styles.rule} />
      {pending ? (
        <View style={styles.pending}>
          <Text style={styles.footLabel}>INVITACIÓN / ¿VAS?</Text>
          <ResponseButtons response={response} disabled={busy} onRespond={onRespond} />
        </View>
      ) : (
        <View style={styles.footer}>
          <AvatarStack members={membersWith(ride, 'going')} />
          <Text numberOfLines={1} style={styles.going}>{goingLabel(ride).toUpperCase()} / SALIDA EN GRUPO</Text>
          {status ? (
            <View style={[styles.pill, status === 'VOY' && styles.pillGoing, ride.cancelledAt && styles.pillCancelled]}>
              <Text style={[styles.pillText, status === 'VOY' && styles.pillGoingText, ride.cancelledAt && styles.pillCancelledText]}>
                {status}
              </Text>
            </View>
          ) : null}
        </View>
      )}
    </HudPanel>
  );
}

interface PastGroupRideRowProps {
  ride: GroupRide;
  onOpen: () => void;
  /** The bin: "Borrar" for the creator, "Quitar de mi lista" for anyone else (asks first). */
  removeLabel: string;
  onRemove: () => void;
  busy: boolean;
}

/** A past group ride, in one line: "sáb 29 nov · 5 motos · 128 km", the bin and ›. */
export function PastGroupRideRow({ ride, onOpen, removeLabel, onRemove, busy }: PastGroupRideRowProps) {
  const going = membersWith(ride, 'going').length;
  const cancelled = Boolean(ride.cancelledAt);
  const parts = [
    formatRideDate(ride.startsAt, 'short'),
    cancelled ? formatStartTime(ride.startsAt) : `${going} ${going === 1 ? 'moto' : 'motos'}`,
    ride.route ? routeSummary(ride)?.split(' · ').pop() : null,
  ].filter(Boolean);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${ride.name}${cancelled ? ', cancelada' : ''}. ${parts.join(', ')}`}
      onPress={onOpen}
      style={({ pressed }) => [cancelled && styles.pastCancelled, pressed && styles.pressed]}
    >
      <HudPanel corners={['tr']} cut={10} style={styles.past}>
        <View style={styles.texts}>
          <Text numberOfLines={1} style={[styles.pastName, cancelled && styles.cancelledName]}>{ride.name}</Text>
          <Text numberOfLines={1} style={styles.line}>{parts.join(' · ')}</Text>
        </View>
        {cancelled ? (
          <View style={[styles.pill, styles.pillCancelled]}>
            <Text style={[styles.pillText, styles.pillCancelledText]}>CANCELADA</Text>
          </View>
        ) : null}
        <HudIconButton
          icon="trash-can-outline"
          label={`${removeLabel}: ${ride.name}`}
          color={colors.textMuted}
          size={44}
          disabled={busy}
          onPress={onRemove}
        />
        <Text style={styles.chevron}>›</Text>
      </HudPanel>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12, padding: 12 },
  main: { flexDirection: 'row', gap: 14 },
  pressed: { opacity: 0.75 },
  texts: { flex: 1, gap: 4, minWidth: 0 },
  // Italic letters lean right: a little room so the last one is not clipped.
  name: { paddingRight: 4, color: colors.title, fontFamily: fonts.display, fontSize: 26, lineHeight: 30 },
  cancelledName: { color: colors.textMuted, textDecorationLine: 'line-through' },
  meeting: { color: colors.text, fontSize: 14, fontWeight: '600' },
  detail: { color: colors.data, fontFamily: fonts.mono, fontSize: 11 },
  detailMuted: { color: colors.textMuted },
  line: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.metal },
  pending: { gap: 10 },
  footLabel: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 },
  // "4 van" and the VOY tag in lime (data: who goes); the VOY / NO VOY buttons stay orange (actions).
  going: { flex: 1, color: colors.data, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.6 },
  pill: {
    minWidth: 60,
    paddingHorizontal: 12,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  pillGoing: { backgroundColor: colors.dataSurface, borderColor: colors.data },
  pillCancelled: { backgroundColor: colors.dangerSurface, borderColor: colors.dangerBorder },
  pillText: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.6 },
  pillGoingText: { color: colors.data },
  pillCancelledText: { color: colors.dangerText },
  past: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingHorizontal: 14, paddingVertical: 10 },
  pastName: { paddingRight: 4, color: colors.title, fontFamily: fonts.figures, fontSize: 24 },
  pastCancelled: { opacity: 0.8 },
  chevron: { color: colors.primary, fontSize: 26 },
});
