import { router, usePathname, type Href } from 'expo-router';

import type { Tricky } from '@/lib/answerOptions';

import { getAnswers, getLastScreen } from './answers';

/** Onboarding screens 1–14, in order (designs: design/onboarding/screens/onb-XX.png). */
export const STEPS = [
  '/onboarding/get-started',
  '/onboarding/languages',
  '/onboarding/stare',
  '/onboarding/moods',
  '/onboarding/aha',
  '/onboarding/name',
  '/onboarding/gender',
  '/onboarding/age',
  '/onboarding/chats',
  '/onboarding/tricky',
  '/onboarding/left-on-read',
  '/onboarding/hardest',
  '/onboarding/style',
  // Right before the screens Flittry writes with AI from the answers (the recap, the persona cards):
  // what goes to OpenAI, and the user's OK (App Store 5.1.1(i)). Here the user has just answered
  // everything, so it's clear what is sent. "Not now" keeps the on-device text.
  '/onboarding/ai-consent',
  '/onboarding/heard',
  '/onboarding/persona',
  '/onboarding/keyboard-setup',
  '/onboarding/keyboard-check',
  // Chat Memory (Plus), right after the user tried the keyboard's replies: what it adds to them.
  '/onboarding/memory',
  '/onboarding/review',
  '/onboarding/notifications',
  '/onboarding/all-set',
  '/onboarding/trial',
  '/onboarding/paywall',
] as const satisfies readonly Href[];

/** Screen 15 ("Your turn, for real") was dropped and the Flittry card was merged into the persona screen, and Flittry Squad was removed; age got its own screen after gender; the AI consent screen comes right after Texting style; Chat Memory comes after the keyboard check (2026-11-21): 24 screens. */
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

/** Goes to the screen after `current` (the tricky-text answer picks the screen after Tricky texts). */
export function goNext(current: Step | '/onboarding/overthinking' | '/onboarding/reply-too-fast' | '/onboarding/glow-up') {
  const next = STEPS[STEPS.indexOf(VARIANTS[current] ?? (current as Step)) + 1];
  const { tricky } = getAnswers();
  if (next) router.push(next === '/onboarding/left-on-read' && tricky ? screenAfterTricky(tricky) : next);
}

/** The screen that follows the tricky-text answer. */
export function screenAfterTricky(tricky: Tricky) {
  return (
    {
      overthink: '/onboarding/overthinking',
      fast: '/onboarding/reply-too-fast',
      ghost: '/onboarding/left-on-read',
      glowup: '/onboarding/glow-up',
    } as const
  )[tricky];
}

/** The screen before `path` in the flow, following the user's own branch. */
function previousScreen(path: string) {
  const previous = STEPS[STEPS.indexOf(VARIANTS[path] ?? (path as Step)) - 1];
  const { tricky } = getAnswers();
  return previous === '/onboarding/left-on-read' && tricky ? screenAfterTricky(tricky) : previous;
}

export const isOnboardingScreen = (path: unknown): path is Step =>
  typeof path === 'string' && (STEPS.includes(path as Step) || path in VARIANTS);

/** The screen at the bottom of the stack: there is nothing to go back to natively from it. */
let bottomScreen: string | null = null;

/** Where to open at launch: the screen the user left onboarding on, else the first one. */
export function resumeScreen(): Step {
  const last = getLastScreen();
  const screen = isOnboardingScreen(last) ? last : STEPS[0];
  bottomScreen = screen;
  return screen;
}

/** The back arrow. After a resume there is no history yet, so it opens the previous screen itself. */
export function goBack(path: string) {
  if (path !== bottomScreen) {
    if (router.canGoBack()) router.back();
    return;
  }
  const previous = previousScreen(path);
  if (!previous) return;
  bottomScreen = previous;
  router.replace(previous);
}

/** 1-based number of the current onboarding screen, or 0 outside the flow. */
export function useStepNumber() {
  const path = usePathname();
  return STEPS.indexOf(VARIANTS[path] ?? (path as Step)) + 1;
}
