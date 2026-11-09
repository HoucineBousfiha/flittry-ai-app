import { useSyncExternalStore } from 'react';
import { Appearance, Settings } from 'react-native';

export type AppearanceMode = 'device' | 'light' | 'dark';

const KEY = 'flittry.appearance';
const listeners = new Set<() => void>();

function saved(): AppearanceMode {
  const value: unknown = Settings.get(KEY);
  return value === 'light' || value === 'dark' ? value : 'device';
}

let mode = saved();

const apply = () => Appearance.setColorScheme(mode === 'device' ? 'unspecified' : mode);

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
