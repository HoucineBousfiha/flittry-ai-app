import { z } from 'zod';

import { requireUser } from '@/server/auth';
import { readBody, route } from '@/server/http';
import { pushTokenRegistered, pushTokenRemoved } from '@/server/inngest/events';
import { queue } from '@/server/inngest/queue';
import { PUSH_TOKEN } from '@/server/push';

const body = z.strictObject({ token: z.string().regex(PUSH_TOKEN) });

/** Saves this device's push token, in the `register-push-token` Inngest function. */
export const PUT = route('/api/push-token', async (request) => {
  const user = await requireUser(request);
  const { token } = await readBody(request, body);
  await queue(pushTokenRegistered.create({ userId: user.id, at: Date.now(), token }));
  return Response.json({ queued: true }, { status: 202 });
});

/** Notifications turned off on this device, in the `remove-push-token` Inngest function. */
export const DELETE = route('/api/push-token', async (request) => {
  const user = await requireUser(request);
  const { token } = await readBody(request, body);
  await queue(pushTokenRemoved.create({ userId: user.id, at: Date.now(), token }));
  return Response.json({ queued: true }, { status: 202 });
});
