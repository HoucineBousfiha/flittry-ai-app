import { z } from 'zod';

import { listNotifications } from '@/server/actions';
import { requireUser } from '@/server/auth';
import { readBody, route } from '@/server/http';
import { notificationsDeleted, notificationsRead } from '@/server/inngest/events';
import { queue } from '@/server/inngest/queue';

/** One notification (`id`), or all of them when it's left out. */
const target = z.strictObject({ id: z.uuid().optional() });

/** The inbox, newest first. Reading changes nothing, so it doesn't go through Inngest. */
export const GET = route('/api/notifications', async (request) => {
  const user = await requireUser(request);
  // Never cached: the list changes with every read and delete.
  return Response.json({ notifications: await listNotifications(user.id) }, { headers: { 'Cache-Control': 'no-store' } });
});

/** Marks one or all notifications read, in the `read-notifications` Inngest function. */
export const PATCH = route('/api/notifications', async (request) => {
  const user = await requireUser(request);
  const { id } = await readBody(request, target);
  await queue(notificationsRead.create({ userId: user.id, at: Date.now(), id }));
  return Response.json({ queued: true }, { status: 202 });
});

/** Deletes one or all notifications, in the `delete-notifications` Inngest function. */
export const DELETE = route('/api/notifications', async (request) => {
  const user = await requireUser(request);
  const { id } = await readBody(request, target);
  await queue(notificationsDeleted.create({ userId: user.id, at: Date.now(), id }));
  return Response.json({ queued: true }, { status: 202 });
});
