import Constants from 'expo-constants';
import * as StoreReview from 'expo-store-review';

import { Settings } from '@/lib/settings';

/**
 * When Flittry asks for an App Store rating on its own (App Store 5.6.3, Flittry was rejected for
 * asking during onboarding, 2026-12-02): never in onboarding, only after the user has really used
 * it. Each reply or text copied in the app's Write sheet is a "good moment"; at the 5th one, at
 * least 3 days after onboarding, Apple's prompt is requested, once per app version (iOS still
 * decides whether to show it, a few times a year at most, never in TestFlight). The Settings row
 * "Rate Flittry" stays: the user asks for that one.
 */
const MOMENTS_KEY = 'flittry.reviewMoments';
const ASKED_VERSION_KEY = 'flittry.reviewAskedVersion';
/** Set when onboarding ends (`src/lib/notifications.ts`). */
const ONBOARDING_DONE_AT_KEY = 'flittry.onboardingDoneAt';

const MOMENTS_NEEDED = 5;
const DAYS_AFTER_ONBOARDING = 3;
/** The prompt waits this long, so it never covers the "Copied" feedback. */
const DELAY_MS = 1200;

export function reviewIsDue(input: { moments: number; onboardingDoneAt: number | null; askedVersion: string | null; version: string; now: number }) {
  if (input.askedVersion === input.version || !input.onboardingDoneAt) return false;
  const days = (input.now - input.onboardingDoneAt) / 86_400_000;
  return input.moments >= MOMENTS_NEEDED && days >= DAYS_AFTER_ONBOARDING;
}

/** A good moment (a reply or text copied). Asks for the rating when it's due. */
export function noteGoodMoment() {
  const moments = (Number(Settings.get(MOMENTS_KEY)) || 0) + 1;
  Settings.set({ [MOMENTS_KEY]: moments });
  const version = Constants.expoConfig?.version ?? '0';
  const doneAt = Number(Settings.get(ONBOARDING_DONE_AT_KEY)) || null;
  const askedVersion = (Settings.get(ASKED_VERSION_KEY) as string | undefined) ?? null;
  if (!reviewIsDue({ moments, onboardingDoneAt: doneAt, askedVersion, version, now: Date.now() })) return;
  Settings.set({ [ASKED_VERSION_KEY]: version });
  setTimeout(() => {
    StoreReview.isAvailableAsync()
      .then((available) => (available ? StoreReview.requestReview() : undefined))
      .catch(() => {});
  }, DELAY_MS);
}
