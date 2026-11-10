import { requireUser } from '@/server/auth';
import { requireClerkUserId } from '@/server/clerk';
import { ApiError, route } from '@/server/http';
import { accountDeletionRequested } from '@/server/inngest/events';
import { queue } from '@/server/inngest/queue';

/**
 * Delete account (Profile screen): everything about this user, and their Clerk account when they
 * signed in. A signed-in account also needs its Clerk session (`X-Clerk-Session`), so a device token
 * alone can't delete it. The work runs in the `delete-account` Inngest function.
 */
export const DELETE = route('/api/account', async (request) => {
  const user = await requireUser(request);
  if (user.clerkUserId) {
    const clerkUserId = await requireClerkUserId(request);
    if (clerkUserId !== user.clerkUserId) throw new ApiError(403, 'account_mismatch', 'This session belongs to another account.');
  }
  await queue(accountDeletionRequested.create({ userId: user.id, clerkUserId: user.clerkUserId, at: Date.now() }));
  return Response.json({ queued: true }, { status: 202 });
});
