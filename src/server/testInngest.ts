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
};

export const inngest = {
  send: vi.fn(async (event: Sent) => {
    sent.push(event);
    await run[event.name]?.(event.data);
    return { ids: [String(sent.length)] };
  }),
};
