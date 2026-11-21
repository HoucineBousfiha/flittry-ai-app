import { eventType } from 'inngest';
import { z } from 'zod';

import { MOODS } from '../../lib/answerOptions';
import { customMoodBody } from '../moods';
import { onboardingBody, profilePatch } from '../profile';

/**
 * Every event the backend sends. Names: `flittry/<thing>.<past-tense verb>`.
 * `at` is when the user made the change (ms): a run only applies its change if nothing newer is
 * already saved, so runs that arrive out of order or are retried never undo a later change.
 */
const userId = z.uuid();
const at = z.number().int().positive();
const pushToken = z.string().min(1);
/** The user's local day (`YYYY-MM-DD`): a successful AI use counts on it (the daily quota). */
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional();
/** The iPhone's key, hashed (`deviceOf`): the free quota counts per iPhone too. */
const device = z.string().length(64).optional();
const content = z.record(z.string(), z.object({ title: z.string(), body: z.string() }));

export const guestCreated = eventType('flittry/guest.created', { schema: z.object({ userId }) });

export const onboardingSaved = eventType('flittry/onboarding.saved', {
  schema: z.object({ userId, at, profile: onboardingBody.shape.profile, answers: onboardingBody.shape.answers }),
});

export const profileUpdated = eventType('flittry/profile.updated', {
  schema: z.object({ userId, at, patch: profilePatch }),
});

export const pushTokenRegistered = eventType('flittry/push-token.registered', { schema: z.object({ userId, at, token: pushToken }) });

export const pushTokenRemoved = eventType('flittry/push-token.removed', { schema: z.object({ userId, at, token: pushToken }) });

export const notificationRequested = eventType('flittry/notification.requested', {
  schema: z.object({ userId, content, url: z.string().startsWith('/').optional() }),
});

/** `id`: one notification; without it, every notification sent up to `at`. */
const notificationId = z.uuid().optional();

export const notificationsRead = eventType('flittry/notifications.read', { schema: z.object({ userId, at, id: notificationId }) });

export const notificationsDeleted = eventType('flittry/notifications.deleted', { schema: z.object({ userId, at, id: notificationId }) });

/** What Clerk knows about a user (email, name, photo), as its webhook or API sends it. */
const clerkProfile = z.object({
  email: z.string().nullable(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  imageUrl: z.string().nullable(),
});
const clerkUserId = z.string().min(1);

/** Clerk's `user.created` or `user.updated` (its webhook). `at`: Clerk's `updated_at`. */
export const clerkUserSynced = eventType('flittry/clerk-user.synced', { schema: z.object({ clerkUserId, at, profile: clerkProfile }) });

/** Clerk's `user.deleted`. */
export const clerkUserDeleted = eventType('flittry/clerk-user.deleted', { schema: z.object({ clerkUserId, at }) });

/** A device signed in with Clerk (Apple, Google or email). `tokenHash`: the device's guest token, hashed. */
export const accountLinked = eventType('flittry/account.linked', { schema: z.object({ tokenHash: z.string().length(64), clerkUserId, at }) });

/** A device signed out. */
export const accountUnlinked = eventType('flittry/account.unlinked', { schema: z.object({ tokenHash: z.string().length(64), at }) });

/**
 * The user set a new password (Profile → Change password). Set by the route itself (Clerk answers
 * at once whether it accepts it); this run signs out the account's other sessions. Never the password.
 */
export const passwordChanged = eventType('flittry/password.changed', {
  schema: z.object({ clerkUserId: z.string().min(1), keepSessionId: z.string().nullable(), at }),
});

/**
 * A custom mood created or edited (the creator). `clerkUserId`: the account it belongs to (custom
 * moods need an account). The mood's id comes from the app, so a repeat is harmless.
 */
export const customMoodSaved = eventType('flittry/custom-mood.saved', {
  schema: z.object({ clerkUserId: z.string().min(1), mood: customMoodBody, at }),
});

/** A custom mood deleted (Your moods → Delete). */
export const customMoodDeleted = eventType('flittry/custom-mood.deleted', {
  schema: z.object({ clerkUserId: z.string().min(1), id: z.uuid(), at }),
});

/**
 * The user deleted their account (or, for a guest, their data) from the Profile screen. `clerkUserId`:
 * the Clerk account to delete too, null for a guest.
 */
export const accountDeletionRequested = eventType('flittry/account.deletion-requested', {
  schema: z.object({ userId, clerkUserId: z.string().min(1).nullable(), lock: z.string().min(1), at }),
});

/**
 * One queue per account, shared by `link-account` and `delete-account` (Inngest concurrency with
 * scope "env"), so a sign-in that's still being joined and a deletion never run at the same time.
 */
export const accountLock = (clerkUserId: string) => `account-${clerkUserId}`;

/**
 * Flittry wrote (or failed to write) onboarding text with AI: the recap and persona taglines, or the
 * glow-up rewrites. Written by the route itself, since the user is watching the screen (exception
 * agreed with Houcine, 2026-11-15); this run records it. Never the text or the answers.
 * `outcome`: `written`, or the error code the app got (it then showed its own text).
 */
export const onboardingAiWritten = eventType('flittry/onboarding-ai.written', {
  schema: z.object({ userId, kind: z.enum(['recap', 'glow-up']), outcome: z.string().min(1), ms: z.number().int().nonnegative(), day, device }),
});

/**
 * Flittry wrote (or failed to write) the keyboard's three replies to a pasted message. Written by
 * the route itself, since the user is watching the keyboard (same reason as the onboarding AI);
 * this run records it. Never the message or the replies. `outcome`: `written`, or the error code
 * the keyboard got. `again`: "Write new replies".
 */
export const repliesWritten = eventType('flittry/replies.written', {
  schema: z.object({
    userId,
    mood: z.enum(MOODS),
    /** Written in one of the user's own moods (`mood`: the one it's built on). */
    custom: z.boolean().optional(),
    again: z.boolean(),
    outcome: z.string().min(1),
    ms: z.number().int().nonnegative(),
    day,
    device,
    /** Chat Memory (Plus): the message continued a saved conversation or started one. Never the text. */
    memory: z.enum(['continued', 'new']).optional(),
  }),
});

/**
 * Flittry translated (or failed to translate) a pasted message in the keyboard. Done by the route
 * itself, since the user is watching (same reason as the replies); this run records it. Never the
 * text. `outcome`: `written`, or the error code the keyboard got.
 */
export const translationWritten = eventType('flittry/translation.written', {
  schema: z.object({
    userId,
    from: z.string().min(1),
    to: z.string().min(2),
    outcome: z.string().min(1),
    ms: z.number().int().nonnegative(),
    day,
    device,
  }),
});

/**
 * The keyboard's Shorten, Expand or Rewrite ran (or failed). Done by the route itself, since the user is
 * watching (same reason as the replies); this run records it. Never the text.
 */
export const textToolUsed = eventType('flittry/text-tool.used', {
  schema: z.object({
    userId,
    action: z.enum(['shorten', 'expand', 'rewrite']),
    /** Rewrite's mood. */
    mood: z.enum(MOODS).optional(),
    outcome: z.string().min(1),
    ms: z.number().int().nonnegative(),
    day,
    device,
  }),
});

/**
 * Something may have changed in the user's Flittry Plus: RevenueCat's webhook (a purchase, renewal,
 * cancellation, expiry, transfer), or the app after a purchase or restore. The `sync-subscription`
 * run asks RevenueCat for the current state and saves it, so runs that repeat or arrive late are
 * harmless (each saves what RevenueCat says at that moment).
 */
export const subscriptionChanged = eventType('flittry/subscription.changed', {
  schema: z.object({ userId, at, source: z.enum(['webhook', 'app']) }),
});

/**
 * Apple vouched for an iPhone (App Attest): the real Flittry app on a real device. Checked by the
 * route (`POST /api/attest`); this run saves it. `deviceHash`: the device key's hash, no user.
 */
export const deviceAttested = eventType('flittry/device.attested', {
  schema: z.object({ deviceHash: z.string().length(64), keyId: z.string().min(1), publicKey: z.string().min(1), at }),
});

/**
 * The user turned off Plus's renewal (RevenueCat's CANCELLATION). The `plus-ending-reminder` run
 * waits until 2 days before `endsAt`, checks Plus is still set to end, and sends the reminder.
 */
export const plusCancelled = eventType('flittry/plus.cancelled', { schema: z.object({ userId, endsAt: z.number().int().positive() }) });

/**
 * A subscription moment to email the user about (RevenueCat's webhook): started, renewed,
 * cancelled, ended, resumed, restored, changed, payment failed, with the receipt details. The
 * `send-subscription-email` run sends it (signed-in users only), once per RevenueCat event.
 */
export const subscriptionEmailRequested = eventType('flittry/subscription.email-requested', {
  schema: z.object({
    userId,
    kind: z.enum(['started', 'renewed', 'cancelled', 'ended', 'resumed', 'restored', 'changed', 'payment_failed', 'linked']),
    eventId: z.string().min(1),
    details: z.object({
      productId: z.string().nullable(),
      price: z.number().nullable(),
      currency: z.string().nullable(),
      trial: z.boolean(),
      purchasedAt: z.number().nullable(),
      expiresAt: z.number().nullable(),
      transactionId: z.string().nullable(),
      sandbox: z.boolean(),
    }),
  }),
});
