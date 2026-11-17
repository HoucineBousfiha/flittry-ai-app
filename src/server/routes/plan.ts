import { requireUser } from '@/server/auth';
import { route } from '@/server/http';
import { deviceOf, planFor } from '@/server/plan';

/**
 * The user's plan today: Flittry Plus or not, and the AI uses left (3 replies a day free, 50 with
 * Plus). Also the user's id: the app logs in to RevenueCat with it, so a purchase belongs to this
 * user (and their account, once signed in).
 *
 * `?refresh=1` (after a purchase or a restore): asks RevenueCat at once instead of waiting for its
 * webhook, and hands any change to the `sync-subscription` run. A read otherwise: no Inngest.
 */
export const GET = route('/api/plan', async (request) => {
  const user = await requireUser(request);
  const refresh = new URL(request.url).searchParams.get('refresh') === '1';
  const plan = await planFor(user, refresh, deviceOf(request));
  return Response.json({ userId: user.id, plus: plan.plus, used: plan.used, limit: plan.limit, left: plan.left }, { headers: { 'Cache-Control': 'no-store' } });
});
