import { HUD_TAB_BAR_HEIGHT } from '../../../components/hud/HudTabBar';

/**
 * Salida sizes, from the Figma design "Salida · Grabando" (393 × 852 pt iPhone).
 * In a column: the module header, the map in a HUD panel, the telemetry panel
 * (segmented speedometer, distance and time) and the ride buttons.
 */

/** Distance from the screen edges. */
export const SCREEN_MARGIN = 16;
/** Gap between the blocks of the column and between stacked elements. */
export const BLOCK_GAP = 12;
/** Padding inside the telemetry panel. */
export const PANEL_PADDING = 14;

/** Below this window height (iPhone SE, 667 pt) the header and the speedometer shrink. */
export const COMPACT_HEIGHT = 750;

/** Android: the system font scale counts up to this (the same cap as the app's Text). */
const ANDROID_FONT_SCALE_CAP = 1.3;
/** Android: narrower than the narrowest iPhone (SE, 375 pt), e.g. 360 dp phones. */
const COMPACT_WIDTH = 375;

/**
 * Whether a window gets the compact layout (smaller header, figures and gaps).
 * iOS: by height alone, as always. Android: also when the system font scale
 * leaves less room than that height suggests (bigger text in the same space),
 * and on phones narrower than any iPhone the layout was made for.
 */
export function isCompactWindow(height: number, fontScale: number, platform: string, width = Infinity): boolean {
  if (height < COMPACT_HEIGHT) return true;
  if (platform !== 'android') return false;
  if (width < COMPACT_WIDTH) return true;
  return height / Math.min(Math.max(fontScale, 1), ANDROID_FONT_SCALE_CAP) < COMPACT_HEIGHT;
}

/** Speedometer width in Figma; narrow or low iPhones shrink it (see speedometerSizeFor). */
export const SPEEDOMETER_SIZE = 176;
const COMPACT_SPEEDOMETER_SIZE = 140;
const MIN_SPEEDOMETER_SIZE = 120;
/** Width of the distance and time column, right of the speedometer. */
export const DATA_COLUMN_WIDTH = 120;
/** Speed that fills the whole arc. */
export const SPEEDOMETER_MAX_KMH = 200;
/** The arc covers 240°, open at the bottom, in 30 segments (Figma). */
export const SPEEDOMETER_SWEEP_DEGREES = 240;
export const SPEEDOMETER_SEGMENTS = 30;
/** Start sweep of the arc (Figma "Arranque"), skipped with Reduce Motion. */
export const SPEEDOMETER_INTRO_MS = 700;

/** Ride buttons: 56 pt tall for gloves (P1.6). */
export const ACTION_BUTTON_HEIGHT = 56;

/** Square HUD buttons over the map (at least 44 pt). */
export const MAP_BUTTON_SIZE = 48;

/**
 * Speedometer width for a window: 176 pt as in Figma when it fits, smaller on
 * narrow iPhones so the data column keeps its room, and on low ones (compact).
 */
export function speedometerSizeFor(windowWidth: number, compact = false): number {
  const available = windowWidth - SCREEN_MARGIN * 2 - PANEL_PADDING * 2 - DATA_COLUMN_WIDTH - BLOCK_GAP * 2 - 1;
  const max = compact ? COMPACT_SPEEDOMETER_SIZE : SPEEDOMETER_SIZE;
  return Math.max(MIN_SPEEDOMETER_SIZE, Math.min(max, Math.floor(available)));
}

/** How much of the arc is filled, from 0 to 1. */
export function speedometerFraction(speedKmh: number | null): number {
  if (speedKmh === null || !Number.isFinite(speedKmh) || speedKmh <= 0) return 0;
  return Math.min(1, speedKmh / SPEEDOMETER_MAX_KMH);
}

/** Lit segments for a fraction of the arc (any speed above 0 lights at least one). */
export function litSegments(fraction: number): number {
  if (fraction <= 0) return 0;
  return Math.max(1, Math.round(fraction * SPEEDOMETER_SEGMENTS));
}

/*
 * Driving mode: while recording, Salida gives the map the room. A thin status
 * line replaces the header, the map goes edge to edge and the telemetry and the
 * buttons shrink to fixed heights, so the map share is known in advance.
 */
/** Status line ("● GRABANDO · 00:42:10") in place of the header. */
export const DRIVE_STATUS_HEIGHT = 20;
/** Gap between the blocks in driving mode, and under the buttons. */
export const DRIVE_GAP = 6;
/** Compact telemetry: speed and lean, one row of figures and the notice. */
export const DRIVE_TELEMETRY_HEIGHT = 106;
/** PAUSAR and FIN: still big enough for gloves (at least 44 pt). */
export const DRIVE_BUTTON_HEIGHT = 48;
/** Space above the column, under the status bar. */
export const DRIVE_TOP_PADDING = 4;

/** Map height and its share of the screen in driving mode, for a window and its safe areas. */
export function driveMapHeight(windowHeight: number, topInset: number, bottomInset: number): { height: number; share: number } {
  const used = topInset + DRIVE_TOP_PADDING + DRIVE_STATUS_HEIGHT
    + DRIVE_TELEMETRY_HEIGHT + DRIVE_BUTTON_HEIGHT + DRIVE_GAP * 4
    + HUD_TAB_BAR_HEIGHT + bottomInset;
  const height = windowHeight - used;
  return { height, share: height / windowHeight };
}
