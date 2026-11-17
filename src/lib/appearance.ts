import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';

import { Settings } from '@/lib/settings';

export type AppearanceMode = 'device' | 'light' | 'dark';

const KEY = 'flittry.appearance';
const listeners = new Set<() => void>();

function saved(): AppearanceMode {
  const value: unknown = Settings.get(KEY);
  return value === 'light' || value === 'dark' ? value : 'device';
}

let mode = saved();

// `?.`: React Native Web has no setColorScheme, and the web build is only rendered while exporting the API.
const apply = () => Appearance.setColorScheme?.(mode === 'device' ? 'unspecified' : mode);

/** Called once at startup, before the first screen draws. */
export const applySavedAppearance = apply;

export function setAppearanceMode(next: AppearanceMode) {
  mode = next;
  Settings.set({ [KEY]: next });
  apply();
  listeners.forEach((l) => l());
}

export function useAppearanceMode(): AppearanceMode {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => mode,
  );
}
