import { NonRetriableError } from 'inngest';

import { countOnboardingAiCall, countUse, sendLinkedPlusEmail, sendSubscriptionEmail, saveAttestedDevice, syncSubscription, deleteAccount, deleteClerkUser, deleteCustomMood, saveCustomMood, deleteNotifications, linkDevice, markNotificationsRead, registerPushToken, removePushToken, saveNotification, saveOnboarding, syncClerkUser, unlinkDevice, updateProfile } from '../actions';
import { clerk, profileOf } from '../clerk';
import { ApiError } from '../http';
import { checkReceipts, notifyUser } from '../push';
import { plusEndingContent, plusEndingReminderAt, plusStillEnding, userTimeZone } from '../plusNotices';
import { ensureSentry, Sentry } from '../sentry';

import { inngest } from './client';
import { accountDeletionRequested, accountLinked, customMoodDeleted, customMoodSaved, passwordChanged, accountUnlinked, clerkUserDeleted, clerkUserSynced, guestCreated, notificationRequested, notificationsDeleted, notificationsRead, onboardingAiWritten, onboardingSaved, profileUpdated, pushTokenRegistered, pushTokenRemoved, deviceAttested, plusCancelled, subscriptionEmailRequested, repliesWritten, subscriptionChanged, textToolUsed, translationWritten } from './events';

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

/** Records AI text written during onboarding (by the route, while the user watches), and counts the call for its daily limit. */
export const onboardingAiWrittenFn = inngest.createFunction(
  { id: 'onboarding-ai-written', name: 'Onboarding AI written', triggers: [onboardingAiWritten] },
  async ({ event, step }) => {
    const { userId, day, device } = event.data;
    if (!day) return event.data;
    return { ...event.data, counted: await step.run('count-call', () => countOnboardingAiCall(userId, day, device)) };
  },
);

/** A successful AI use counts on the user's day (the daily quota); a failed one doesn't. */
async function countIfWritten(step: { run: (id: string, fn: () => Promise<unknown>) => Promise<unknown> }, data: { userId: string; outcome: string; day?: string; device?: string }) {
  if (data.outcome !== 'written' || !data.day) return data;
  const day = data.day;
  return { ...data, counted: await step.run('count-use', () => countUse(data.userId, day, data.device)) };
}

/** Records the replies (written by the route, while the user watches) and counts a successful one. */
export const repliesWrittenFn = inngest.createFunction(
  { id: 'replies-written', name: 'Replies written', triggers: [repliesWritten] },
  async ({ event, step }) => countIfWritten(step, event.data),
);

/** Records a translation (done by the route, while the user watches) and counts a successful one. */
export const translationWrittenFn = inngest.createFunction(
  { id: 'translation-written', name: 'Translation written', triggers: [translationWritten] },
  async ({ event, step }) => countIfWritten(step, event.data),
);

/** Records Shorten / Expand / Rewrite (done by the route, while the user watches) and counts a successful one. */
export const textToolUsedFn = inngest.createFunction(
  { id: 'text-tool-used', name: 'Text tool used', triggers: [textToolUsed] },
  async ({ event, step }) => countIfWritten(step, event.data),
);

/**
 * "Your Flittry Plus ends in 2 days": after a cancellation, waits until 2 days before Plus ends (at a
 * friendly hour in the user's time zone), checks with RevenueCat that it's still set to end, then
 * sends it (inbox and push, in the user's language). A cancellation that's undone sends nothing.
 */
export const plusEndingReminderFn = inngest.createFunction(
  { id: 'plus-ending-reminder', name: 'Plus ending reminder', triggers: [plusCancelled], concurrency: perUser },
  async ({ event, step }) => {
    const { userId, endsAt } = event.data;
    const remindAt = await step.run('when', async () => plusEndingReminderAt(endsAt, await userTimeZone(userId)));
    if (remindAt <= Date.now()) return { sent: false, reason: 'too_late' };
    await step.sleepUntil('until-2-days-before', new Date(remindAt));
    const ending = await step.run('still-ending', () => plusStillEnding(userId));
    if (!ending) return { sent: false, reason: 'renews_again' };
    await step.sendEvent('send', notificationRequested.create({ userId, content: plusEndingContent, url: '/settings' }));
    return { sent: true };
  },
);

/** Emails the user about a subscription moment (receipt), once per RevenueCat event. */
export const sendSubscriptionEmailFn = inngest.createFunction(
  { id: 'send-subscription-email', name: 'Send subscription email', triggers: [subscriptionEmailRequested] },
  async ({ event, step }) => {
    const { userId, kind, details, eventId } = event.data;
    return step.run('send', () => sendSubscriptionEmail(userId, kind, details, eventId));
  },
);

/** Saves an iPhone Apple vouched for (App Attest, checked by `POST /api/attest`). */
export const deviceAttestedFn = inngest.createFunction(
  { id: 'device-attested', name: 'Device attested', triggers: [deviceAttested], concurrency: { key: 'event.data.deviceHash', limit: 1 } },
  async ({ event, step }) => {
    const { deviceHash, keyId, publicKey, at } = event.data;
    return step.run('save-attested-device', () => saveAttestedDevice(deviceHash, keyId, publicKey, at));
  },
);

/** Saves the user's Flittry Plus as RevenueCat has it now (after its webhook, or a purchase in the app). */
export const syncSubscriptionFn = inngest.createFunction(
  { id: 'sync-subscription', name: 'Sync subscription', triggers: [subscriptionChanged], concurrency: perUser },
  async ({ event, step }) =>
    step.run('save-revenuecat-state', async () => {
      try {
        return await syncSubscription(event.data.userId);
      } catch (error) {
        // Inngest retries it; Sentry shows payment sync problems next to the routes' (the Inngest
        // route doesn't start Sentry by itself).
        ensureSentry();
        Sentry.captureException(error, { tags: { area: 'payments', step: 'sync-subscription' } });
        throw error;
      }
    }),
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

/** One Clerk user's changes run one at a time (webhook events and device links). */
const perClerkUser = { key: 'event.data.clerkUserId', limit: 1 };
/** The account's queue shared with `delete-account` (see `accountLock`). */
const perAccount = { key: '"account-" + event.data.clerkUserId', limit: 1, scope: 'env' as const };

/** Clerk's user.created / user.updated → the account's row in Neon. */
export const syncClerkUserFn = inngest.createFunction(
  { id: 'sync-clerk-user', name: 'Sync Clerk user', triggers: [clerkUserSynced], concurrency: perClerkUser },
  async ({ event, step }) => {
    const { clerkUserId, at, profile } = event.data;
    return step.run('save-user', () => syncClerkUser(clerkUserId, at, profile));
  },
);

/** Clerk's user.deleted → the account's row and everything on it. */
export const deleteClerkUserFn = inngest.createFunction(
  { id: 'delete-clerk-user', name: 'Delete Clerk user', triggers: [clerkUserDeleted], concurrency: perClerkUser },
  async ({ event, step }) => step.run('delete-user', () => deleteClerkUser(event.data.clerkUserId)),
);

/** A device signed in: its guest joins the Clerk account (the guest-to-account merge). */
export const linkAccountFn = inngest.createFunction(
  { id: 'link-account', name: 'Link device to account', triggers: [accountLinked], concurrency: perAccount },
  async ({ event, step }) => {
    const { tokenHash, clerkUserId, at } = event.data;
    // The account's email, name and photo, straight from Clerk (the webhook may not have run yet).
    const profile = await step.run('fetch-clerk-user', async () => {
      try {
        return profileOf(await clerk().users.getUser(clerkUserId));
      } catch (error) {
        // Deleted meanwhile: never bring it back into Neon, and don't retry.
        if ((error as { status?: number }).status === 404) throw new NonRetriableError('This Clerk account no longer exists.');
        throw error;
      }
    });
    const linked = await step.run('link-device', () => linkDevice(tokenHash, clerkUserId, at, profile));
    // A first sign-in with Plus active: "your receipts will come here" (joining an existing account
    // gets RevenueCat's transfer email instead).
    if (linked.applied && 'result' in linked && linked.result === 'guest_became_account') {
      await step.run('plus-welcome-email', () => sendLinkedPlusEmail(clerkUserId));
    }
    return linked;
  },
);

/** A device signed out: its token stops opening the account. */
export const unlinkAccountFn = inngest.createFunction(
  { id: 'unlink-account', name: 'Unlink device from account', triggers: [accountUnlinked] },
  async ({ event, step }) => step.run('unlink-device', () => unlinkDevice(event.data.tokenHash)),
);

/**
 * Account deletion (Profile → Delete account): the Clerk account first (Clerk then revokes the
 * Sign in with Apple token), then everything in our database. A retry after a partial run is safe:
 * an account Clerk no longer has is skipped.
 */
export const deleteAccountFn = inngest.createFunction(
  { id: 'delete-account', name: 'Delete account', triggers: [accountDeletionRequested], concurrency: { key: 'event.data.lock', limit: 1, scope: 'env' } },
  async ({ event, step }) => {
    const { userId, clerkUserId } = event.data;
    if (clerkUserId) {
      await step.run('delete-clerk-account', async () => {
        try {
          await clerk().users.deleteUser(clerkUserId);
          return { deleted: true };
        } catch (error) {
          if ((error as { status?: number }).status === 404) return { deleted: false };
          throw error;
        }
      });
    }
    return step.run('delete-data', () => deleteAccount(userId, clerkUserId));
  },
);

/**
 * After a password change: every other session of the account is signed out (the phone that changed
 * it stays signed in). The password itself was set by the route.
 */
export const passwordChangedFn = inngest.createFunction(
  { id: 'password-changed', name: 'Password changed', triggers: [passwordChanged], concurrency: perClerkUser },
  async ({ event, step }) => {
    const { clerkUserId, keepSessionId } = event.data;
    return step.run('sign-out-other-sessions', async () => {
      const { data } = await clerk().sessions.getSessionList({ userId: clerkUserId, status: 'active', limit: 100 });
      const others = data.filter((session) => session.id !== keepSessionId);
      for (const session of others) await clerk().sessions.revokeSession(session.id);
      return { signedOut: others.length };
    });
  },
);

/**
 * A custom mood created or edited. Runs in the account's queue (shared with link-account and
 * delete-account), and retries while the account's row is still being made after a first sign-in.
 */
export const saveCustomMoodFn = inngest.createFunction(
  { id: 'save-custom-mood', name: 'Save custom mood', triggers: [customMoodSaved], concurrency: perAccount },
  async ({ event, step }) => step.run('save-mood', () => saveCustomMood(event.data.clerkUserId, event.data.mood, event.data.at)),
);

/** A custom mood deleted: kept as a marker so a late save can't bring it back. */
export const deleteCustomMoodFn = inngest.createFunction(
  { id: 'delete-custom-mood', name: 'Delete custom mood', triggers: [customMoodDeleted], concurrency: perAccount },
  async ({ event, step }) => step.run('delete-mood', () => deleteCustomMood(event.data.clerkUserId, event.data.id, event.data.at)),
);

/** Every function, served at /api/inngest. A new function must be added here. */
export const functions = [
  sendSubscriptionEmailFn,
  plusEndingReminderFn,
  deviceAttestedFn,
  syncSubscriptionFn,
  onGuestCreated,
  onboardingAiWrittenFn,
  repliesWrittenFn,
  translationWrittenFn,
  textToolUsedFn,
  saveOnboardingFn,
  updateProfileFn,
  registerPushTokenFn,
  removePushTokenFn,
  sendNotificationFn,
  readNotificationsFn,
  deleteNotificationsFn,
  syncClerkUserFn,
  deleteClerkUserFn,
  linkAccountFn,
  unlinkAccountFn,
  deleteAccountFn,
  passwordChangedFn,
  saveCustomMoodFn,
  deleteCustomMoodFn,
];
