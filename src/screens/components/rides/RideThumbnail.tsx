import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { colors } from '../../../shared/theme';
import type { Coordinate } from '../../../types/route';
import { rideThumbnailPath } from '../../../utils/rideThumbnail';

const SIZE = 64;
const PADDING = 12;
/** Faint grid lines, like the HUD map. */
const GRID = [SIZE / 3, (SIZE * 2) / 3];

/** The ride's shape on a HUD grid (Figma "Rodadas · Historial"), simplified and drawn in orange; a flag if it has no route. */
export function RideThumbnail({ points }: { points: Coordinate[] }) {
  const path = useMemo(() => rideThumbnailPath(points, SIZE, PADDING), [points]);
  return (
    <View style={styles.box}>
      {path ? (
        <Svg width={SIZE} height={SIZE}>
          {GRID.map((at) => (
            <Line key={`v${at}`} x1={at} y1={0} x2={at} y2={SIZE} stroke={colors.metal} strokeWidth={1} />
          ))}
          {GRID.map((at) => (
            <Line key={`h${at}`} x1={0} y1={at} x2={SIZE} y2={at} stroke={colors.metal} strokeWidth={1} />
          ))}
          <Path
            testID="ride-thumbnail-path"
            d={path}
            fill="none"
            stroke={colors.primary}
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      ) : (
        <Ionicons name="flag-outline" size={24} color={colors.primaryText} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: SIZE,
    height: SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.metal,
    backgroundColor: colors.background,
  },
});
