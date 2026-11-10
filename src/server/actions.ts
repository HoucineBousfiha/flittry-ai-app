import { and, desc, eq, isNull, lte } from 'drizzle-orm';
import type { z } from 'zod';

import { getDb } from './db';
import { assertAdultRules, type onboardingBody, type profilePatch } from './profile';
import { notifications, onboardingAnswers, pushTokens, users } from './schema';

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
    .set({ ...profile, updatedAt: when })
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
    .set({ ...patch, updatedAt: when })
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
