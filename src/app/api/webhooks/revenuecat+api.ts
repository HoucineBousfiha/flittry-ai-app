import { timingSafeEqual } from 'node:crypto';

import { serverEnv } from '@/server/env';
import { ApiError, route } from '@/server/http';
import { subscriptionChanged } from '@/server/inngest/events';
import { queue } from '@/server/inngest/queue';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sameSecret(given: string, expected: string) {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

type RevenueCatEvent = {
  id?: string;
  type?: string;
  app_user_id?: string;
  original_app_user_id?: string;
  aliases?: string[];
  transferred_from?: string[];
  transferred_to?: string[];
};

/**
 * RevenueCat's webhook (Integrations → Webhooks; the Authorization header set there is
 * `REVENUECAT_WEBHOOK_AUTH`). Any event (purchase, renewal, cancellation, expiry, transfer…) hands a
 * `subscription.changed` to Inngest for each Flittry user it names; the `sync-subscription` run asks
 * RevenueCat for the current state and saves it. RevenueCat's event id makes a repeat run once.
 * Answers 200 (RevenueCat retries anything else).
 */
export const POST = route('/api/webhooks/revenuecat', async (request) => {
  const expected = serverEnv().REVENUECAT_WEBHOOK_AUTH;
  if (!expected) throw new ApiError(503, 'webhook_not_configured', 'REVENUECAT_WEBHOOK_AUTH is not set.');
  if (!sameSecret(request.headers.get('authorization') ?? '', expected)) throw new ApiError(401, 'unauthorized', 'Invalid authorization.');

  const body = (await request.json().catch(() => null)) as { event?: RevenueCatEvent } | null;
  const event = body?.event;
  if (!event) throw new ApiError(400, 'invalid_request', 'No event.');
  // Flittry's user ids only (RevenueCat's anonymous ids aren't Flittry users).
  const users = new Set(
    [event.app_user_id, event.original_app_user_id, ...(event.aliases ?? []), ...(event.transferred_from ?? []), ...(event.transferred_to ?? [])].filter(
      (id): id is string => typeof id === 'string' && UUID.test(id),
    ),
  );
  const at = Date.now();
  for (const userId of users) {
    await queue({ ...subscriptionChanged.create({ userId, at, source: 'webhook' }), ...(event.id ? { id: `rc-${event.id}-${userId}` } : {}) });
  }
  return Response.json({ received: true, users: users.size });
});
