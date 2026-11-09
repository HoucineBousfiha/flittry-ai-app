import { and, eq } from 'drizzle-orm';
import { z } from 'zod';

import { requireUser } from '@/server/auth';
import { getDb } from '@/server/db';
import { readBody, route } from '@/server/http';
import { PUSH_TOKEN } from '@/server/push';
import { pushTokens } from '@/server/schema';

const body = z.strictObject({ token: z.string().regex(PUSH_TOKEN) });

/** Saves this device's push token. Safe to repeat; a token moves to whoever registers it last. */
export const PUT = route('/api/push-token', async (request) => {
  const user = await requireUser(request);
  const { token } = await readBody(request, body);
  await getDb()
    .insert(pushTokens)
    .values({ userId: user.id, token })
    .onConflictDoUpdate({ target: pushTokens.token, set: { userId: user.id, updatedAt: new Date() } });
  return new Response(null, { status: 204 });
});

/** Notifications turned off on this device: no more pushes to it. */
export const DELETE = route('/api/push-token', async (request) => {
  const user = await requireUser(request);
  const { token } = await readBody(request, body);
  await getDb()
    .delete(pushTokens)
    .where(and(eq(pushTokens.token, token), eq(pushTokens.userId, user.id)));
  return new Response(null, { status: 204 });
});
