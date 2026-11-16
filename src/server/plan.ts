import { and, eq } from 'drizzle-orm';

import { FREE_REPLIES_PER_DAY, PLUS_DAILY_CAP } from '../lib/plans';

import { attestRequired, isAttested } from './appAttest';
import { hashToken } from './auth';
import { getDb } from './db';
import { ApiError } from './http';
import { subscriptionChanged } from './inngest/events';
import { inngest } from './inngest/client';
import { fetchPlus, revenueCatReady, type PlusState } from './revenuecat';
import { dailyUsage, deviceUsage, subscriptions } from './schema';
import { Sentry } from './sentry';

/** The user's calendar day (`YYYY-MM-DD`) in their time zone, else UTC: the free quota resets at their midnight. */
export function localDay(timeZone: string | null | undefined, now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timeZone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/** Plus as saved in `subscriptions` (the webhook and the app's refresh keep it up to date). */
export async function savedPlus(userId: string) {
  const [row] = await getDb().select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1);
  return !!row && row.status !== 'none' && row.status !== 'expired' && (!row.expiresAt || row.expiresAt.getTime() > Date.now());
}

export async function usedToday(userId: string, day: string) {
  const [row] = await getDb()
    .select({ count: dailyUsage.count })
    .from(dailyUsage)
    .where(and(eq(dailyUsage.userId, userId), eq(dailyUsage.day, day)))
    .limit(1);
  return row?.count ?? 0;
}

/**
 * The iPhone's key (`X-Flittry-Device`: a random id the app keeps in the Keychain, shared with the
 * keyboard; deleting one's data or reinstalling keeps it), hashed. Null when the request has none.
 */
export function deviceOf(request: Request): string | null {
  const key = request.headers.get('x-flittry-device');
  return key && /^[A-Za-z0-9-]{16,128}$/.test(key) ? hashToken(key) : null;
}

export async function deviceUsedToday(deviceHash: string | null, day: string) {
  if (!deviceHash) return 0;
  const [row] = await getDb()
    .select({ count: deviceUsage.count })
    .from(deviceUsage)
    .where(and(eq(deviceUsage.deviceHash, deviceHash), eq(deviceUsage.day, day)))
    .limit(1);
  return row?.count ?? 0;
}

/**
 * Free uses today: the user's or the iPhone's, whichever is higher. So a new guest on the same
 * iPhone (after "Delete my data", a reinstall or a sign-out) doesn't start again at 3.
 */
async function freeUsedToday(userId: string, deviceHash: string | null, day: string) {
  const [mine, device] = await Promise.all([usedToday(userId, day), deviceUsedToday(deviceHash, day)]);
  return Math.max(mine, device);
}

/** RevenueCat's answers, kept a minute per user so a burst of requests asks once. */
const asked = new Map<string, { at: number; plus: PlusState }>();

/**
 * Asks RevenueCat directly (a purchase the webhook hasn't brought yet, or no webhook in local
 * development). When it says Plus, the `sync-subscription` run saves it. Null when it can't answer.
 */
export async function askRevenueCat(userId: string, fresh = false): Promise<PlusState | null> {
  if (!revenueCatReady()) return null;
  const cached = asked.get(userId);
  if (!fresh && cached && Date.now() - cached.at < 60_000) return cached.plus;
  try {
    const plus = await fetchPlus(userId);
    if (asked.size > 5000) asked.clear();
    asked.set(userId, { at: Date.now(), plus });
    return plus;
  } catch (error) {
    Sentry.captureException(error);
    return null;
  }
}

/** Hands a check of the user's subscription to Inngest (it saves what RevenueCat says). Never throws. */
export function syncSubscriptionSoon(userId: string) {
  return inngest.send(subscriptionChanged.create({ userId, at: Date.now(), source: 'app' })).catch((error) => Sentry.captureException(error));
}

/** The user's plan today: Plus or not, and how many uses are left (on this iPhone, for the free plan). */
export async function planFor(user: { id: string; timeZone: string | null }, refresh = false, deviceHash: string | null = null) {
  const day = localDay(user.timeZone);
  let plus = await savedPlus(user.id);
  if (refresh) {
    const answer = await askRevenueCat(user.id, true);
    if (answer && answer.active !== plus) {
      plus = answer.active;
      await syncSubscriptionSoon(user.id);
    }
  }
  const used = plus ? await usedToday(user.id, day) : await freeUsedToday(user.id, deviceHash, day);
  const limit = plus ? PLUS_DAILY_CAP : FREE_REPLIES_PER_DAY;
  return { day, plus, used, limit, left: Math.max(0, limit - used) };
}

/** Plus, from the database, else from RevenueCat (a purchase not saved yet: the run then saves it). */
async function hasPlus(userId: string) {
  if (await savedPlus(userId)) return true;
  const answer = await askRevenueCat(userId);
  if (answer?.active) await syncSubscriptionSoon(userId);
  return !!answer?.active;
}

/** For Plus features that aren't an AI generation (creating or editing a custom mood). 402 `plus_required`. */
export async function requirePlus(userId: string) {
  if (!(await hasPlus(userId))) throw new ApiError(402, 'plus_required', 'This is part of Flittry Plus.');
}

/**
 * Before an AI generation: what the user's plan allows. `reply` is open to everyone (3 a day on the
 * free plan); `plus` (Translate, Rewrite, Shorten, Expand, custom moods) needs Flittry Plus. Plus
 * has a fair-use cap of 50 a day. Before refusing a free user, RevenueCat is asked once (they may
 * have just bought Plus). The free count is per user and per iPhone (`deviceHash`), whichever is
 * higher, so deleting one's data doesn't reset it. Returns the user's day, for counting the use
 * when it succeeds.
 *
 * 402 `plus_required`, 402 `quota_reached` (free, 3 used today), 429 `fair_use_reached` (Plus, 50).
 */
export async function requirePlan(user: { id: string; timeZone: string | null }, kind: 'reply' | 'plus', deviceHash: string | null = null) {
  const day = localDay(user.timeZone);
  // One round of queries (in parallel): Plus as saved, the user's count and the iPhone's.
  const [saved, mine, device] = await Promise.all([savedPlus(user.id), usedToday(user.id, day), deviceUsedToday(deviceHash, day)]);
  let plus = saved;
  // Free uses: the user's or the iPhone's, whichever is higher (see `freeUsedToday`).
  let used = Math.max(mine, device);
  if (!plus && (kind === 'plus' || used >= FREE_REPLIES_PER_DAY)) plus = await hasPlus(user.id);
  if (!plus && kind === 'plus') throw new ApiError(402, 'plus_required', 'This is part of Flittry Plus.');
  // Free replies only for an iPhone Apple vouched for (App Attest), once required: a script can't
  // invent device keys. The app attests at launch; the keyboard sends the key the app proved.
  if (!plus && attestRequired() && !(await isAttested(deviceHash))) throw new ApiError(403, 'device_not_verified', 'Open Flittry once so it can verify this iPhone.');
  if (!plus && used >= FREE_REPLIES_PER_DAY) throw new ApiError(402, 'quota_reached', 'You used your free replies for today.');
  // Plus's fair use is per account (a purchase follows the account, not the iPhone).
  if (plus) used = mine;
  if (plus && used >= PLUS_DAILY_CAP) throw new ApiError(429, 'fair_use_reached', "You've reached today's limit. It resets at midnight.");
  // Free replies left after this one (shown in the keyboard and the app); none to show for Plus.
  return { day, plus, freeLeft: plus ? null : Math.max(0, FREE_REPLIES_PER_DAY - used - 1) };
}
