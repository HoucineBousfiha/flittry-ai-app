import { useSyncExternalStore } from 'react';

import { Settings } from '@/lib/settings';

/**
 * The mood replies are written in, when it's one of the user's own (Home → Reply in the mood). Null:
 * a Flittry mood is active (the profile's default mood). A custom mood that no longer exists (deleted,
 * signed out) counts as null. Kept on the phone; the keyboard gets it with the custom moods (M5).
 */
const KEY = 'flittry.activeCustomMood';
const listeners = new Set<() => void>();
let active: string | null = (Settings.get(KEY) as string | undefined) || null;

export const getActiveCustomMood = () => active;

export function setActiveCustomMood(id: string | null) {
  active = id;
  Settings.set({ [KEY]: id ?? '' });
  listeners.forEach((l) => l());
}

export function useActiveCustomMood() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => active,
  );
}
