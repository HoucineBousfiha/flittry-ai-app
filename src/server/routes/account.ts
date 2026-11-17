import { eq } from 'drizzle-orm';

import { requireUser } from '@/server/auth';
import { requireClerkSession, requireClerkUserId } from '@/server/clerk';
import { getDb } from '@/server/db';
import { ApiError, route } from '@/server/http';
import { accountDeletionRequested, accountLock } from '@/server/inngest/events';
import { queue } from '@/server/inngest/queue';
import { publicProfile } from '@/server/profile';
import { onboardingAnswers, users } from '@/server/schema';

/**
 * The signed-in account's saved settings and onboarding answers, to restore them on a new phone
 * ("I already have an account"). Found by the Clerk session alone: this phone's guest may not be
 * joined to the account yet. `answers` is null when the account never finished onboarding; both are
 * null when Flittry has nothing for this account yet. Reading changes nothing: no Inngest.
 */
export const GET = route('/api/account', async (request) => {
  const { userId: clerkUserId } = await requireClerkSession(request);
  const [row] = await getDb()
    .select({ user: users, answers: onboardingAnswers })
    .from(users)
    .leftJoin(onboardingAnswers, eq(onboardingAnswers.userId, users.id))
    .where(eq(users.clerkUserId, clerkUserId))
    .limit(1);
  const answers = row?.answers ? { chats: row.answers.chats, hardest: row.answers.hardest, tricky: row.answers.tricky, overthinking: row.answers.overthinking } : null;
  return Response.json({ profile: row ? publicProfile(row.user) : null, answers }, { headers: { 'Cache-Control': 'no-store' } });
});

/**
 * Delete account (Profile screen): everything about this user, and their Clerk account when they
 * signed in. The work runs in the `delete-account` Inngest function.
 *
 * The account to delete comes from the Clerk session (`X-Clerk-Session`), not only from this phone's
 * row: right after a sign-in, or after signing out and in again, the row may not be joined to the
 * account yet (`link-account` still queued), and the Clerk account must still go. A phone whose row
 * is joined to an account needs that account's own session, so a device token alone can't delete it.
 */
export const DELETE = route('/api/account', async (request) => {
  const user = await requireUser(request);
  let clerkUserId = user.clerkUserId;
  if (clerkUserId || request.headers.has('x-clerk-session')) {
    const sessionUser = await requireClerkUserId(request);
    if (clerkUserId && sessionUser !== clerkUserId) throw new ApiError(403, 'account_mismatch', 'This session belongs to another account.');
    clerkUserId = sessionUser;
  }
  await queue(
    accountDeletionRequested.create({ userId: user.id, clerkUserId, lock: clerkUserId ? accountLock(clerkUserId) : `guest-${user.id}`, at: Date.now() }),
  );
  return Response.json({ queued: true }, { status: 202 });
});
