import { NonRetriableError } from 'inngest';

import { deleteNotifications, markNotificationsRead, registerPushToken, removePushToken, saveNotification, saveOnboarding, updateProfile } from '../actions';
import { ApiError } from '../http';
import { checkReceipts, notifyUser } from '../push';

import { inngest } from './client';
import { guestCreated, notificationRequested, notificationsDeleted, notificationsRead, onboardingSaved, profileUpdated, pushTokenRegistered, pushTokenRemoved } from './events';

/** One user's changes run one at a time, in the order they arrive. */
const perUser = { key: 'event.data.userId', limit: 1 };

/** A rule the change breaks (e.g. Sassy without 18+) won't pass on a retry either. */
async function rule<T>(work: () => Promise<T>) {
  try {
    return await work();
  } catch (error) {
    if (error instanceof ApiError) throw new NonRetriableError(error.message);
    throw error;
  }
}

export const onGuestCreated = inngest.createFunction(
  { id: 'guest-created', name: 'Guest created', triggers: [guestCreated] },
  async ({ event }) => ({ userId: event.data.userId }),
);

export const saveOnboardingFn = inngest.createFunction(
  { id: 'save-onboarding', name: 'Save onboarding', triggers: [onboardingSaved], concurrency: perUser },
  async ({ event, step }) => {
    const { userId, at, profile, answers } = event.data;
    return step.run('save-profile-and-answers', () => rule(() => saveOnboarding(userId, at, { profile, answers })));
  },
);

export const updateProfileFn = inngest.createFunction(
  { id: 'update-profile', name: 'Update profile', triggers: [profileUpdated], concurrency: perUser },
  async ({ event, step }) => {
    const { userId, at, patch } = event.data;
    return step.run('update-profile', () => rule(() => updateProfile(userId, at, patch)));
  },
);

export const registerPushTokenFn = inngest.createFunction(
  { id: 'register-push-token', name: 'Register push token', triggers: [pushTokenRegistered], concurrency: perUser },
  async ({ event, step }) => {
    const { userId, at, token } = event.data;
    return step.run('save-token', () => registerPushToken(userId, at, token));
  },
);

export const removePushTokenFn = inngest.createFunction(
  { id: 'remove-push-token', name: 'Remove push token', triggers: [pushTokenRemoved], concurrency: perUser },
  async ({ event, step }) => {
    const { userId, at, token } = event.data;
    return step.run('remove-token', () => removePushToken(userId, at, token));
  },
);

/**
 * Keeps the notification in the user's inbox, sends the push (the inbox id rides along, so a tap
 * marks it read), then checks Expo's delivery receipts 15 minutes later and drops dead tokens.
 */
export const sendNotificationFn = inngest.createFunction(
  { id: 'send-notification', name: 'Send notification', triggers: [notificationRequested] },
  async ({ event, step }) => {
    const { userId, content, url } = event.data;
    const id = await step.run('save-to-inbox', async () => {
      const notificationId = crypto.randomUUID();
      await saveNotification(userId, notificationId, Date.now(), content, url);
      return notificationId;
    });
    const sent = await step.run('send', () => notifyUser(userId, content, { data: { notificationId: id, ...(url ? { url } : {}) } }));
    if (!sent.some((s) => s.ticket.status === 'ok')) return { devices: sent.length, delivered: 0 };
    await step.sleep('wait-for-receipts', '15m');
    const receipts = await step.run('check-receipts', () => checkReceipts(sent));
    return { devices: sent.length, delivered: Object.values(receipts).filter((r) => r.status === 'ok').length };
  },
);

export const readNotificationsFn = inngest.createFunction(
  { id: 'read-notifications', name: 'Mark notifications read', triggers: [notificationsRead], concurrency: perUser },
  async ({ event, step }) => {
    const { userId, at, id } = event.data;
    return step.run('mark-read', () => markNotificationsRead(userId, at, id));
  },
);

export const deleteNotificationsFn = inngest.createFunction(
  { id: 'delete-notifications', name: 'Delete notifications', triggers: [notificationsDeleted], concurrency: perUser },
  async ({ event, step }) => {
    const { userId, at, id } = event.data;
    return step.run('delete', () => deleteNotifications(userId, at, id));
  },
);

/** Every function, served at /api/inngest. A new function must be added here. */
export const functions = [
  onGuestCreated,
  saveOnboardingFn,
  updateProfileFn,
  registerPushTokenFn,
  removePushTokenFn,
  sendNotificationFn,
  readNotificationsFn,
  deleteNotificationsFn,
];
