import { Platform, useWindowDimensions } from 'react-native';
import { isCompactWindow } from '../screens/components/tracker/trackerLayout';

/** Compact layout for this window: low screens; on Android also narrow screens and a large system font. */
export function useCompactLayout(): boolean {
  const { height, width, fontScale } = useWindowDimensions();
  return isCompactWindow(height, fontScale, Platform.OS, width);
}

/**
 * Extra tightening for compact Android windows only (Planificar fields, empty
 * garage): the iPhone layout, SE included, stays exactly as designed.
 */
export function useAndroidCompactLayout(): boolean {
  const compact = useCompactLayout();
  return compact && Platform.OS === 'android';
}
