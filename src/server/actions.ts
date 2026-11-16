import { and, desc, eq, sql, isNotNull, isNull, lte, ne, or } from 'drizzle-orm';
import type { z } from 'zod';

import { accountForClerkUser, userForTokenHash } from './auth';
import { getDb } from './db';
import type { CustomMoodInput } from './moods';
import { assertAdultRules, newerAiConsent, type onboardingBody, type profilePatch } from './profile';
import { renderSubscriptionEmail, type SubscriptionDetails, type SubscriptionEmailKind } from './emails/subscription';
import { serverEnv } from './env';
import { fetchPlus } from './revenuecat';
import { attestedDevices, customMoods, onboardingAiCalls, dailyUsage, deviceTokens, deviceUsage, notifications, onboardingAnswers, pushTokens, subscriptions, users } from './schema';

/**
 * The work behind each action, run inside Inngest functions (`inngest/functions.ts`).
 * Each one is safe to run twice and ignores a change older than what's saved (`at`).
 * Every time is from the API server's clock (never the database's), so they compare fairly.
 */

type Onboarding = z.output<typeof onboardingBody>;

async function currentUser(userId: string) {
  const [user] = await getDb().select().from(users).where(eq(users.id, userId)).limit(1);
  return user;
}

export async function saveOnboarding(userId: string, at: number, { profile, answers }: Onboarding) {
  const user = await currentUser(userId);
  if (!user) return { applied: false, reason: 'no_user' };
  assertAdultRules({ ...user, ...profile });
  const when = new Date(at);
  const db = getDb();
  const updated = await db
    .update(users)
    .set({ ...profile, aiConsent: newerAiConsent(user.aiConsent, profile.aiConsent), updatedAt: when })
    .where(and(eq(users.id, userId), lte(users.updatedAt, when)))
    .returning({ id: users.id });
  await db
    .insert(onboardingAnswers)
    .values({ userId, ...answers, updatedAt: when })
    .onConflictDoUpdate({ target: onboardingAnswers.userId, set: { ...answers, updatedAt: when }, setWhere: lte(onboardingAnswers.updatedAt, when) });
  return { applied: updated.length > 0 };
}

export async function updateProfile(userId: string, at: number, patch: z.output<typeof profilePatch>) {
  const user = await currentUser(userId);
  if (!user) return { applied: false, reason: 'no_user' };
  assertAdultRules({ ...user, ...patch });
  const when = new Date(at);
  const updated = await getDb()
    .update(users)
    .set({ ...patch, aiConsent: newerAiConsent(user.aiConsent, patch.aiConsent), updatedAt: when })
    .where(and(eq(users.id, userId), lte(users.updatedAt, when)))
    .returning({ id: users.id });
  return { applied: updated.length > 0 };
}

/** A token moves to whoever registers it last (same phone, new guest). */
export async function registerPushToken(userId: string, at: number, token: string) {
  const when = new Date(at);
  await getDb()
    .insert(pushTokens)
    .values({ userId, token, updatedAt: when })
    .onConflictDoUpdate({ target: pushTokens.token, set: { userId, updatedAt: when }, setWhere: lte(pushTokens.updatedAt, when) });
  return { applied: true };
}

/** Only the owner's token, and not if it was registered again after this removal. */
export async function removePushToken(userId: string, at: number, token: string) {
  const removed = await getDb()
    .delete(pushTokens)
    .where(and(eq(pushTokens.token, token), eq(pushTokens.userId, userId), lte(pushTokens.updatedAt, new Date(at))))
    .returning({ id: pushTokens.id });
  return { applied: removed.length > 0 };
}

// MARK: Notifications inbox

export type NotificationContent = Record<string, { title: string; body: string }>;

/**
 * Keeps a sent notification in the user's inbox. `id` comes from the Inngest event, so a retried
 * run saves it once.
 */
export async function saveNotification(userId: string, id: string, at: number, content: NotificationContent, url?: string) {
  const saved = await getDb()
    .insert(notifications)
    .values({ id, userId, content, url: url ?? null, createdAt: new Date(at) })
    .onConflictDoNothing({ target: notifications.id })
    .returning({ id: notifications.id });
  return { applied: saved.length > 0 };
}

/** The newest notifications first. A read: changes nothing, so it runs in the route. */
export async function listNotifications(userId: string, limit = 100) {
  return getDb()
    .select({ id: notifications.id, content: notifications.content, url: notifications.url, readAt: notifications.readAt, createdAt: notifications.createdAt })
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
}

/**
 * Marks one notification read (`id`), or all of them. "All" only covers notifications that
 * existed when the user tapped (`at`), so one arriving meanwhile stays unread.
 */
export async function markNotificationsRead(userId: string, at: number, id?: string) {
  const when = new Date(at);
  const updated = await getDb()
    .update(notifications)
    .set({ readAt: when })
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt), id ? eq(notifications.id, id) : lte(notifications.createdAt, when)))
    .returning({ id: notifications.id });
  return { applied: updated.length };
}

/** Deletes one notification (`id`), or all that existed when the user tapped (`at`). */
export async function deleteNotifications(userId: string, at: number, id?: string) {
  const removed = await getDb()
    .delete(notifications)
    .where(and(eq(notifications.userId, userId), id ? eq(notifications.id, id) : lte(notifications.createdAt, new Date(at))))
    .returning({ id: notifications.id });
  return { applied: removed.length };
}

// ── Accounts (Clerk) ────────────────────────────────────────────────────────────────────────────

/** What Clerk knows about a user: kept on the user's row, refreshed by Clerk's webhook. */
export type ClerkProfile = { email: string | null; firstName: string | null; lastName: string | null; imageUrl: string | null };

/**
 * Clerk's `user.created` / `user.updated`: saves the fields on the account's row, creating a
 * device-less row if no device has linked to it yet. Ignores an event older than what's saved.
 */
export async function syncClerkUser(clerkUserId: string, at: number, profile: ClerkProfile) {
  const db = getDb();
  const when = new Date(at);
  const fresh = or(isNull(users.clerkSyncedAt), lte(users.clerkSyncedAt, when));
  const updated = await db
    .update(users)
    .set({ ...profile, clerkSyncedAt: when })
    .where(and(eq(users.clerkUserId, clerkUserId), fresh))
    .returning({ id: users.id });
  if (updated.length) return { applied: true, created: false };
  const inserted = await db
    .insert(users)
    .values({ clerkUserId, ...profile, clerkSyncedAt: when })
    .onConflictDoNothing({ target: users.clerkUserId })
    .returning({ id: users.id });
  // Not inserted: the row exists and already holds a newer version.
  return { applied: inserted.length > 0, created: inserted.length > 0 };
}

/** Clerk's `user.deleted`: the account and everything on it goes (devices get a new guest). */
export async function deleteClerkUser(clerkUserId: string) {
  const removed = await getDb().delete(users).where(eq(users.clerkUserId, clerkUserId)).returning({ id: users.id });
  return { applied: removed.length > 0 };
}

/**
 * Deletes everything Flittry keeps about a user: their row (answers, moods, usage, push tokens,
 * notifications and other devices go with it), and any row of the same Clerk account. Safe to repeat.
 */
export async function deleteAccount(userId: string, clerkUserId: string | null) {
  const removed = await getDb()
    .delete(users)
    .where(clerkUserId ? or(eq(users.id, userId), eq(users.clerkUserId, clerkUserId)) : eq(users.id, userId))
    .returning({ id: users.id });
  return { applied: removed.length > 0 };
}

/** Points a device token at `userId`, taking it away from whichever row held it. */
async function moveDeviceToken(tokenHash: string, userId: string) {
  const db = getDb();
  await db.update(users).set({ tokenHash: null }).where(and(eq(users.tokenHash, tokenHash), ne(users.id, userId)));
  const [owner] = await db.select({ id: users.id }).from(users).where(eq(users.tokenHash, tokenHash)).limit(1);
  if (owner?.id === userId) {
    await db.delete(deviceTokens).where(eq(deviceTokens.tokenHash, tokenHash));
    return;
  }
  await db.insert(deviceTokens).values({ tokenHash, userId }).onConflictDoUpdate({ target: deviceTokens.tokenHash, set: { userId } });
}

/** True if the row still has no device: only Clerk's webhook created it. */
async function isDeviceless(userId: string, tokenHash: string | null) {
  if (tokenHash) return false;
  const [device] = await getDb().select({ t: deviceTokens.tokenHash }).from(deviceTokens).where(eq(deviceTokens.userId, userId)).limit(1);
  return !device;
}

/**
 * A device signed in with Clerk. Runs again safely: every branch ends with the device's token
 * opening the account.
 *  - New account, device is a guest: the guest becomes the account and keeps its answers.
 *  - Account only known from the webhook: same, then that empty row is removed.
 *  - Account already used on another device: the account wins; this device's token now opens it
 *    and its guest row (its answers) is dropped.
 *  - Device was signed in to another account: a new row is made for this account (no answers yet).
 */
export async function linkDevice(tokenHash: string, clerkUserId: string, at: number, profile: ClerkProfile) {
  const db = getDb();
  const when = new Date(at);
  const device = await userForTokenHash(tokenHash);
  if (!device) return { applied: false, reason: 'no_device' };
  if (device.clerkUserId === clerkUserId) return { applied: false, reason: 'already_linked' };
  const [account] = await db.select().from(users).where(eq(users.clerkUserId, clerkUserId)).limit(1);

  if (!device.clerkUserId && (!account || (await isDeviceless(account.id, account.tokenHash)))) {
    if (account) await db.delete(users).where(eq(users.id, account.id));
    await db
      .update(users)
      .set({ clerkUserId, ...profile, clerkSyncedAt: account?.clerkSyncedAt ?? when })
      .where(eq(users.id, device.id));
    return { applied: true, result: 'guest_became_account' };
  }

  const target =
    account ??
    (await db.insert(users).values({ clerkUserId, ...profile, clerkSyncedAt: when }).returning())[0];
  await moveDeviceToken(tokenHash, target.id);
  // A plain guest that just handed its device to an existing account has nothing left on it.
  if (!device.clerkUserId) await db.delete(users).where(and(eq(users.id, device.id), isNull(users.clerkUserId)));
  return { applied: true, result: account ? 'joined_existing_account' : 'new_account' };
}

/**
 * Sign out on a device: its token stops opening the account. The app then starts a new guest.
 * The account keeps its data for the next sign-in.
 */
export async function unlinkDevice(tokenHash: string) {
  const db = getDb();
  const linked = await db.delete(deviceTokens).where(eq(deviceTokens.tokenHash, tokenHash)).returning({ t: deviceTokens.tokenHash });
  const freed = await db
    .update(users)
    .set({ tokenHash: null })
    .where(and(eq(users.tokenHash, tokenHash), isNotNull(users.clerkUserId)))
    .returning({ id: users.id });
  return { applied: linked.length + freed.length > 0 };
}

/**
 * Creates or edits a custom mood (the `save-custom-mood` function). Safe to repeat and to run out of
 * order: a mood deleted meanwhile stays deleted, and an older edit never replaces a newer one.
 * Throws (so Inngest retries) while the account's row doesn't exist yet, right after a first sign-in.
 */
export async function saveCustomMood(clerkUserId: string, mood: CustomMoodInput, at: number) {
  const db = getDb();
  const account = await accountForClerkUser(clerkUserId);
  if (!account) throw new Error('The account has no row yet (sign-in still being set up).');
  const when = new Date(at);
  const values = {
    name: mood.name,
    mascot: mood.mascot,
    face: mood.face,
    traits: mood.traits,
    length: mood.length,
    emojiUse: mood.emojiUse,
    formality: mood.formality,
    instructions: mood.instructions || null,
    updatedAt: when,
  };
  const [existing] = await db.select().from(customMoods).where(eq(customMoods.id, mood.id)).limit(1);
  if (!existing) {
    await db.insert(customMoods).values({ id: mood.id, userId: account.id, ...values, createdAt: when }).onConflictDoNothing();
    return { applied: true, created: true };
  }
  if (existing.userId !== account.id) return { applied: false, reason: 'not_owner' as const };
  if (existing.deletedAt) return { applied: false, reason: 'deleted' as const };
  const updated = await db
    .update(customMoods)
    .set(values)
    .where(and(eq(customMoods.id, mood.id), isNull(customMoods.deletedAt), lte(customMoods.updatedAt, when)))
    .returning({ id: customMoods.id });
  return updated.length ? { applied: true, created: false } : { applied: false, reason: 'stale' as const };
}

/**
 * Deletes a custom mood (the `delete-custom-mood` function). The row stays as a marker
 * (`deletedAt`), so a late save of the same mood can't bring it back; a delete that arrives before
 * its mood was saved leaves the marker alone.
 */
export async function deleteCustomMood(clerkUserId: string, id: string, at: number) {
  const db = getDb();
  const account = await accountForClerkUser(clerkUserId);
  if (!account) throw new Error('The account has no row yet (sign-in still being set up).');
  const when = new Date(at);
  const [existing] = await db.select().from(customMoods).where(eq(customMoods.id, id)).limit(1);
  if (!existing) {
    await db.insert(customMoods).values({ id, userId: account.id, name: '', mascot: 'sweet', deletedAt: when, createdAt: when, updatedAt: when }).onConflictDoNothing();
    return { applied: true, marker: true };
  }
  if (existing.userId !== account.id) return { applied: false, reason: 'not_owner' as const };
  if (existing.deletedAt) return { applied: false, reason: 'already_deleted' as const };
  await db.update(customMoods).set({ deletedAt: when, updatedAt: when }).where(eq(customMoods.id, id));
  return { applied: true, marker: false };
}

/** The account's moods, newest first, without deleted ones. */
export async function listCustomMoods(userId: string) {
  return getDb()
    .select()
    .from(customMoods)
    .where(and(eq(customMoods.userId, userId), isNull(customMoods.deletedAt)))
    .orderBy(desc(customMoods.createdAt));
}

/**
 * Counts one successful AI use on the user's day (the daily quota), and on the iPhone's (`deviceHash`:
 * so a new guest on the same phone doesn't get 3 new free replies). Run once per use (Inngest step).
 * The iPhone's count is kept even if the user is gone (it points to no one); its days older than two
 * days are removed here.
 */
export async function countUse(userId: string, day: string, deviceHash?: string | null) {
  const db = getDb();
  if (deviceHash) {
    await db
      .insert(deviceUsage)
      .values({ deviceHash, day, count: 1 })
      .onConflictDoUpdate({ target: [deviceUsage.deviceHash, deviceUsage.day], set: { count: sql`${deviceUsage.count} + 1` } });
    await db.delete(deviceUsage).where(and(eq(deviceUsage.deviceHash, deviceHash), sql`${deviceUsage.day} < ${day}::date - 2`));
  }
  if (!(await currentUser(userId))) return { applied: false, reason: 'no_user' };
  await db
    .insert(dailyUsage)
    .values({ userId, day, count: 1 })
    .onConflictDoUpdate({ target: [dailyUsage.userId, dailyUsage.day], set: { count: sql`${dailyUsage.count} + 1` } });
  return { applied: true };
}

/**
 * Saves the user's Flittry Plus as RevenueCat has it now (the `sync-subscription` function). Asking
 * RevenueCat each time makes it safe to repeat and to run late: the newest answer is always saved.
 */
export async function syncSubscription(userId: string, plus = fetchPlus) {
  if (!(await currentUser(userId))) return { applied: false, reason: 'no_user' };
  const state = await plus(userId);
  const values = {
    status: state.active ? state.status : 'expired',
    productId: state.productId,
    expiresAt: state.expiresAt ? new Date(state.expiresAt) : null,
    updatedAt: new Date(),
  };
  await getDb().insert(subscriptions).values({ userId, ...values }).onConflictDoUpdate({ target: subscriptions.userId, set: values });
  return { applied: true, active: state.active, status: values.status, productId: state.productId };
}

/**
 * Saves an iPhone Apple vouched for (the `device-attested` function). Safe to repeat and to run out
 * of order: a newer attestation of the same iPhone (a reinstall makes a new App Attest key) wins.
 */
export async function saveAttestedDevice(deviceHash: string, keyId: string, publicKey: string, at: number) {
  const when = new Date(at);
  const values = { keyId, publicKey, attestedAt: when };
  const saved = await getDb()
    .insert(attestedDevices)
    .values({ deviceHash, ...values })
    .onConflictDoUpdate({ target: attestedDevices.deviceHash, set: values, setWhere: sql`${attestedDevices.attestedAt} <= ${when}` })
    .returning({ deviceHash: attestedDevices.deviceHash });
  return { applied: saved.length > 0 };
}

/**
 * Counts one onboarding AI call (recap or glow-up) for the user and the iPhone on this day, the
 * limit's count (`ONBOARDING_AI_PER_DAY`). Days older than two are removed. Run once per call (Inngest step).
 */
export async function countOnboardingAiCall(userId: string, day: string, deviceHash?: string | null) {
  const db = getDb();
  for (const key of [`u:${userId}`, ...(deviceHash ? [`d:${deviceHash}`] : [])]) {
    await db
      .insert(onboardingAiCalls)
      .values({ key, day, count: 1 })
      .onConflictDoUpdate({ target: [onboardingAiCalls.key, onboardingAiCalls.day], set: { count: sql`${onboardingAiCalls.count} + 1` } });
    await db.delete(onboardingAiCalls).where(and(eq(onboardingAiCalls.key, key), sql`${onboardingAiCalls.day} < ${day}::date - 2`));
  }
  return { applied: true };
}

/**
 * Sends a Flittry Plus email (the `send-subscription-email` function) with Resend: the receipt for
 * one subscription moment, in the user's app language. Skipped for users without an email (guests)
 * or when Resend isn't set up. Resend's Idempotency-Key (RevenueCat's event id) makes a retried run
 * send it once. Throws when Resend fails, so Inngest retries.
 */
export async function sendSubscriptionEmail(userId: string, kind: SubscriptionEmailKind, details: SubscriptionDetails, eventId: string, send: typeof fetch = fetch) {
  const user = await currentUser(userId);
  if (!user) return { sent: false, reason: 'no_user' };
  if (!user.email) return { sent: false, reason: 'no_email' };
  const env = serverEnv();
  if (!env.RESEND_API_KEY) return { sent: false, reason: 'resend_not_configured' };
  const email = renderSubscriptionEmail(kind, details, user);
  const response = await send('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `rc-mail-${eventId}` },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [user.email],
      reply_to: env.EMAIL_REPLY_TO,
      subject: email.subject,
      html: email.html,
      text: email.text,
      tags: [{ name: 'kind', value: kind }, { name: 'lang', value: email.lang }],
    }),
  });
  if (!response.ok) throw new Error(`Resend answered ${response.status}`);
  return { sent: true, kind, lang: email.lang };
}

/**
 * After a first sign-in (the guest became the account): if Plus is active, the user gets a welcome
 * email saying their receipts will now come to this address, with their plan. Skipped when Plus
 * isn't active or there's no email. Once per account (Resend's Idempotency-Key).
 */
export async function sendLinkedPlusEmail(clerkUserId: string, send: typeof fetch = fetch) {
  const account = await accountForClerkUser(clerkUserId);
  if (!account) return { sent: false, reason: 'no_account' };
  const [row] = await getDb().select().from(subscriptions).where(eq(subscriptions.userId, account.id)).limit(1);
  const active = !!row && row.status !== 'none' && row.status !== 'expired' && (!row.expiresAt || row.expiresAt.getTime() > Date.now());
  if (!active) return { sent: false, reason: 'no_plus' };
  return sendSubscriptionEmail(
    account.id,
    'linked',
    { productId: row.productId, price: null, currency: null, trial: row.status === 'trialing', purchasedAt: null, expiresAt: row.expiresAt?.getTime() ?? null, transactionId: null, sandbox: false },
    `link-${account.id}`,
    send,
  );
}
