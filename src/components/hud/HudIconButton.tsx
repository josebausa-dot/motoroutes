import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { colors, MIN_TOUCH_SIZE } from '../../shared/theme';
import { HudPanel } from './HudPanel';

export type HudIconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export interface HudIconButtonProps {
  icon: HudIconName;
  /** What VoiceOver says. */
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  /** A filter that is on: orange icon and outline over an orange tint. */
  selected?: boolean;
  color?: string;
  /** At least 44 pt. */
  size?: number;
  testID?: string;
}

/** Square HUD button over a map, with the top-left corner cut (Figma "centrar", "gasolineras"). */
export function HudIconButton({
  icon,
  label,
  onPress,
  disabled = false,
  busy = false,
  selected,
  color = colors.text,
  size = 48,
  testID,
}: HudIconButtonProps) {
  const side = Math.max(MIN_TOUCH_SIZE, size);
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy, ...(selected === undefined ? {} : { selected }) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [disabled && styles.disabled, pressed && styles.pressed]}
    >
      <HudPanel
        corners={['tl']}
        cut={10}
        fill={selected ? colors.primarySurface : colors.surfaceOverlay}
        borderColor={selected ? colors.primary : colors.border}
        style={[styles.box, { width: side, height: side }]}
      >
        {busy ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <MaterialCommunityIcons name={icon} size={22} color={selected ? colors.primary : color} />
        )}
      </HudPanel>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.75 },
});
