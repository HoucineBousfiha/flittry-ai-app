import { requireUser } from '@/server/auth';
import { readBody, route } from '@/server/http';
import { profileUpdated } from '@/server/inngest/events';
import { queue } from '@/server/inngest/queue';
import { assertAdultRules, profilePatch, publicProfile } from '@/server/profile';

/** Reading changes nothing, so it doesn't go through Inngest. */
export const GET = route('/api/profile', async (request) => {
  return Response.json(publicProfile(await requireUser(request)), { headers: { 'Cache-Control': 'no-store' } });
});

/** Changes the profile, in the `update-profile` Inngest function. */
export const PATCH = route('/api/profile', async (request) => {
  const user = await requireUser(request);
  const patch = await readBody(request, profilePatch);
  assertAdultRules({ ...user, ...patch });
  await queue(profileUpdated.create({ userId: user.id, at: Date.now(), patch }));
  return Response.json({ queued: true }, { status: 202 });
});
