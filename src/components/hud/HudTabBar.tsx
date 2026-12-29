import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fontWeights, MIN_TOUCH_SIZE } from '../../shared/theme';

/** Height of the bar above the home indicator. */
export const HUD_TAB_BAR_HEIGHT = 58;

/**
 * Bar of the five modules (Figma "Navegación principal"): the active one with an
 * orange line on top and an orange tint, the rest in grey. Each tab is at least
 * 44 pt and says its name and whether it is selected to VoiceOver.
 */
export function HudTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom }]}>
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const focused = state.index === index;
        const color = focused ? colors.primary : colors.textMuted;
        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        };
        const onLongPress = () => navigation.emit({ type: 'tabLongPress', target: route.key });
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={options.tabBarAccessibilityLabel ?? route.name}
            testID={`tab-${route.name}`}
            onPress={onPress}
            onLongPress={onLongPress}
            style={({ pressed }) => [styles.item, focused && styles.itemActive, pressed && styles.pressed]}
          >
            {focused ? <View testID="tab-active-line" style={styles.activeLine} /> : null}
            {options.tabBarIcon?.({ focused, color, size: 24 })}
            <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[styles.label, { color }]}>{route.name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.background,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.metal,
    paddingHorizontal: 8,
  },
  item: {
    flex: 1,
    minHeight: Math.max(MIN_TOUCH_SIZE, HUD_TAB_BAR_HEIGHT),
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  itemActive: { backgroundColor: colors.primarySurface },
  activeLine: { position: 'absolute', top: 0, left: 0, right: 0, height: 2, backgroundColor: colors.primary },
  label: { fontSize: 11, fontWeight: fontWeights.semibold },
  pressed: { opacity: 0.75 },
});
