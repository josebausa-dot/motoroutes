import { BarlowCondensed_700Bold_Italic } from '@expo-google-fonts/barlow-condensed/700Bold_Italic';
import { BarlowCondensed_800ExtraBold_Italic } from '@expo-google-fonts/barlow-condensed/800ExtraBold_Italic';
import { IBMPlexMono_500Medium } from '@expo-google-fonts/ibm-plex-mono/500Medium';
import type { FontSource } from 'expo-font';
import { fonts } from './theme';

/**
 * The three faces of the HUD, for useFonts in App.tsx: only these, so the app
 * stays small. Loaded at runtime (no new native build needed).
 */
export const appFonts: Record<(typeof fonts)[keyof typeof fonts], FontSource> = {
  [fonts.display]: BarlowCondensed_800ExtraBold_Italic,
  [fonts.figures]: BarlowCondensed_700Bold_Italic,
  [fonts.mono]: IBMPlexMono_500Medium,
};
