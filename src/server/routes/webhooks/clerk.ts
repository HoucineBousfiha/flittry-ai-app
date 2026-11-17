import { verifyWebhook } from '@clerk/backend/webhooks';

import { profileOfWebhook } from '@/server/clerk';
import { required } from '@/server/env';
import { ApiError, route } from '@/server/http';
import { clerkUserDeleted, clerkUserSynced } from '@/server/inngest/events';
import { queue } from '@/server/inngest/queue';

/**
 * Clerk's webhook (Clerk Dashboard → Webhooks, events user.created, user.updated, user.deleted).
 * Checks the signature (CLERK_WEBHOOK_SIGNING_SECRET), then hands the change to Inngest: the
 * `sync-clerk-user` and `delete-clerk-user` functions write it to Neon. The Svix message id becomes
 * the event id, so a webhook Clerk sends twice runs once.
 */
export const POST = route('/api/webhooks/clerk', async (request) => {
  let event: Awaited<ReturnType<typeof verifyWebhook>>;
  try {
    event = await verifyWebhook(request, { signingSecret: required('CLERK_WEBHOOK_SIGNING_SECRET') });
  } catch {
    throw new ApiError(400, 'invalid_signature', 'Webhook signature could not be verified.');
  }
  const id = request.headers.get('svix-id') ?? undefined;

  if (event.type === 'user.created' || event.type === 'user.updated') {
    const data = event.data;
    await queue({ ...clerkUserSynced.create({ clerkUserId: data.id, at: data.updated_at, profile: profileOfWebhook(data) }), id });
  } else if (event.type === 'user.deleted' && event.data.id) {
    await queue({ ...clerkUserDeleted.create({ clerkUserId: event.data.id, at: Date.now() }), id });
  }
  // Other event types are acknowledged and ignored.
  return Response.json({ received: true });
});
