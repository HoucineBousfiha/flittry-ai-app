import { isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useWindowDimensions } from 'react-native';

import { isArabicLaunch } from '@/i18n';

/** Liquid Glass needs iOS 26+; older systems fall back to the frosted card style. */
export const LIQUID_GLASS = isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

/**
 * Shared onboarding design tokens, in points for a 402 pt wide iPhone.
 * Every onboarding screen uses these, so buttons, the Flittry header, titles,
 * rows and spacing look the same from screen to screen.
 * Values come from the common sizes in design/onboarding/screens.
 */
const BASE = {
  gutter: 24,
  space: { xs: 4, sm: 8, md: 12, lg: 20, xl: 28, xxl: 40 },

  header: { wordmarkWidth: 132 },
  title: { size: 36, line: 40 },
  titleHero: { size: 44, line: 48 },
  subtitle: { size: 17, line: 23 },
  body: { size: 17, line: 25 },
  caption: { size: 13, line: 18 },

  mascotRow: { size: 62, gap: 9 },

  row: { height: 56, radius: 18, label: 18, gap: 10, padding: 18, compact: 46 },
  chip: { height: 44, label: 16 },
  card: { radius: 26, padding: 22 },

  button: { height: 60, label: 22 },
  link: { size: 15 },
  skip: { size: 16 },
} as const;

/** Arabic letters are taller and read larger at the same size, so they get more line height. */
const ARABIC_TYPE = {
  title: { size: 33, line: 50 },
  titleHero: { size: 40, line: 58 },
  subtitle: { size: 17, line: 27 },
  body: { size: 17, line: 28 },
  caption: { size: 13, line: 20 },
};

type Scaled<T> = { [K in keyof T]: T[K] extends number ? number : Scaled<T[K]> };

function scale<T extends object>(o: T, k: number): Scaled<T> {
  return Object.fromEntries(
    Object.entries(o).map(([key, v]) => [key, typeof v === 'number' ? Math.round(v * k * 10) / 10 : scale(v as object, k)]),
  ) as Scaled<T>;
}

/** Onboarding tokens scaled to the current screen width. */
export function useOB() {
  const { width } = useWindowDimensions();
  const k = Math.min(Math.max(width / 402, 0.85), 1.12);
  const s = (n: number) => Math.round(n * k * 10) / 10;
  const scaled = scale(isArabicLaunch ? { ...BASE, ...ARABIC_TYPE } : BASE, k);
  return {
    ...scaled,
    /** Real width inside the page gutters on this phone. */
    content: width - scaled.gutter * 2,
    k,
    /** Points, scaled to the screen width. */
    s,
    /** Reference px (1024 wide onboarding PNGs) → points. For illustration internals only. */
    r: (px: number) => s((px * 402) / 1024),
  };
}

export type OB = ReturnType<typeof useOB>;
