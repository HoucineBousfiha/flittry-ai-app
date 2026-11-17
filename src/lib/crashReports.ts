import { useSyncExternalStore } from 'react';

import { Settings } from '@/lib/settings';

/**
 * Settings → Privacy & data → Crash reports: whether the app sends crash and error reports to
 * Sentry (technical details only, never messages). On by default; the user can turn it off, and it
 * takes effect at once (`src/lib/sentry.ts` drops events while it's off). Reports the user sends on
 * purpose (Report, Send feedback) always go through.
 */
const KEY = 'flittry.crashReports';

let on = Settings.get(KEY) !== 0;
const listeners = new Set<() => void>();

export const crashReportsOn = () => on;

export function setCrashReports(value: boolean) {
  on = value;
  Settings.set({ [KEY]: value ? 1 : 0 });
  listeners.forEach((l) => l());
}

/** Called on each change (the keyboard's copy of the settings follows it). */
export function subscribeCrashReports(listener: () => void) {
  return subscribe(listener);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useCrashReports(): boolean {
  return useSyncExternalStore(subscribe, () => on);
}
