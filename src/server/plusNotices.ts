import { eq } from 'drizzle-orm';

import { ar } from '../i18n/ar';
import { en } from '../i18n/en';
import { fr } from '../i18n/fr';

import { getDb } from './db';
import { fetchPlus } from './revenuecat';
import { users } from './schema';

/**
 * The two Flittry Plus notices only the server can know about (RevenueCat's webhook):
 * - "Your payment didn't go through" (BILLING_ISSUE), at once;
 * - "Your Flittry Plus ends in 2 days" (after a CANCELLATION), 2 days before it ends, only if it's
 *   still set to end then (the user may have turned renewal back on).
 * Sent through `notification.requested`, so they're in the inbox too, in the user's language.
 */
export const billingIssueContent = { en: en.push.billingIssue, fr: fr.push.billingIssue, ar: ar.push.billingIssue };
export const plusEndingContent = { en: en.push.plusEnding, fr: fr.push.plusEnding, ar: ar.push.plusEnding };

/** The hour (0–23) of `at` in a time zone (UTC when unknown). */
function hourIn(at: number, timeZone: string | null) {
  try {
    return Number(new Intl.DateTimeFormat('en-GB', { timeZone: timeZone || 'UTC', hour: '2-digit', hourCycle: 'h23' }).format(at));
  } catch {
    return new Date(at).getUTCHours();
  }
}

/**
 * When to send "ends in 2 days": 48 hours before Plus ends, moved earlier to a friendly hour in the
 * user's time zone (9:00–21:00; a night-time one goes to 19:00 the evening before).
 */
export function plusEndingReminderAt(endsAt: number, timeZone: string | null) {
  const at = endsAt - 48 * 3_600_000;
  const hour = hourIn(at, timeZone);
  if (hour < 9) return at - (hour + 5) * 3_600_000;
  if (hour >= 21) return at - (hour - 19) * 3_600_000;
  return at;
}

export async function userTimeZone(userId: string) {
  const [row] = await getDb().select({ timeZone: users.timeZone }).from(users).where(eq(users.id, userId)).limit(1);
  return row?.timeZone ?? null;
}

/** Whether "ends in 2 days" still applies: Plus is active and won't renew. */
export async function plusStillEnding(userId: string, plus = fetchPlus) {
  const state = await plus(userId);
  return state.active && state.willRenew === false;
}
