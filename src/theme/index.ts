/**
 * Flittry theme for the app.
 * Ported from design/Flittry Design System/tokens/theme.ts, plus the surface
 * colors the onboarding screens use (glass cards, option rows, primary key).
 */
import { useColorScheme } from 'react-native';

import { isArabicLaunch } from '@/i18n';

export const Brand = {
  violet: '#7A4DF0',
  violetDeep: '#5B39E3',
  lavender: '#CBB2F9',
  lilac: '#DCBAFC',
  pastelPink: '#EFC3FD',
} as const;

/** Mascot colors: fills only, never text. */
export const MoodColors = {
  sweet: '#F880AE',
  sassy: '#FA4C60',
  playful: '#6CD17E',
  chill: '#66BAFA',
  confident: '#5B39E3',
} as const;

export type MoodId = keyof typeof MoodColors;

/**
 * Order whenever all five mascots are shown together. Brand rule: Sassy (red) is the
 * face of Flittry and always sits in the center.
 */
export const ONBOARDING_MOODS: MoodId[] = ['sweet', 'playful', 'sassy', 'chill', 'confident'];

const light = {
  scheme: 'light' as 'light' | 'dark',
  surfacePage: '#F6F2FF',
  /** The dim layer behind sheets and dialogs. */
  scrim: 'rgba(20,10,60,0.4)',
  surfaceRaised: '#FFFFFF',
  ink: '#2A1B5E',
  inkMuted: '#5D5288',
  inkSoft: '#8A80AE',
  ...Brand,
  /** Wordmark, links and "Skip". */
  accent: '#5B39E3',
  /** Line icons on cards and chips. */
  icon: Brand.violet as string,
  wordmark: '#5B39E3',
  onPrimary: '#FFFFFF',
  primaryGradient: 'linear-gradient(180deg, #7653F6 0%, #5D3BE6 55%, #5032DA 100%)',
  primaryShadow:
    'inset 0 2px 1px rgba(255,255,255,0.32), inset 0 -3px 0 rgba(60,30,180,0.35), 0 4px 0 #4A2BCB, 0 14px 26px rgba(91,57,227,0.32)',
  primaryBorder: 'rgba(160,135,255,0.9)',
  lockedGradient: 'linear-gradient(180deg, #ACA8BC 0%, #928EA6 55%, #86829B 100%)',
  lockedShadow:
    'inset 0 2px 1px rgba(255,255,255,0.32), inset 0 -3px 0 rgba(70,66,92,0.3), 0 4px 0 #736F88, 0 14px 26px rgba(90,85,115,0.28)',
  lockedBorder: 'rgba(196,192,210,0.9)',
  glass: 'rgba(255,255,255,0.62)',
  glassBorder: 'rgba(255,255,255,0.95)',
  glassShadow: '0 14px 34px rgba(122,77,240,0.16), inset 0 1px 0 rgba(255,255,255,1)',
  /** Top edge of the Home sky (bg-light-moodv3.png), shown above the picture. */
  homeSkyTop: '#0277FC',
  /** Alerts and destructive actions: the unread dot, Delete. */
  danger: '#F2354B',
  /** Done / copied (the keyboard's green). */
  success: '#1F9D57',
  /** Flittry Plus's gold (its crown), the keyboard's too (`KeyboardTheme.gold`). */
  gold: '#F5B83D',
  row: 'rgba(255,255,255,0.58)',
  rowBorder: 'rgba(255,255,255,0.95)',
  rowShadow: '0 6px 16px rgba(122,77,240,0.10), inset 0 1px 0 rgba(255,255,255,1)',
  rowSelectedBorder: '#9C7CF7',
  radio: '#A99FCB',
  bubble: 'rgba(255,255,255,0.9)',
  bubbleGrey: '#ECEAF2',
  key: '#FFFFFF',
  keyDark: '#D5D3E0',
  keyboard: 'rgba(255,255,255,0.55)',
  /** The Flittry keyboard's background, top to bottom (as targets/keyboard/KeyboardTheme.swift). */
  keyboardTop: '#F2F3F6',
  keyboardBottom: '#E5E7EC',
  /** The rest of the Flittry keyboard's colors, the same as KeyboardTheme.swift (drawn copies of it). */
  kbKey: '#FFFFFF',
  kbKeyBottom: '#F5F6F8',
  kbFn: '#D8DBE2',
  kbFnBottom: '#CCD0D8',
  kbInk: '#1C1E26',
  kbAccent: '#4F46E5',
  kbPrimaryTop: '#5A55EE',
  kbPrimaryBottom: '#4338CA',
  kbShadow: 'rgba(28,32,48,0.22)',
  kbSpaceMood: 0.45,
  divider: 'rgba(122,77,240,0.12)',
  orbit: 'rgba(255,255,255,0.7)',
};

export type Theme = typeof light;

const dark: Theme = {
  scheme: 'dark',
  surfacePage: '#170D30',
  scrim: 'rgba(5,2,18,0.6)',
  surfaceRaised: '#2A1F4F',
  ink: '#F3EFFF',
  inkMuted: '#B9B0D9',
  inkSoft: '#8F86B5',
  ...Brand,
  accent: '#B9A2FF',
  icon: '#B9A2FF',
  wordmark: '#B49BFF',
  onPrimary: '#FFFFFF',
  primaryGradient: 'linear-gradient(180deg, #8461FA 0%, #6644EC 55%, #5536DE 100%)',
  primaryShadow:
    'inset 0 2px 1px rgba(255,255,255,0.28), inset 0 -3px 0 rgba(40,20,140,0.4), 0 4px 0 #3B21A8, 0 14px 30px rgba(122,77,240,0.45)',
  primaryBorder: 'rgba(170,145,255,0.7)',
  lockedGradient: 'linear-gradient(180deg, #6E6889 0%, #5A5476 55%, #4F4A6A 100%)',
  lockedShadow:
    'inset 0 2px 1px rgba(255,255,255,0.22), inset 0 -3px 0 rgba(25,20,50,0.35), 0 4px 0 #3D3855, 0 14px 30px rgba(0,0,0,0.35)',
  lockedBorder: 'rgba(150,144,175,0.6)',
  glass: 'rgba(42,31,79,0.62)',
  glassBorder: 'rgba(203,178,249,0.18)',
  glassShadow: '0 14px 34px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.08)',
  /** Top edge of the Home sky (bg-dark-moodv3.png), shown above the picture. */
  homeSkyTop: '#00014B',
  /** Alerts and destructive actions: the unread dot, Delete. */
  danger: '#FF4D61',
  success: '#34C77B',
  gold: '#FFD36B',
  row: 'rgba(42,31,79,0.66)',
  rowBorder: 'rgba(203,178,249,0.14)',
  rowShadow: '0 6px 16px rgba(0,0,0,0.25), inset 0 1px 0 rgba(255,255,255,0.06)',
  rowSelectedBorder: '#9C7CF7',
  radio: '#7D74A6',
  bubble: 'rgba(58,45,104,0.92)',
  bubbleGrey: '#3A2F63',
  key: '#3A2F63',
  keyDark: '#2A2149',
  keyboard: 'rgba(42,31,79,0.6)',
  keyboardTop: '#1D1F26',
  keyboardBottom: '#14151A',
  kbKey: '#3A3D47',
  kbKeyBottom: '#30333C',
  kbFn: '#2A2C34',
  kbFnBottom: '#23252C',
  kbInk: '#F1F2F5',
  kbAccent: '#8B93F8',
  kbPrimaryTop: '#6366F1',
  kbPrimaryBottom: '#4F46E5',
  kbShadow: 'rgba(0,0,0,0.5)',
  kbSpaceMood: 0.5,
  divider: 'rgba(203,178,249,0.14)',
  orbit: 'rgba(203,178,249,0.25)',
};

/** Both themes, for showing one regardless of the current mode (Settings previews). */
export const THEMES = { light, dark };

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

/** Fonts loaded in the root layout (@expo-google-fonts). */
const LATIN_FONTS = {
  display: 'Fredoka_600SemiBold',
  displayBold: 'Fredoka_700Bold',
  displayMedium: 'Fredoka_500Medium',
  body: 'Nunito_500Medium',
  bodySemi: 'Nunito_600SemiBold',
  bodyBold: 'Nunito_700Bold',
} as const;

/** Fredoka and Nunito have no Arabic letters. Baloo Bhaijaan 2 is the rounded match for Fredoka. */
const ARABIC_FONTS = {
  display: 'BalooBhaijaan2_600SemiBold',
  displayBold: 'BalooBhaijaan2_700Bold',
  displayMedium: 'BalooBhaijaan2_500Medium',
  body: 'Tajawal_500Medium',
  bodySemi: 'Tajawal_700Bold',
  bodyBold: 'Tajawal_800ExtraBold',
} as const;

/** Chosen once per launch: moving to or from Arabic restarts the app. */
export const Fonts = isArabicLaunch ? ARABIC_FONTS : LATIN_FONTS;

/** Letter spacing, except in Arabic, where it would break the joined letters apart. */
export const tracking = (spacing: number) => (isArabicLaunch ? 0 : spacing);
