import { useSyncExternalStore } from 'react';

import { SAMPLE_ANSWERS, type Answers } from './recap';

/**
 * The onboarding answers, kept in memory while onboarding runs. Screens save what the user picks
 * with `saveAnswers`; anything not answered yet falls back to the sample answers.
 * Later this is saved to the device and to the profile.
 */
let answers: Answers = SAMPLE_ANSWERS;
const listeners = new Set<() => void>();

export function saveAnswers(patch: Partial<Answers>) {
  answers = { ...answers, ...patch };
  listeners.forEach((l) => l());
}

export function useAnswers(): Answers {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => answers,
  );
}
