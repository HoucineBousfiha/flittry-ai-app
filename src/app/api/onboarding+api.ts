import { eq } from 'drizzle-orm';

import { requireUser } from '@/server/auth';
import { getDb } from '@/server/db';
import { readBody, route } from '@/server/http';
import { assertAdultRules, onboardingBody, publicProfile } from '@/server/profile';
import { onboardingAnswers, users } from '@/server/schema';

/** Saves the finished onboarding. Safe to repeat: the app retries if a call doesn't get through. */
export const PUT = route('/api/onboarding', async (request) => {
  const user = await requireUser(request);
  const { profile, answers } = await readBody(request, onboardingBody);
  assertAdultRules({ ...user, ...profile });

  const db = getDb();
  const [updated] = await db
    .update(users)
    .set({ ...profile, updatedAt: new Date() })
    .where(eq(users.id, user.id))
    .returning();
  await db
    .insert(onboardingAnswers)
    .values({ userId: user.id, ...answers })
    .onConflictDoUpdate({ target: onboardingAnswers.userId, set: { ...answers, updatedAt: new Date() } });

  return Response.json(publicProfile(updated));
});
