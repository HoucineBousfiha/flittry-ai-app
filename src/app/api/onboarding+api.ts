import { requireUser } from '@/server/auth';
import { readBody, route } from '@/server/http';
import { onboardingSaved } from '@/server/inngest/events';
import { queue } from '@/server/inngest/queue';
import { assertAdultRules, onboardingBody } from '@/server/profile';

/** Saves the finished onboarding, in the `save-onboarding` Inngest function. Safe to repeat. */
export const PUT = route('/api/onboarding', async (request) => {
  const user = await requireUser(request);
  const { profile, answers } = await readBody(request, onboardingBody);
  assertAdultRules({ ...user, ...profile });
  await queue(onboardingSaved.create({ userId: user.id, at: Date.now(), profile, answers }));
  return Response.json({ queued: true }, { status: 202 });
});
