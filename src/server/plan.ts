import { and, eq, sql } from 'drizzle-orm';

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
export async function hasPlus(userId: string) {
  if (await savedPlus(userId)) return true;
  const answer = await askRevenueCat(userId);
  if (answer?.active) await syncSubscriptionSoon(userId);
  return !!answer?.active;
}

/** For Plus features that aren't an AI generation (creating or editing a custom mood). 402 `plus_required`. */
export async function requirePlus(userId: string) {
  if (!(await hasPlus(userId))) throw new ApiError(402, 'plus_required', 'This is part of Flittry Plus.');
}

/** Adds one use to the user's day and returns the new count (one atomic step). */
async function addUserUse(userId: string, day: string) {
  const [row] = await getDb()
    .insert(dailyUsage)
    .values({ userId, day, count: 1 })
    .onConflictDoUpdate({ target: [dailyUsage.userId, dailyUsage.day], set: { count: sql`${dailyUsage.count} + 1` } })
    .returning({ count: dailyUsage.count });
  return row.count;
}

/** Adds one use to the iPhone's day and returns the new count; old days are cleared on its first use. */
async function addDeviceUse(deviceHash: string, day: string) {
  const db = getDb();
  const [row] = await db
    .insert(deviceUsage)
    .values({ deviceHash, day, count: 1 })
    .onConflictDoUpdate({ target: [deviceUsage.deviceHash, deviceUsage.day], set: { count: sql`${deviceUsage.count} + 1` } })
    .returning({ count: deviceUsage.count });
  if (row.count === 1) await db.delete(deviceUsage).where(and(eq(deviceUsage.deviceHash, deviceHash), sql`${deviceUsage.day} < ${day}::date - 2`));
  return row.count;
}

/** Gives a reserved use back (the AI failed, moderation stopped it, or the limit was passed). */
export async function releaseUse(userId: string, day: string, deviceHash: string | null) {
  const db = getDb();
  await Promise.all([
    db.update(dailyUsage).set({ count: sql`greatest(${dailyUsage.count} - 1, 0)` }).where(and(eq(dailyUsage.userId, userId), eq(dailyUsage.day, day))),
    deviceHash
      ? db.update(deviceUsage).set({ count: sql`greatest(${deviceUsage.count} - 1, 0)` }).where(and(eq(deviceUsage.deviceHash, deviceHash), eq(deviceUsage.day, day)))
      : Promise.resolve(),
  ]);
}

/**
 * Before an AI generation: reserves one use of the user's plan, or refuses. `reply` is open to
 * everyone (3 a day on the free plan); `plus` (Translate, Rewrite, Shorten, Expand, custom moods)
 * needs Flittry Plus, which has a fair-use cap of 50 a day.
 *
 * The use is **counted first**, in one atomic step, and then checked (Houcine, 2026-11-16, fifth
 * exception to "every write through Inngest", see AGENTS.md): counting after the AI answered let a
 * script send many requests at once that all saw "0 used" and all got through. Over the limit, the
 * use is given back and the request refused; when the AI then fails, the route gives it back too
 * (`release`). The free count is per user and per iPhone (`deviceHash`), whichever is higher, so
 * deleting one's data doesn't reset it. Before refusing a free user, RevenueCat is asked once (they
 * may have just bought Plus).
 *
 * 402 `plus_required`, 402 `quota_reached` (free, 3 used today), 429 `fair_use_reached` (Plus, 50),
 * 403 `device_not_verified` (App Attest required).
 */
export async function reserveUse(user: { id: string; timeZone: string | null }, kind: 'reply' | 'plus', deviceHash: string | null = null) {
  const day = localDay(user.timeZone);
  // One round trip: Plus as saved and the use counted, at the same time (the user is waiting).
  const [saved, mine, device] = await Promise.all([savedPlus(user.id), addUserUse(user.id, day), deviceHash ? addDeviceUse(deviceHash, day) : Promise.resolve(0)]);
  const release = () => releaseUse(user.id, day, deviceHash);
  let plus = saved;
  if (!plus && kind === 'plus') plus = await hasPlus(user.id);
  if (!plus && kind === 'plus') {
    await release();
    throw new ApiError(402, 'plus_required', 'This is part of Flittry Plus.');
  }
  // Free replies only for an iPhone Apple vouched for (App Attest), once required: a script can't
  // invent device keys. The app attests at launch; the keyboard sends the key the app proved.
  if (!plus && attestRequired() && !(await isAttested(deviceHash))) {
    await release();
    throw new ApiError(403, 'device_not_verified', 'Open Flittry once so it can verify this iPhone.');
  }
  // Free uses: the user's or the iPhone's, whichever is higher (this one included).
  const freeUsed = Math.max(mine, device);
  if (!plus && freeUsed > FREE_REPLIES_PER_DAY) plus = await hasPlus(user.id);
  if (!plus && freeUsed > FREE_REPLIES_PER_DAY) {
    await release();
    throw new ApiError(402, 'quota_reached', 'You used your free replies for today.');
  }
  // Plus's fair use is per account (a purchase follows the account, not the iPhone).
  if (plus && mine > PLUS_DAILY_CAP) {
    await release();
    throw new ApiError(429, 'fair_use_reached', "You've reached today's limit. It resets at midnight.");
  }
  // Free replies left after this one (shown in the keyboard and the app); none to show for Plus.
  return { day, plus, freeLeft: plus ? null : Math.max(0, FREE_REPLIES_PER_DAY - freeUsed), release };
}
