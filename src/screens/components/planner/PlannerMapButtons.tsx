import { StyleSheet, View } from 'react-native';
import { HudIconButton } from '../../../components/hud/HudIconButton';
import { MIN_TOUCH_SIZE } from '../../../shared/theme';

export const MAP_BUTTONS_HEIGHT = MIN_TOUCH_SIZE;

interface PlannerMapButtonsProps {
  onOpenList: () => void;
  canUndo: boolean;
  onUndoWaypoint: () => void;
  onClear: () => void;
}

/** Square HUD buttons at the bottom right of the map: my routes, undo the last point and clear. */
export function PlannerMapButtons({ onOpenList, canUndo, onUndoWaypoint, onClear }: PlannerMapButtonsProps) {
  return (
    <View style={styles.row}>
      <HudIconButton icon="format-list-bulleted" size={MAP_BUTTONS_HEIGHT} label="Mis Rutas Planificadas" onPress={onOpenList} />
      <HudIconButton icon="undo-variant" size={MAP_BUTTONS_HEIGHT} label="Deshacer último punto" disabled={!canUndo} onPress={onUndoWaypoint} />
      <HudIconButton icon="close" size={MAP_BUTTONS_HEIGHT} label="Limpiar" onPress={onClear} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
});
