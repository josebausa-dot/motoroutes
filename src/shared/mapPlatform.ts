import { Platform } from 'react-native';
import { PROVIDER_GOOGLE, type MapViewProps } from 'react-native-maps';
import { darkMapStyle } from '../utils/darkMapStyle';

/**
 * Extra MapView props per platform. Android: Google Maps with the dark HUD style
 * and without Google's own buttons (the HUD has its own). iOS: nothing, Apple
 * Maps stays as it is (`customMapStyle` would be ignored there anyway).
 */
export function platformMapProps(): Partial<MapViewProps> {
  if (Platform.OS !== 'android') return {};
  return {
    provider: PROVIDER_GOOGLE,
    customMapStyle: darkMapStyle,
    showsMyLocationButton: false,
    toolbarEnabled: false,
  };
}
