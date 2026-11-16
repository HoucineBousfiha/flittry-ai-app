import Constants from 'expo-constants';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { env } from '@/lib/env';

/**
 * The server's two switches over this build (`src/server/appGate.ts`, 2026-11-16): too old to keep
 * working (`MIN_APP_VERSION`: the app shows "Please update Flittry" over everything), and the AI
 * paused (`AI_PAUSED`: the AI tools say "back soon"). Read from `GET /api/config` at launch and each
 * time the app comes back; a 426 from any request flips the first one too.
 */

/** This build's version (app.json → version), sent with every request as `X-Flittry-Version`. */
export const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0';

type Gate = { updateRequired: boolean; aiPaused: boolean };
let state: Gate = { updateRequired: false, aiPaused: false };
const listeners = new Set<() => void>();

function set(next: Partial<Gate>) {
  const merged = { ...state, ...next };
  if (merged.updateRequired === state.updateRequired && merged.aiPaused === state.aiPaused) return;
  state = merged;
  listeners.forEach((listener) => listener());
}

/** A request answered 426 `update_required`. */
export function markUpdateRequired() {
  set({ updateRequired: true });
}

/** Same rule as the server's `isOlder`. */
function isOlder(version: string, min: string) {
  const a = version.split('.').map((p) => Number.parseInt(p, 10));
  const b = min.split('.').map((p) => Number.parseInt(p, 10));
  if ([...a, ...b].some((n) => Number.isNaN(n))) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0);
  }
  return false;
}

/** Asks the server for the switches (no sign-in). Offline: nothing changes. */
export async function checkAppConfig() {
  if (!env.apiUrl) return;
  try {
    const response = await fetch(`${env.apiUrl}/api/config`, { cache: 'no-store' });
    if (!response.ok) return;
    const config = (await response.json()) as { minVersion: string | null; aiPaused: boolean };
    set({ updateRequired: !!config.minVersion && isOlder(APP_VERSION, config.minVersion), aiPaused: !!config.aiPaused });
  } catch {
    // Offline or the server is down: keep what we had.
  }
}

/** Checks at launch and each time the app comes back to the foreground. Returns the cleanup. */
export function startAppGate() {
  checkAppConfig();
  const subscription = AppState.addEventListener('change', (status) => {
    if (status === 'active') checkAppConfig();
  });
  return () => subscription.remove();
}

export function useAppGate(): Gate {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}
