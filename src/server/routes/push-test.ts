import { ar } from '@/i18n/ar';
import { en } from '@/i18n/en';
import { fr } from '@/i18n/fr';
import { requireUser } from '@/server/auth';
import { ApiError, route } from '@/server/http';
import { notificationRequested } from '@/server/inngest/events';
import { queue } from '@/server/inngest/queue';
import { isProduction } from '@/server/runtime';

/** Development only: a test push to the caller's devices, through the `send-notification` function. */
export const POST = route('/api/push-test', async (request) => {
  // Development only (the Settings test button); never on the live server.
  if (isProduction()) throw new ApiError(404, 'not_found', 'Not found.');
  const user = await requireUser(request);
  await queue(notificationRequested.create({ userId: user.id, content: { en: en.push.test, fr: fr.push.test, ar: ar.push.test }, url: '/settings' }));
  return Response.json({ queued: true }, { status: 202 });
});
