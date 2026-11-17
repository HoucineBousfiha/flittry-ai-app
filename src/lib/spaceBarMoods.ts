import { useSyncExternalStore } from 'react';

import type { CustomMood } from '@/lib/customMoods';
import { ONBOARDING_MOODS, type MoodId } from '@/theme';
import { Settings } from '@/lib/settings';

/**
 * The moods on the keyboard's space bar (hold it and slide to switch), in order: up to 5, Flittry
 * moods (`sweet`…) and the user's own (`custom:<id>`). Edited on Your moods → Space bar moods and in
 * the keyboard's Moods panel; both keep `at` (ms) and the newest wins (the keyboard's copy comes back
 * through `src/lib/keyboard.ts`). Kept on this phone only, like the keyboard itself.
 */
export type SpaceBarMoods = { ids: string[]; at: number };

export const SPACE_BAR_MAX = 5;
/** The five in the brand order (Sassy, the face of Flittry, in the center). */
export const DEFAULT_SPACE_BAR: readonly string[] = ONBOARDING_MOODS;

const KEY = 'flittry.spaceBarMoods';
const FLITTRY = new Set<string>(ONBOARDING_MOODS);

export const customId = (id: string) => `custom:${id}`;

function load(): SpaceBarMoods | null {
  try {
    const saved: unknown = Settings.get(KEY);
    if (typeof saved !== 'string') return null;
    const parsed = JSON.parse(saved) as SpaceBarMoods;
    return Array.isArray(parsed.ids) && typeof parsed.at === 'number' ? parsed : null;
  } catch {
    return null;
  }
}

let current = load();
const listeners = new Set<() => void>();

function save(next: SpaceBarMoods) {
  current = next;
  Settings.set({ [KEY]: JSON.stringify(next) });
  listeners.forEach((l) => l());
}

/** The user's order (nil: never changed, the default). */
export const getSpaceBarMoods = () => current;

/** Saves a new order (at most 5, no repeats). */
export function setSpaceBarIds(ids: string[]) {
  save({ ids: [...new Set(ids)].slice(0, SPACE_BAR_MAX), at: Date.now() });
}

/** Back to the five Flittry moods in the brand order. */
export function restoreSpaceBar() {
  setSpaceBarIds([...DEFAULT_SPACE_BAR]);
}

/** The keyboard's copy, if it's newer than this one (changed in the keyboard). True if taken. */
export function adoptSpaceBarIfNewer(other: SpaceBarMoods | null): boolean {
  if (!other || !Array.isArray(other.ids) || (current && current.at >= other.at)) return false;
  save({ ids: other.ids.slice(0, SPACE_BAR_MAX), at: other.at });
  return true;
}

export const subscribeSpaceBar = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useSpaceBarMoods(): SpaceBarMoods | null {
  return useSyncExternalStore(subscribeSpaceBar, () => current);
}

export type SpaceBarItem = { key: string; kind: 'flittry'; mood: MoodId } | { key: string; kind: 'custom'; mood: CustomMood };

/**
 * What the space bar really shows: the saved order without what can't be used (Sassy under 18, a
 * deleted or locked mood of their own); the default if nothing is left.
 */
export function resolveSpaceBar(ids: readonly string[] | undefined, custom: CustomMood[], adult: boolean): SpaceBarItem[] {
  const usable = (list: readonly string[]) =>
    list.flatMap((key): SpaceBarItem[] => {
      if (FLITTRY.has(key)) return key === 'sassy' && !adult ? [] : [{ key, kind: 'flittry', mood: key as MoodId }];
      const mood = key.startsWith('custom:') ? custom.find((m) => customId(m.id) === key) : undefined;
      return mood && !mood.locked ? [{ key, kind: 'custom', mood }] : [];
    });
  const items = usable(ids ?? DEFAULT_SPACE_BAR);
  return items.length ? items : usable(DEFAULT_SPACE_BAR);
}
