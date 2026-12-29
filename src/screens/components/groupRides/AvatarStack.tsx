import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { Avatar } from '../../../components/Avatar';
import type { GroupRideMember } from '../../../types/groupRide';
import { colors, fonts } from '../../../shared/theme';

const SIZE = 28;
const SHOWN = 4;

/** Overlapping initials of who goes (Figma card): four at most, then "+n". Hidden from screen readers: the card says "4 van". */
export function AvatarStack({ members }: { members: GroupRideMember[] }) {
  const extra = members.length - SHOWN;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.row}>
      {members.slice(0, SHOWN).map((member, index) => (
        <View key={member.userId} style={index > 0 && styles.overlap}>
          <Avatar name={member.displayName} size={SIZE} />
        </View>
      ))}
      {extra > 0 ? (
        <View style={[styles.more, styles.overlap]}>
          <Text style={styles.moreText}>+{extra}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  overlap: { marginLeft: -4 },
  more: {
    width: SIZE,
    height: SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  moreText: { color: colors.text, fontFamily: fonts.mono, fontSize: 11 },
});
