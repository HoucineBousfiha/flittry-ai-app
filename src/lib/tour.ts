import { useSyncExternalStore } from 'react';

import { Settings } from '@/lib/settings';

/**
 * The Home tips (first time on Home after onboarding): whether they were shown, so they never come
 * back on their own, and so the "Save your Flittry" offer waits until they're done.
 */
const KEY = 'flittry.homeTourDone';
const listeners = new Set<() => void>();
let done = Boolean(Settings.get(KEY));

export const isTourDone = () => done;

export function setTourDone(value = true) {
  done = value;
  Settings.set({ [KEY]: value ? 1 : 0 });
  listeners.forEach((l) => l());
}

export function useTourDone() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => done,
  );
}
