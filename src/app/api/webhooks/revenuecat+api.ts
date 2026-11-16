import { timingSafeEqual } from 'node:crypto';

import { serverEnv } from '@/server/env';
import { ApiError, route } from '@/server/http';
import { notificationRequested, plusCancelled, subscriptionChanged, subscriptionEmailRequested } from '@/server/inngest/events';
import { emailKindOf } from '@/server/emails/subscription';
import { billingIssueContent } from '@/server/plusNotices';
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
  /** When access ends (ms): on CANCELLATION, the end of the paid or trial period. */
  expiration_at_ms?: number | null;
  purchased_at_ms?: number | null;
  product_id?: string | null;
  new_product_id?: string | null;
  period_type?: string | null;
  price_in_purchased_currency?: number | null;
  currency?: string | null;
  transaction_id?: string | null;
  environment?: string | null;
  store?: string | null;
  cancel_reason?: string | null;
};

/**
 * RevenueCat's webhook (Integrations → Webhooks; the Authorization header set there is
 * `REVENUECAT_WEBHOOK_AUTH`). Any event (purchase, renewal, cancellation, expiry, transfer…) hands a
 * `subscription.changed` to Inngest for each Flittry user it names; the `sync-subscription` run asks
 * RevenueCat for the current state and saves it. RevenueCat's event id makes a repeat run once.
 * BILLING_ISSUE also tells the user at once ("Your payment didn't go through"); CANCELLATION starts
 * the "Plus ends in 2 days" reminder.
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
  // The notices go to the subscriber (the purchase's own user).
  const owner = [event.app_user_id, event.original_app_user_id].find((id): id is string => typeof id === 'string' && UUID.test(id));
  if (owner && event.type === 'BILLING_ISSUE') {
    await queue({ ...notificationRequested.create({ userId: owner, content: billingIssueContent, url: '/settings' }), ...(event.id ? { id: `rc-billing-${event.id}` } : {}) });
  }
  if (owner && event.type === 'CANCELLATION' && event.expiration_at_ms && event.expiration_at_ms > at) {
    await queue({ ...plusCancelled.create({ userId: owner, endsAt: event.expiration_at_ms }), ...(event.id ? { id: `rc-cancel-${event.id}` } : {}) });
  }
  // The receipt email (signed-in users only: the run skips guests). A transfer goes to whoever
  // received the subscription.
  const kind = emailKindOf(event);
  const recipient = kind === 'restored' ? (event.transferred_to ?? []).find((id) => UUID.test(id)) : owner;
  if (kind && recipient && event.id) {
    await queue({
      ...subscriptionEmailRequested.create({
        userId: recipient,
        kind,
        eventId: event.id,
        details: {
          productId: (kind === 'changed' ? event.new_product_id : null) ?? event.product_id ?? null,
          price: event.price_in_purchased_currency ?? null,
          currency: event.currency ?? null,
          trial: event.period_type === 'TRIAL',
          purchasedAt: event.purchased_at_ms ?? null,
          expiresAt: event.expiration_at_ms ?? null,
          transactionId: event.transaction_id ?? null,
          sandbox: event.environment === 'SANDBOX' || event.store === 'TEST_STORE',
        },
      }),
      id: `rc-mail-${event.id}`,
    });
  }
  return Response.json({ received: true, users: users.size });
});
