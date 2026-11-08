/**
 * Flittry design tokens for React Native / Expo.
 * Source of truth: tokens/tokens.json (Flittry design system).
 * Image paths below assume this file lives at <app>/assets/design-system/theme.ts,
 * with mascots in <app>/assets/images/mascots and the logo kit in <app>/assets/images/brand/logo-kit.
 *
 * Usage:
 *   import { Colors, Fonts, Type, Spacing, Radius, Shadows, Moods, DEFAULT_MOOD } from '@/assets/design-system/theme';
 *   const c = Colors[colorScheme ?? 'light'];
 */
import { Platform, TextStyle, ViewStyle } from 'react-native';

/* ───────────── Colors ───────────── */

/** Brand colors that are the same in light and dark. */
export const Brand = {
  /** Brand color: flat mark, sparkle, large shapes. White text on it: 5.06:1. */
  violet: '#7A4DF0',
  /** Primary buttons and links. White text on it: 6.69:1. */
  violetDeep: '#5B39E3',
  /** Background wash (logo background). */
  lavender: '#CBB2F9',
  /** Background wash (logo background middle tone). */
  lilac: '#DCBAFC',
  /** Background wash (logo background light end). */
  pastelPink: '#EFC3FD',
} as const;

/** Mascot colors — fills only, NEVER for text. Sassy is a mood, never an error state. */
export const MoodColors = {
  sweet: '#F880AE',
  sassy: '#FA4C60',
  playful: '#6CD17E',
  chill: '#66BAFA',
  confident: '#5B39E3',
} as const;

export const Colors = {
  light: {
    surfacePage: '#F6F2FF', // page background
    surfaceRaised: '#FFFFFF', // cards, sheets, keys
    ink: '#2A1B5E', // main text, wordmark
    inkMuted: '#5D5288', // secondary text
    ...Brand,
    tint: Brand.violetDeep,
    onPrimary: '#FFFFFF',
  },
  dark: {
    surfacePage: '#170D30',
    surfaceRaised: '#2A1F4F',
    ink: '#F3EFFF',
    inkMuted: '#B9B0D9',
    ...Brand,
    tint: Brand.violet,
    onPrimary: '#FFFFFF',
  },
} as const;

export type ColorScheme = keyof typeof Colors;

/* ───────────── Type ───────────── */
/**
 * Fonts: Fredoka (display) and Nunito (body), both Google Fonts.
 *   npx expo install @expo-google-fonts/fredoka @expo-google-fonts/nunito expo-font
 * Load with useFonts({ Fredoka_600SemiBold, Nunito_500Medium, Nunito_600SemiBold, Nunito_700Bold }).
 * On iOS the README says body text may use the rounded system font instead.
 */
export const Fonts = {
  display: 'Fredoka_600SemiBold',
  body: 'Nunito_500Medium',
  bodySemi: 'Nunito_600SemiBold',
  bodyBold: 'Nunito_700Bold',
  /** Fallback rounded system font on iOS. */
  systemRounded: Platform.select({ ios: 'ui-rounded', default: undefined }),
} as const;

export const Type = {
  displayLg: { fontFamily: Fonts.display, fontSize: 48, lineHeight: 52 },
  displayMd: { fontFamily: Fonts.display, fontSize: 32, lineHeight: 38 },
  title: { fontFamily: Fonts.display, fontSize: 22, lineHeight: 28 },
  body: { fontFamily: Fonts.body, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: Fonts.bodyBold, fontSize: 16, lineHeight: 24 },
  caption: { fontFamily: Fonts.bodySemi, fontSize: 13, lineHeight: 18 },
} satisfies Record<string, TextStyle>;

/* ───────────── Spacing & radius ───────────── */

export const Spacing = {
  s1: 4, // icon gaps
  s2: 8, // gaps between keys
  s4: 16, // card padding, phone gutters
  s6: 24, // section gaps
  s10: 40, // large section gaps
} as const;

export const Radius = {
  key: 14, // keys, small controls
  card: 24, // cards, sheets
  pill: 999, // buttons, space bar, mood chips
} as const;

/* ───────────── Shadows ───────────── */
/**
 * CSS originals (web):
 *   glow-soft:   0 10px 28px rgba(122,77,240,0.28)
 *   key-rest:    inset 0 1px 0 rgba(255,255,255,0.9), 0 3px 0 rgba(122,77,240,0.22), 0 10px 22px rgba(122,77,240,0.22)
 *   key-pressed: inset 0 2px 6px rgba(91,57,227,0.25), 0 1px 0 rgba(122,77,240,0.25)
 * React Native has no inset/multi shadows, so these are the closest single-shadow approximations.
 * (RN 0.76+ new arch also supports `boxShadow` with the CSS strings above.)
 */
export const Shadows = {
  glowSoft: {
    shadowColor: Brand.violet,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 8,
  },
  keyRest: {
    shadowColor: Brand.violet,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 11,
    elevation: 5,
  },
  keyPressed: {
    shadowColor: Brand.violetDeep,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 1,
  },
} satisfies Record<string, ViewStyle>;

export const ShadowsCSS = {
  glowSoft: '0 10px 28px rgba(122,77,240,0.28)',
  keyRest:
    'inset 0 1px 0 rgba(255,255,255,0.9), 0 3px 0 rgba(122,77,240,0.22), 0 10px 22px rgba(122,77,240,0.22)',
  keyPressed: 'inset 0 2px 6px rgba(91,57,227,0.25), 0 1px 0 rgba(122,77,240,0.25)',
} as const;

/* ───────────── Moods (mascots) ───────────── */
/** Always in this order, so Sassy (the default) sits in the center: Sweet, Playful, Sassy, Chill, Confident. */
export const Moods = [
  { id: 'sweet', label: 'Sweet', color: MoodColors.sweet, image: require('../images/mascots/sweet.png') },
  { id: 'playful', label: 'Playful', color: MoodColors.playful, image: require('../images/mascots/playful.png') },
  { id: 'sassy', label: 'Sassy', color: MoodColors.sassy, image: require('../images/mascots/sassy.png') },
  { id: 'chill', label: 'Chill', color: MoodColors.chill, image: require('../images/mascots/chill.png') },
  { id: 'confident', label: 'Confident', color: MoodColors.confident, image: require('../images/mascots/confident.png') },
] as const;

export type MoodId = (typeof Moods)[number]['id'];

/** Sassy, the hot 🥵🔥 mood, is selected by default. */
export const DEFAULT_MOOD: MoodId = 'sassy';

/* ───────────── Brand images ───────────── */

export const BrandImages = {
  appIcon: require('../images/brand/logo-kit/marketing/flittry-icon-light-rounded-1024.png'), // Hold & Slide icon, light
  appIconDark: require('../images/brand/logo-kit/marketing/flittry-icon-dark-rounded-1024.png'),
  appIconSmall: require('../images/brand/logo-kit/marketing/flittry-icon-small-rounded-512.png'), // for 29–87 px
  lockupLight: require('../images/brand/logo-kit/lockups/flittry-lockup-horizontal-light.png'),
  lockupDark: require('../images/brand/logo-kit/lockups/flittry-lockup-horizontal-dark.png'),
  splash: require('../images/brand/logo-kit/web/splash-icon.png'),
} as const;
