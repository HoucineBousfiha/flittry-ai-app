import { useSyncExternalStore } from 'react';
import { Settings } from 'react-native';

import type { MoodId } from '@/theme';

/**
 * The user's own moods (the creator, `/mood/new`). Kept on the phone for now; saving them to
 * `custom_moods` through Inngest, and showing them in the keyboard, come with M5/M8.
 */
export type CustomMood = {
  id: string;
  name: string;
  /** Its face: one of the 5 mascots. */
  mascot: MoodId;
  traits: string[];
  /** 0 short, 1 medium, 2 long. */
  length: number;
  /** 0 none, 1 a few, 2 lots. */
  emojis: number;
  /** 0 casual, 1 balanced, 2 formal. */
  tone: number;
  notes: string;
  createdAt: number;
};

const KEY = 'flittry.customMoods';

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

function save(next: CustomMood[]) {
  moods = next;
  Settings.set({ [KEY]: JSON.stringify(next) });
  listeners.forEach((l) => l());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The custom moods, newest first. */
export function useCustomMoods(): CustomMood[] {
  return useSyncExternalStore(subscribe, () => moods);
}

export const getCustomMood = (id: string) => moods.find((m) => m.id === id);

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Adds a new mood, or replaces the one with the same id (editing). */
export function saveCustomMood(mood: Omit<CustomMood, 'id' | 'createdAt'> & { id?: string }) {
  const existing = mood.id ? getCustomMood(mood.id) : undefined;
  if (existing) return save(moods.map((m) => (m.id === existing.id ? { ...existing, ...mood, id: existing.id } : m)));
  save([{ ...mood, id: newId(), createdAt: Date.now() }, ...moods]);
}

export function deleteCustomMood(id: string) {
  save(moods.filter((m) => m.id !== id));
}

/** A copy right after the original, named "<name> (copy)" by the caller. */
export function duplicateCustomMood(id: string, name: string) {
  const original = getCustomMood(id);
  if (!original) return;
  const copy = { ...original, id: newId(), name, createdAt: Date.now() };
  const at = moods.indexOf(original);
  save([...moods.slice(0, at + 1), copy, ...moods.slice(at + 1)]);
}

/** Forgets them all (Delete account). */
export function clearCustomMoods() {
  save([]);
}
