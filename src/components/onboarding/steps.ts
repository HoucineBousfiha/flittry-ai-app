import { router, usePathname, type Href } from 'expo-router';

/** Onboarding screens 1–14, in order (designs: design/onboarding/screens/onb-XX.png). */
export const STEPS = [
  '/onboarding/get-started',
  '/onboarding/languages',
  '/onboarding/stare',
  '/onboarding/moods',
  '/onboarding/aha',
  '/onboarding/name',
  '/onboarding/gender',
  '/onboarding/chats',
  '/onboarding/tricky',
  '/onboarding/left-on-read',
  '/onboarding/hardest',
  '/onboarding/style',
  '/onboarding/heard',
  '/onboarding/persona',
  '/onboarding/keyboard-setup',
  '/onboarding/keyboard-check',
  '/onboarding/review',
  '/onboarding/notifications',
  '/onboarding/all-set',
  '/onboarding/trial',
  '/onboarding/paywall',
] as const satisfies readonly Href[];

/** Screen 15 ("Your turn, for real") was dropped and the Flittry card was merged into the persona screen, and Flittry Squad was removed: 21 screens. */
export const TOTAL_STEPS = STEPS.length;

/** Screens without the progress bar (the paywall has its own close button). */
export const NO_PROGRESS: string[] = ['/onboarding/paywall'];

export type Step = (typeof STEPS)[number];

/** Screens that replace a step depending on an earlier answer (same place in the flow). */
const VARIANTS: Record<string, Step> = {
  '/onboarding/overthinking': '/onboarding/left-on-read',
  '/onboarding/reply-too-fast': '/onboarding/left-on-read',
  '/onboarding/glow-up': '/onboarding/left-on-read',
};

/** Goes to the screen after `current`. */
export function goNext(current: Step | '/onboarding/overthinking' | '/onboarding/reply-too-fast' | '/onboarding/glow-up') {
  const next = STEPS[STEPS.indexOf(VARIANTS[current] ?? (current as Step)) + 1];
  if (next) router.push(next);
}

/** 1-based number of the current onboarding screen, or 0 outside the flow. */
export function useStepNumber() {
  const path = usePathname();
  return STEPS.indexOf(VARIANTS[path] ?? (path as Step)) + 1;
}
