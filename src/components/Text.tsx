import type { ComponentProps } from 'react';
import { Platform, Text as NativeText, StyleSheet } from 'react-native';
import { fonts } from '../shared/theme';

/**
 * Largest system font scale on Android for text that sets no limit of its own:
 * big enough for accessibility, small enough that panels and fields keep their
 * size. Text with its own maxFontSizeMultiplier keeps it.
 */
export const ANDROID_MAX_FONT_SCALE = 1.3;

const customFonts = new Set<string>(Object.values(fonts));

/** Android adds space above and below every font; Barlow and Plex Mono do not need it. */
const androidFontFix = { includeFontPadding: false } as const;

/** For a TextInput: the same cap on Android, none on iOS (as before). */
export function inputMaxFontScale(): number | undefined {
  return Platform.OS === 'android' ? ANDROID_MAX_FONT_SCALE : undefined;
}

/**
 * The app's Text: React Native's Text, plus on Android a cap on the system font
 * scale and no extra font padding on the HUD fonts. On iOS it passes everything
 * through untouched.
 */
export function Text(props: ComponentProps<typeof NativeText>) {
  if (Platform.OS !== 'android') return <NativeText {...props} />;
  const fontFamily = StyleSheet.flatten(props.style)?.fontFamily;
  const style = fontFamily && customFonts.has(fontFamily) ? [props.style, androidFontFix] : props.style;
  return <NativeText maxFontSizeMultiplier={ANDROID_MAX_FONT_SCALE} {...props} style={style} />;
}
