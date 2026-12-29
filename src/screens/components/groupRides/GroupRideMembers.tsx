import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudPanel } from '../../../components/hud/HudPanel';
import { membersWith } from '../../../services/groupRides/groupRideMembers';
import { formatInviteCode } from '../../../services/groupRides/inviteCode';
import type { GroupRide, GroupRideMember } from '../../../types/groupRide';
import { colors, fonts } from '../../../shared/theme';

interface GroupRideMembersProps {
  ride: GroupRide;
  userId: string | null;
  /** Only for the creator: tapping someone else offers to remove them. */
  onRemove?: (member: GroupRideMember) => void;
}

const LABELS = { going: 'va', pending: 'sin responder', not_going: 'no va' } as const;

/**
 * QUIÉN VA · n and the code (Figma "Detalle de quedada"): one cut square per rider
 * with the initial in lime, then who has not answered and who does not go (dimmed).
 */
export function GroupRideMembers({ ride, userId, onRemove }: GroupRideMembersProps) {
  const going = membersWith(ride, 'going');
  const others = [...membersWith(ride, 'pending'), ...membersWith(ride, 'not_going')];
  const chip = (member: GroupRideMember) => {
    const isMe = member.userId === userId;
    const name = isMe ? 'Tú' : member.displayName;
    const removable = onRemove && !isMe && member.userId !== ride.creatorId;
    const content = (
      <>
        <View style={member.response !== 'going' && styles.dimmed}>
          <HudPanel corners={['tr']} cut={10} fill={colors.dataSurface} borderColor={colors.dataBorder} style={styles.initialBox}>
            <Text style={styles.initial}>{(member.displayName.trim()[0] ?? '?').toUpperCase()}</Text>
          </HudPanel>
        </View>
        <Text numberOfLines={1} style={styles.name}>{name}</Text>
      </>
    );
    const label = `${name}${member.userId === ride.creatorId ? ', creó la quedada' : ''}, ${LABELS[member.response]}`;
    return removable ? (
      <Pressable
        key={member.userId}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Ofrece quitarle de la quedada"
        onPress={() => onRemove(member)}
        style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
      >
        {content}
      </Pressable>
    ) : (
      <View key={member.userId} accessible accessibilityLabel={label} style={styles.chip}>{content}</View>
    );
  };

  return (
    <HudPanel corners={['tr']} cut={10} style={styles.section}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>QUIÉN VA · {going.length}</Text>
        <Text selectable accessibilityLabel={`Código para invitar: ${formatInviteCode(ride.inviteCode).split('').join(' ')}`} style={styles.code}>
          CÓDIGO  <Text style={styles.codeValue}>{formatInviteCode(ride.inviteCode)}</Text>
        </Text>
      </View>
      <View style={styles.row}>
        {going.length > 0 ? going.map(chip) : <Text style={styles.none}>Aún no va nadie.</Text>}
      </View>
      {others.length > 0 ? (
        <>
          <Text style={styles.subtitle}>SIN RESPONDER O NO VAN · {others.length}</Text>
          <View style={styles.row}>{others.map(chip)}</View>
        </>
      ) : null}
    </HudPanel>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12, padding: 14 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  subtitle: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  code: { color: colors.data, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
  codeValue: { color: colors.data, fontFamily: fonts.mono, fontSize: 13, letterSpacing: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  chip: { width: 64, alignItems: 'flex-start', gap: 6 },
  initialBox: { width: 60, height: 44, alignItems: 'center', justifyContent: 'center' },
  initial: { paddingRight: 2, color: colors.data, fontFamily: fonts.figures, fontSize: 24 },
  pressed: { opacity: 0.75 },
  dimmed: { opacity: 0.45 },
  name: { maxWidth: 64, color: colors.text, fontSize: 13, fontWeight: '600' },
  none: { color: colors.textMuted, fontSize: 14 },
});
