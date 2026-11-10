import { eq } from 'drizzle-orm';

import { requireUser } from '@/server/auth';
import { requireClerkSession, requireClerkUserId } from '@/server/clerk';
import { getDb } from '@/server/db';
import { ApiError, route } from '@/server/http';
import { accountDeletionRequested } from '@/server/inngest/events';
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
