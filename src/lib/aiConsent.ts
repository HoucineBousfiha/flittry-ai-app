import { useSyncExternalStore } from 'react';

import { AI_CONSENT_VERSION, isAiConsentValid, type AiConsentRecord } from '@/lib/aiDisclosure';
import { Settings } from '@/lib/settings';

/**
 * Whether the user agreed that Flittry sends their message to OpenAI (App Store 5.1.1(i), 5.1.2(i)).
 * Nothing goes to the AI until they do: the onboarding asks once (`/onboarding/ai-consent`), every
 * AI action asks again while they haven't (`AiConsentSheet`), and Settings → Privacy & data changes it.
 *
 * Saved on the device (iOS `Settings`, read synchronously), shared with the keyboard (which can ask
 * too, and whose newer answer the app adopts: `src/lib/keyboard.ts`) and sent to the backend with
 * the profile, which refuses AI requests without it.
 */
const KEY = 'flittry.aiConsent';

function load(): AiConsentRecord | null {
  try {
    const saved: unknown = Settings.get(KEY);
    if (typeof saved !== 'string' || !saved) return null;
    const r = JSON.parse(saved) as AiConsentRecord;
    return typeof r.given === 'boolean' && typeof r.version === 'number' && typeof r.at === 'number' ? r : null;
  } catch {
    return null;
  }
}

let record = load();
const listeners = new Set<() => void>();

function save(next: AiConsentRecord | null) {
  record = next;
  Settings.set({ [KEY]: next ? JSON.stringify(next) : '' });
  listeners.forEach((l) => l());
}

/** The user's last decision, or null if never asked (or after deleting their data). */
export const getAiConsent = () => record;

/** Agreed to the current disclosure: the AI may be used. */
export const hasAiConsent = () => isAiConsentValid(record);

/** The user agreed (`true`) or declined / withdrew (`false`). */
export function setAiConsent(given: boolean) {
  save({ given, version: AI_CONSENT_VERSION, at: Date.now() });
}

/** Takes a decision made elsewhere (the keyboard, or the account on another phone) if it's newer. True if adopted. */
export function adoptAiConsentIfNewer(other: AiConsentRecord | null): boolean {
  if (!other || (record && record.at >= other.at)) return false;
  save(other);
  return true;
}

/** Forgets the decision (after the account or the data is deleted): the next AI use asks again. */
export const clearAiConsent = () => save(null);

export function subscribeAiConsent(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Re-renders when the decision changes. */
export function useAiConsent(): AiConsentRecord | null {
  return useSyncExternalStore(subscribeAiConsent, () => record);
}
