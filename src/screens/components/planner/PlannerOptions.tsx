import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { HudIconButton } from '../../../components/hud/HudIconButton';
import type { PoiType } from '../../../services/poiService';
import type { RouteStyle } from '../../../types/route';
import { poiButtonLabel, poiTypes, routeStyles } from './plannerShared';
import { colors, fontWeights, MIN_TOUCH_SIZE } from '../../../shared/theme';

/** Directa / Equilibrada / Curvas (Figma "Perfil de ruta"): three blocks; the chosen one in lime (a state). */
export function RouteStyleSwitch({ routeStyle, onRouteStyle }: { routeStyle: RouteStyle; onRouteStyle: (style: RouteStyle) => void }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Tipo de ruta" style={styles.switch}>
      {routeStyles.map((item) => {
        const selected = routeStyle === item.value;
        return (
          <Pressable
            key={item.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onRouteStyle(item.value)}
            style={({ pressed }) => [styles.segment, selected && styles.segmentSelected, pressed && styles.pressed]}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.segmentText, selected && styles.segmentTextSelected]}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

interface PoiCategoryState {
  isLoading: boolean;
}

interface PoiButtonsProps {
  visiblePois: PoiType[];
  /** There is a route: the buttons search along it instead of around the map. */
  alongRoute: boolean;
  poiCategories: Record<PoiType, PoiCategoryState>;
  onTogglePoi: (type: PoiType) => void;
  /** With a route: a last button that frames it again. */
  onFitRoute?: () => void;
  /** A row instead of a column, when the column does not fit in the map. */
  horizontal?: boolean;
}

/** Order of the buttons from the top (Figma): petrol stations, viewpoints, passes. */
const ORDER: PoiType[] = ['fuel', 'viewpoints', 'passes'];

/** Square HUD buttons on the right of the map: petrol stations, viewpoints, passes; on, in orange. */
export function PoiButtons({ visiblePois, alongRoute, poiCategories, onTogglePoi, onFitRoute, horizontal = false }: PoiButtonsProps) {
  return (
    <View style={horizontal ? styles.row : styles.column}>
      {ORDER.map((type) => {
        const poi = poiTypes.find((item) => item.value === type);
        if (!poi) return null;
        return (
          <HudIconButton
            key={poi.value}
            icon={poi.icon}
            size={POI_BUTTON_SIZE}
            label={poiButtonLabel(poi.label, alongRoute)}
            selected={visiblePois.includes(poi.value)}
            busy={poiCategories[poi.value].isLoading}
            onPress={() => onTogglePoi(poi.value)}
          />
        );
      })}
      {onFitRoute ? (
        <HudIconButton icon="fit-to-screen-outline" size={POI_BUTTON_SIZE} label="Encuadrar la ruta" onPress={onFitRoute} />
      ) : null}
    </View>
  );
}

export const POI_BUTTON_SIZE = MIN_TOUCH_SIZE;
export const POI_BUTTON_GAP = 8;

/** Height of the column of buttons: three categories and, with a route, the framing button. */
export function poiButtonsHeight(withFit: boolean): number {
  const count = withFit ? 4 : 3;
  return count * POI_BUTTON_SIZE + (count - 1) * POI_BUTTON_GAP;
}

const styles = StyleSheet.create({
  switch: { flexDirection: 'row', gap: 6 },
  segment: {
    flex: 1,
    minHeight: MIN_TOUCH_SIZE,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.metal,
    backgroundColor: colors.surface,
    paddingHorizontal: 10,
  },
  segmentSelected: { borderColor: colors.data, backgroundColor: colors.data },
  segmentText: { color: colors.text, fontSize: 14, fontWeight: fontWeights.semibold },
  segmentTextSelected: { color: colors.onData, fontWeight: fontWeights.bold },
  column: { gap: POI_BUTTON_GAP },
  row: { flexDirection: 'row', gap: POI_BUTTON_GAP },
  pressed: { opacity: 0.75 },
});
