import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '../Text';
import { colors, fontWeights, MIN_TOUCH_SIZE } from '../../shared/theme';
import { HudPanel } from './HudPanel';
import type { HudCorner } from './hudShape';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export interface HudButtonProps {
  label: string;
  onPress: () => void;
  /** `action` in orange (the main one); `secondary` on the panel with a metal outline; `danger` in red, only to delete. */
  variant?: 'action' | 'secondary' | 'danger';
  /** A secondary button that deletes: its text, icon and outline in red. */
  destructive?: boolean;
  icon?: IconName;
  /** Icon after the text ("MT-07 ›"). */
  trailingIcon?: IconName;
  /** What VoiceOver says, when the text alone is not enough. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  disabled?: boolean;
  busy?: boolean;
  /** At least 44 pt; 56 by default, for gloves on the handlebar. */
  height?: number;
  corners?: readonly HudCorner[];
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** HUD button (Figma "Botón HUD"): text in capitals, corners cut in a diagonal. */
export function HudButton({
  label,
  onPress,
  variant = 'action',
  destructive = false,
  icon,
  trailingIcon,
  accessibilityLabel,
  accessibilityHint,
  disabled = false,
  busy = false,
  height = 56,
  corners,
  style,
  testID,
}: HudButtonProps) {
  const action = variant === 'action';
  const fill = action ? colors.primary : variant === 'danger' ? colors.danger : colors.panel;
  const foreground = action
    ? colors.onPrimary
    : variant === 'danger' ? colors.textBright : destructive ? colors.dangerText : colors.text;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [styles.pressable, (disabled || busy) && styles.disabled, pressed && styles.pressed, style]}
    >
      <HudPanel
        corners={corners}
        cut={10}
        fill={fill}
        borderColor={variant === 'secondary' ? (destructive ? colors.dangerBorder : colors.border) : fill}
        style={[styles.shape, { height: Math.max(MIN_TOUCH_SIZE, height) }]}
      >
        <View style={styles.content}>
          {busy ? (
            <ActivityIndicator color={foreground} />
          ) : (
            <>
              {icon ? <MaterialCommunityIcons name={icon} size={22} color={foreground} /> : null}
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.3} style={[styles.label, { color: foreground }]}>
                {label}
              </Text>
              {trailingIcon ? <MaterialCommunityIcons name={trailingIcon} size={22} color={foreground} /> : null}
            </>
          )}
        </View>
      </HudPanel>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressable: { minWidth: MIN_TOUCH_SIZE },
  shape: { justifyContent: 'center' },
  content: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  label: { flexShrink: 1, fontSize: 17, fontWeight: fontWeights.bold, letterSpacing: 0.6 },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.75 },
});
