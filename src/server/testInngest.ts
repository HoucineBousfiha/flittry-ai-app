import { vi } from 'vitest';

import * as actions from './actions';

type Sent = { name: string; data: Record<string, unknown> };

/**
 * Tests only: stands in for the Inngest client. Each event is recorded, then its action runs at
 * once, like the real function would.
 *
 *   vi.mock('./inngest/client', () => import('./testInngest'));
 */
export const sent: Sent[] = [];

const run: Record<string, (d: any) => Promise<unknown>> = {
  'flittry/onboarding.saved': (d) => actions.saveOnboarding(d.userId, d.at, d),
  'flittry/profile.updated': (d) => actions.updateProfile(d.userId, d.at, d.patch),
  'flittry/push-token.registered': (d) => actions.registerPushToken(d.userId, d.at, d.token),
  'flittry/push-token.removed': (d) => actions.removePushToken(d.userId, d.at, d.token),
  'flittry/notifications.read': (d) => actions.markNotificationsRead(d.userId, d.at, d.id),
  'flittry/notifications.deleted': (d) => actions.deleteNotifications(d.userId, d.at, d.id),
  'flittry/clerk-user.synced': (d) => actions.syncClerkUser(d.clerkUserId, d.at, d.profile),
  'flittry/clerk-user.deleted': (d) => actions.deleteClerkUser(d.clerkUserId),
  // Successful AI uses count on the user's day.
  'flittry/replies.written': async (d) => (d.outcome === 'written' && d.day ? actions.countUse(d.userId, d.day, d.device) : null),
  'flittry/translation.written': async (d) => (d.outcome === 'written' && d.day ? actions.countUse(d.userId, d.day, d.device) : null),
  'flittry/text-tool.used': async (d) => (d.outcome === 'written' && d.day ? actions.countUse(d.userId, d.day, d.device) : null),
  // The real function asks RevenueCat; tests set Plus in the database themselves (`testPlus`).
  'flittry/subscription.changed': async () => ({ applied: true }),
  'flittry/onboarding-ai.written': async (d) => (d.day ? actions.countOnboardingAiCall(d.userId, d.day, d.device) : null),
  // Sends email through Resend: tests call `sendSubscriptionEmail` with a stand-in instead.
  'flittry/subscription.email-requested': async () => null,
  'flittry/device.attested': (d) => actions.saveAttestedDevice(d.deviceHash, d.keyId, d.publicKey, d.at),
  'flittry/account.unlinked': (d) => actions.unlinkDevice(d.tokenHash),
  // The real function deletes the Clerk account first; tests only cover our database.
  // Signs out Clerk sessions: nothing in our database to check.
  'flittry/password.changed': async () => ({ applied: true }),
  'flittry/custom-mood.saved': (d) => actions.saveCustomMood(d.clerkUserId, d.mood, d.at),
  'flittry/custom-mood.deleted': (d) => actions.deleteCustomMood(d.clerkUserId, d.id, d.at),
  'flittry/account.deletion-requested': (d) => actions.deleteAccount(d.userId, d.clerkUserId),
  // The real function fetches the profile from Clerk first; tests use an empty one.
  'flittry/account.linked': (d) => actions.linkDevice(d.tokenHash, d.clerkUserId, d.at, { email: null, firstName: null, lastName: null, imageUrl: null }),
};

export const inngest = {
  send: vi.fn(async (event: Sent) => {
    sent.push(event);
    await run[event.name]?.(event.data);
    return { ids: [String(sent.length)] };
  }),
};
