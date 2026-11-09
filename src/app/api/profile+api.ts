import { eq } from 'drizzle-orm';

import { requireUser } from '@/server/auth';
import { getDb } from '@/server/db';
import { readBody, route } from '@/server/http';
import { assertAdultRules, profilePatch, publicProfile } from '@/server/profile';
import { users } from '@/server/schema';

export const GET = route('/api/profile', async (request) => {
  return Response.json(publicProfile(await requireUser(request)));
});

export const PATCH = route('/api/profile', async (request) => {
  const user = await requireUser(request);
  const patch = await readBody(request, profilePatch);
  assertAdultRules({ ...user, ...patch });
  const [updated] = await getDb()
    .update(users)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(users.id, user.id))
    .returning();
  return Response.json(publicProfile(updated));
});
