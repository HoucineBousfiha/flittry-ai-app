import { createToken, hashToken } from '@/server/auth';
import { getDb } from '@/server/db';
import { countGuestCreation } from '@/server/guestLimit';
import { route } from '@/server/http';
import { guestCreated } from '@/server/inngest/events';
import { inngest } from '@/server/inngest/client';
import { Sentry } from '@/server/sentry';
import { users } from '@/server/schema';

/**
 * Creates a silent guest account. The one action saved here directly, not in an Inngest
 * function: the app needs the token at once, and every later request is checked against it.
 * It still shows as a run (`guest-created`). Only the token's hash is kept.
 *
 * At most 10 new guests a day per network address (429 `too_many_guests`), so a script can't make
 * endless guests, each with its free replies. Counted here too, as part of creating the guest.
 */
export const POST = route('/api/guest', async (request) => {
  await countGuestCreation(request);
  const token = createToken();
  const [user] = await getDb().insert(users).values({ tokenHash: hashToken(token), createdAt: new Date(), updatedAt: new Date() }).returning({ id: users.id });
  await inngest.send(guestCreated.create({ userId: user.id })).catch((error) => Sentry.captureException(error));
  return Response.json({ token, userId: user.id }, { status: 201 });
});
