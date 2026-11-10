import { eventType } from 'inngest';
import { z } from 'zod';

import { onboardingBody, profilePatch } from '../profile';

/**
 * Every event the backend sends. Names: `flittry/<thing>.<past-tense verb>`.
 * `at` is when the user made the change (ms): a run only applies its change if nothing newer is
 * already saved, so runs that arrive out of order or are retried never undo a later change.
 */
const userId = z.uuid();
const at = z.number().int().positive();
const pushToken = z.string().min(1);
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
