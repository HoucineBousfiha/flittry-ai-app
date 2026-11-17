import { useSyncExternalStore } from 'react';

import type { RemoteMood } from '@/lib/backend';
import { Settings } from '@/lib/settings';

/**
 * The signed-in account's own moods (the creator, Your moods). The backend keeps them
 * (`/api/moods`, saved through Inngest); this is the phone's copy, so the list shows at once and
 * offline. It's refreshed after sign-in and on Your moods, and cleared on sign-out and account
 * deletion. Changes go through `useMoodActions` (auth.tsx), which updates this copy first and puts
 * it back if the backend says no.
 */
export type CustomMood = Omit<RemoteMood, 'updatedAt'>;

const KEY = 'flittry.customMoods.v2';

function load(): CustomMood[] {
  try {
    const saved: unknown = Settings.get(KEY);
    return typeof saved === 'string' ? (JSON.parse(saved) as CustomMood[]) : [];
  } catch {
    return [];
  }
}

let moods = load();
const listeners = new Set<() => void>();

/** Replaces the phone's copy (from the backend, or an optimistic change). */
export function setCustomMoods(next: CustomMood[]) {
  moods = next;
  Settings.set({ [KEY]: JSON.stringify(next) });
  listeners.forEach((l) => l());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Called after every change (the keyboard's copy follows them, `src/lib/keyboard.ts`). */
export const subscribeCustomMoods = subscribe;

/** The account's moods, newest first. */
export function useCustomMoods(): CustomMood[] {
  return useSyncExternalStore(subscribe, () => moods);
}

export const getCustomMoods = () => moods;
export const getCustomMood = (id: string) => moods.find((m) => m.id === id);

/** Signed out, or the account was deleted: the phone forgets them. */
export function clearCustomMoods() {
  setCustomMoods([]);
}
