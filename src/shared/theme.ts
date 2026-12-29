/**
 * Design tokens for the whole app: every colour comes from here. Figma "HUD /
 * componentes y reglas" (MotoRoutes, diseño definitivo), black base and a few
 * colours, each with one job:
 *
 * - Black (`background`) is the base; panels (`panel`) and structure in metal
 *   grey (`metal`, `border`): lines, outlines, the empty speedometer segments.
 *   Metal is never used for text.
 * - Orange (`primary`): actions. Buttons, the active tab, the recorded ride and
 *   notices that ask for something.
 * - Lime (`data`): state and data. Figures (km, odometer, maximums), "listo"
 *   and GPS states, and the planned route (`plannedRoute`).
 * - White for reading (`text`, also `title` for titles and names) and grey for
 *   what is secondary (`textMuted`).
 * - Pure white (`textBright`) only where the sun matters: the big speed of
 *   Salida and its notices (hazards, GPS, the group).
 * - Red (`danger`) only for danger and deleting; amber (`hazard`) for road hazards.
 *
 * A colour never goes alone: always with a label or an icon. On every surface
 * (background, panel, surface) `text`, `textMuted` and `data` pass WCAG AA for
 * normal text (4.5:1); tests/limeTheme.test.js checks it.
 */
const ORANGE = '#FF591F';
const LIME = '#C9FF35';
const READ = '#F5F6EF';
const METAL = '#363D39';

export const colors = {
  /** Orange: actions, the active tab, the recorded ride. */
  primary: ORANGE,
  /** Orange for text and icons on dark surfaces. */
  primaryText: ORANGE,
  /** Orange tint: the active tab and icon backgrounds. */
  primarySurface: 'rgba(255, 89, 31, 0.16)',
  /** Orange ring around a big icon (welcome). */
  primaryBorder: 'rgba(255, 89, 31, 0.4)',
  /** Text and icons on top of the orange. */
  onPrimary: '#000000',

  /** Black base. */
  background: '#000000',
  /** Inputs and rows inside a panel: a step above it. */
  surface: '#1A1F1C',
  /** HUD panels, cards and dialogs. */
  panel: '#121614',
  /** Buttons and labels over the map (panel at 92 %). */
  surfaceOverlay: 'rgba(18, 22, 20, 0.92)',
  /** Data card over the map (panel at 96 %). */
  panelOverlay: 'rgba(18, 22, 20, 0.96)',
  /** Dark backdrop behind dialogs and sheets. */
  backdrop: 'rgba(0, 0, 0, 0.8)',
  /** Lighter dimming behind a bottom panel, so the map still shows through. */
  scrim: 'rgba(0, 0, 0, 0.5)',
  /** Metal grey: structure (outlines, lines, empty segments). Never text. */
  metal: METAL,
  /** Outlines of panels, cards and inputs: the metal. */
  border: METAL,
  /** White for reading (about 19:1 on the base). */
  text: READ,
  /** Secondary text: labels, dates, units (about 9:1 on the panel). */
  textMuted: '#ABB3AE',
  /** Pure white, only for the sun exceptions: big speed, Salida notices. */
  textBright: '#FFFFFF',
  /** Big screen titles and names (of a motorcycle, a ride, a group ride): reading white. */
  title: READ,
  /** Placeholders and the least important text. */
  textSubtle: '#7D8681',

  /** "● GRABANDO" dot: recording is an action under way. */
  recording: ORANGE,
  /** "● LISTO" and GPS dots: a state, in lime. */
  success: LIME,

  /** Problems the rider can fix (GPS, permissions, notices). */
  warning: '#F59E0B',
  warningText: '#FFCF83',
  warningBorder: 'rgba(255, 184, 77, 0.35)',
  warningSurface: 'rgba(32, 23, 11, 0.94)',

  /**
   * Road hazards (gravel, roadworks, police) and the report button: amber, so a
   * hazard never looks like the orange actions. Speed cameras use `danger`.
   */
  hazard: '#FFB020',
  /** Amber circle behind the safety icon in the welcome. */
  hazardSurface: 'rgba(255,176,32,0.14)',
  hazardBorder: 'rgba(255,176,32,0.4)',

  danger: '#D7261E',
  /** Red for text and icons on dark surfaces (errors, delete). */
  dangerText: '#FF6B63',
  /** Background and border of delete buttons and error boxes. */
  dangerSurface: 'rgba(215, 38, 30, 0.14)',
  dangerBorder: 'rgba(215, 38, 30, 0.45)',

  /** Number plate in the garage: white plate, black text, blue EU band. */
  plate: '#FFFFFF',
  plateText: '#111111',
  plateBand: '#1E40AF',

  /** Lime: state and data (figures, achievements, the motorcycle in use, who goes). */
  data: LIME,
  /** Lime tint for halos and the background of lime figures (14 %). */
  dataSurface: 'rgba(201, 255, 53, 0.14)',
  /** Soft lime border (40 %). */
  dataBorder: 'rgba(201, 255, 53, 0.4)',
  /** Text and icons on top of lime. */
  onData: '#000000',

  /** The planned route in lime: distinct from the orange recorded ride. */
  plannedRoute: LIME,
  /** Cream shell of the helmet logo (docs/design/casco.svg and the app icon). */
  helmet: '#F5EFDF',
} as const;

/**
 * The Google map on Android (Apple Maps on iPhone has its own dark map): dark
 * but readable at a glance, like Apple's. A very dark grey land (not black, so
 * the HUD panels still stand out), grey streets, the main roads in a muted
 * orange that stays well below the bright orange of the recorded ride, dark
 * blue water and very muted green parks, and light labels with a dark outline.
 * Two strengths: `contrast` (the one used, for daylight on the handlebar) and
 * `soft` (closer to Apple's night look).
 */
export interface MapPalette {
  land: string;
  manMade: string;
  park: string;
  water: string;
  street: string;
  arterial: string;
  highway: string;
  roadOutline: string;
  border: string;
  label: string;
  roadLabel: string;
  waterLabel: string;
  labelOutline: string;
}

export const mapPalettes: Record<'contrast' | 'soft', MapPalette> = {
  contrast: {
    land: '#1C1F1E',
    manMade: '#242827',
    park: '#1F3324',
    water: '#0E2A45',
    street: '#5F6661',
    arterial: '#7D847E',
    highway: '#9C4F2E',
    roadOutline: '#141716',
    border: '#56605A',
    label: '#F0F2EC',
    roadLabel: '#D3D8D0',
    waterLabel: '#7FA3C4',
    labelOutline: '#0A0C0B',
  },
  soft: {
    land: '#202322',
    manMade: '#262A28',
    park: '#1D2A21',
    water: '#11253A',
    street: '#4B514D',
    arterial: '#5E6560',
    highway: '#8C4A2B',
    roadOutline: '#1A1D1C',
    border: '#454C47',
    label: '#D4D8D1',
    roadLabel: '#AEB4AC',
    waterLabel: '#6A8AA8',
    labelOutline: '#121413',
  },
};

/**
 * Companions in a group ride (map markers and the list in Salida): one colour
 * each, far from the orange of the rider's ride, the lime route and data, and
 * the amber hazards.
 */
export const groupColors = ['#A78BFA', '#F472B6', '#60A5FA', '#E879F9', '#E2C799', '#6EE7B7'] as const;

/**
 * Typefaces (loaded in App.tsx with useFonts, see src/shared/fonts.ts). Barlow
 * Condensed for titles and big figures, IBM Plex Mono for HUD labels and
 * states, and the system font (SF Pro) for reading and actions. With these
 * families do not set fontWeight: each one is a single face.
 */
export const fonts = {
  /** Screen titles ("SALIDA"): Barlow Condensed ExtraBold Italic. */
  display: 'BarlowCondensed_800ExtraBold_Italic',
  /** Big figures (speed, km, time): Barlow Condensed Bold Italic. */
  figures: 'BarlowCondensed_700Bold_Italic',
  /** Labels and states ("MR // 01 · COCKPIT"): IBM Plex Mono Medium. */
  mono: 'IBMPlexMono_500Medium',
} as const;

/** Text sizes in pt. On the handlebar the minimum for anything to read while riding is `md`. */
export const fontSizes = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 17,
  xl: 21,
  xxl: 28,
} as const;

export const fontWeights = {
  regular: '400',
  semibold: '600',
  bold: '800',
  heavy: '900',
} as const;

/** Spacing scale in px (gaps, paddings and margins). */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

/** Corner radii in px. */
export const radii = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

/** Minimum touch target (Apple recommends 44 pt). */
export const MIN_TOUCH_SIZE = 44;
