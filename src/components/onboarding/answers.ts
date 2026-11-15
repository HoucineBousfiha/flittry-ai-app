import { useSyncExternalStore } from 'react';
import { Settings } from 'react-native';

import { EMPTY_ANSWERS, type Answers } from './recap';

/** The longest name the user can give (onboarding and Settings → Your name). */
export const NAME_MAX_LENGTH = 16;

/** Saved with iOS `Settings`, read synchronously so the first frame already has them. */
const ANSWERS_KEY = 'flittry.onboardingAnswers';
const DONE_KEY = 'flittry.onboardingDone';
const NEEDS_SYNC_KEY = 'flittry.onboardingNeedsSync';
const LAST_SCREEN_KEY = 'flittry.onboardingLastScreen';
/** The recap Flittry wrote with AI from the answers (`src/lib/onboardingAi.ts`); forgotten with them. */
export const AI_RECAP_KEY = 'flittry.onboardingRecap';

function load(): Answers {
  try {
    const saved: unknown = Settings.get(ANSWERS_KEY);
    return typeof saved === 'string' ? { ...EMPTY_ANSWERS, ...JSON.parse(saved) } : EMPTY_ANSWERS;
  } catch {
    return EMPTY_ANSWERS;
  }
}

let answers = load();
const listeners = new Set<() => void>();

/** Saves what the user picked, on the device. */
export function saveAnswers(patch: Partial<Answers>) {
  answers = { ...answers, ...patch };
  Settings.set({ [ANSWERS_KEY]: JSON.stringify(answers) });
  listeners.forEach((l) => l());
}

export const getAnswers = () => answers;

/** Calls `listener` whenever an answer changes. */
export function subscribeAnswers(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAnswers(): Answers {
  return useSyncExternalStore(subscribeAnswers, () => answers);
}

export const isOnboardingDone = () => Boolean(Settings.get(DONE_KEY));
export const needsOnboardingSync = () => Boolean(Settings.get(NEEDS_SYNC_KEY));
export const markOnboardingSynced = () => Settings.set({ [NEEDS_SYNC_KEY]: 0 });
export const markNeedsSync = () => Settings.set({ [NEEDS_SYNC_KEY]: 1 });

export function setOnboardingDone(done: boolean) {
  Settings.set({ [DONE_KEY]: done ? 1 : 0, [NEEDS_SYNC_KEY]: done ? 1 : 0, [LAST_SCREEN_KEY]: '' });
}

/** The onboarding screen the user is on, to come back to it after the app is closed. */
export const saveLastScreen = (path: string) => Settings.set({ [LAST_SCREEN_KEY]: path });
export const getLastScreen = (): unknown => Settings.get(LAST_SCREEN_KEY);

/** Forgets the answers and starts onboarding over (after deleting the account; in development, from Home). */
export function resetOnboarding() {
  setOnboardingDone(false);
  answers = EMPTY_ANSWERS;
  Settings.set({ [ANSWERS_KEY]: JSON.stringify(answers), [AI_RECAP_KEY]: '' });
  listeners.forEach((l) => l());
}
