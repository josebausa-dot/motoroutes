import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '../../shared/theme';
import { cornerMaskPath, cutCornerPath, DEFAULT_CUT_CORNERS, type HudCorner } from './hudShape';

export interface HudPanelProps {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Corners cut in a diagonal; by default top right and bottom left. */
  corners?: readonly HudCorner[];
  /** Size of the cut in pt. */
  cut?: number;
  fill?: string;
  borderColor?: string;
  /**
   * For content that cannot be clipped to the shape (a map): the cut corners are
   * covered with `maskColor` (the colour behind the panel) and the outline goes on top.
   */
  clipContent?: boolean;
  maskColor?: string;
  testID?: string;
  /** For dialogs: VoiceOver stays inside the panel. */
  accessibilityViewIsModal?: boolean;
  /** Its size, for whoever lays things out over it (the map of Salida). */
  onLayout?: (event: LayoutChangeEvent) => void;
}

/**
 * HUD panel (Figma "HUD / componentes y reglas"): a dark panel with an outline
 * and corners cut in a diagonal, drawn with react-native-svg at its real size.
 */
export function HudPanel({
  children,
  style,
  corners = DEFAULT_CUT_CORNERS,
  cut = 14,
  fill = colors.panel,
  borderColor = colors.border,
  clipContent = false,
  maskColor = colors.background,
  testID,
  accessibilityViewIsModal,
  onLayout: onPanelLayout,
}: HudPanelProps) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((current) => (current?.width === width && current.height === height ? current : { width, height }));
    onPanelLayout?.(event);
  };
  const outline = size ? cutCornerPath(size.width, size.height, cut, corners, 0.5) : null;

  return (
    <View testID={testID} accessibilityViewIsModal={accessibilityViewIsModal} onLayout={onLayout} style={[clipContent && styles.clip, style]}>
      {size && outline && !clipContent ? (
        <Svg pointerEvents="none" width={size.width} height={size.height} style={StyleSheet.absoluteFill}>
          <Path d={outline} fill={fill} stroke={borderColor} strokeWidth={1} />
        </Svg>
      ) : null}
      {children}
      {size && outline && clipContent ? (
        <Svg pointerEvents="none" width={size.width} height={size.height} style={StyleSheet.absoluteFill}>
          <Path d={cornerMaskPath(size.width, size.height, cut, corners)} fill={maskColor} />
          <Path d={outline} fill="none" stroke={borderColor} strokeWidth={1} />
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
});
