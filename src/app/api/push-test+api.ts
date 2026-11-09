import { ar } from '@/i18n/ar';
import { en } from '@/i18n/en';
import { fr } from '@/i18n/fr';
import { requireUser } from '@/server/auth';
import { ApiError, route } from '@/server/http';
import { notifyUser } from '@/server/push';

/** Development only: sends a test push to the caller's devices, to check the whole chain. */
export const POST = route('/api/push-test', async (request) => {
  if (process.env.NODE_ENV === 'production') throw new ApiError(404, 'not_found', 'Not found.');
  const user = await requireUser(request);
  const sent = await notifyUser(user.id, { en: en.push.test, fr: fr.push.test, ar: ar.push.test });
  return Response.json({ devices: sent.length, tickets: sent.map((s) => s.ticket) });
});
