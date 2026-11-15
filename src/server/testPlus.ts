import { getDb } from './db';
import { subscriptions } from './schema';

/** Tests only: gives the user Flittry Plus (as the `sync-subscription` run saves it), for a day. */
export async function givePlus(userId: string) {
  const values = { status: 'active', productId: 'flittry_plus_yearly', expiresAt: new Date(Date.now() + 86_400_000) };
  await getDb().insert(subscriptions).values({ userId, ...values }).onConflictDoUpdate({ target: subscriptions.userId, set: values });
}
