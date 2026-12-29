import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Animated, FlatList, Modal, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '../../../components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Poi } from '../../../services/poiService';
import { HudPanel } from '../../../components/hud/HudPanel';
import { colors, fonts, fontWeights, MIN_TOUCH_SIZE } from '../../../shared/theme';

/**
 * One row (Figma "Lista abierta"): the kilometre in lime ("km 12"), the
 * brand, and under it the town and how far it is from the road.
 */
export interface PoiListEntry {
  poi: Poi;
  /** "12": route kilometre, or distance from the map centre. */
  figure: string;
  /** Second line: "Collado Villalba · 200 m de la ruta". */
  detail: string;
  spoken: string;
}

/** The panel never covers more than this share of the screen, so the map stays in view. */
export const SHEET_MAX_HEIGHT_RATIO = 0.45;
/** A drag down longer than this (or a quick flick) closes the panel. */
const CLOSE_DRAG_PX = 80;

/** "junto a la ruta" (under 100 m), "200 m de la ruta", "1,2 km de la ruta". */
export function offRouteText(meters: number): string {
  if (meters < 100) return 'junto a la ruta';
  if (meters < 1000) return `${Math.round(meters / 50) * 50} m de la ruta`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km de la ruta`;
}

interface PoiListSheetProps {
  visible: boolean;
  title: string;
  entries: PoiListEntry[];
  onClose: () => void;
  /** The panel closes first, then the map moves to the place. */
  onSelect: (poi: Poi) => void;
}

/**
 * The places found, in a panel from the bottom (at most 45 % of the screen,
 * scrolling). It closes with the X, by dragging the top down, or by tapping
 * the map behind it.
 */
export function PoiListSheet({ visible, title, entries, onClose, onSelect }: PoiListSheetProps) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [drag] = useState(() => new Animated.Value(0));
  const panResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) => gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderMove: (_event, gesture) => drag.setValue(Math.max(0, gesture.dy)),
    onPanResponderRelease: (_event, gesture) => {
      if (gesture.dy > CLOSE_DRAG_PX || gesture.vy > 0.8) {
        onClose();
        drag.setValue(0);
      } else {
        Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start();
      }
    },
    onPanResponderTerminate: () => Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start(),
  }), [drag, onClose]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        {/* Tapping the map behind closes it; screen readers use the X. */}
        <Pressable accessible={false} testID="poi-sheet-backdrop" style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View
          style={[styles.sheetSpace, { paddingBottom: Math.max(insets.bottom, 12) }, { transform: [{ translateY: drag }] }]}
        >
          <HudPanel style={[styles.sheet, { maxHeight: height * SHEET_MAX_HEIGHT_RATIO }]}>
          <View {...panResponder.panHandlers} testID="poi-sheet-handle" style={styles.header}>
            <View style={styles.titleRow}>
              <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>{title}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" hitSlop={8} onPress={onClose} style={styles.close}>
                <Ionicons name="close" size={24} color={colors.textMuted} />
              </Pressable>
            </View>
          </View>
          <FlatList
            data={entries}
            keyExtractor={(entry) => entry.poi.id}
            initialNumToRender={8}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={item.spoken}
                accessibilityHint="Centra el mapa en este punto"
                onPress={() => {
                  onClose();
                  onSelect(item.poi);
                }}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <View style={styles.figureColumn}>
                  <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1} style={styles.figure}>{item.figure}</Text>
                  <Text style={styles.unit}>KM</Text>
                </View>
                <View style={styles.texts}>
                  <Text numberOfLines={1} style={styles.name}>{item.poi.name}</Text>
                  {item.detail ? <Text numberOfLines={1} style={styles.detail}>{item.detail}</Text> : null}
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.primary} />
              </Pressable>
            )}
          />
          </HudPanel>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheetSpace: { paddingHorizontal: 16 },
  sheet: { paddingHorizontal: 14 },
  header: { paddingTop: 4, paddingBottom: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: MIN_TOUCH_SIZE, marginTop: 4 },
  // Figma "Gasolineras en la ruta": Barlow Condensed, the panel's title.
  title: { flexShrink: 1, paddingRight: 6, color: colors.title, fontFamily: fonts.display, fontSize: 26 },
  close: { width: MIN_TOUCH_SIZE, height: MIN_TOUCH_SIZE, alignItems: 'flex-end', justifyContent: 'center' },
  list: { paddingBottom: 8 },
  row: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.metal,
    paddingVertical: 8,
  },
  figureColumn: { width: 58, flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  unit: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 10 },
  // The kilometre in lime, like the distance in the route panel.
  figure: { flexShrink: 1, paddingRight: 2, color: colors.data, fontFamily: fonts.figures, fontSize: 28, fontVariant: ['tabular-nums'] },
  texts: { flex: 1, gap: 2 },
  name: { color: colors.text, fontSize: 15, fontWeight: fontWeights.bold },
  detail: { color: colors.textMuted, fontSize: 12 },
  pressed: { opacity: 0.7 },
});
