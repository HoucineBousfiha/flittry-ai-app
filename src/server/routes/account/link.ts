import { hashToken, requireUser } from '@/server/auth';
import { requireClerkUserId } from '@/server/clerk';
import { route } from '@/server/http';
import { accountLinked, accountUnlinked } from '@/server/inngest/events';
import { queue } from '@/server/inngest/queue';

const deviceToken = (request: Request) => request.headers.get('authorization')!.slice('Bearer '.length);

/**
 * This device signed in with Clerk: its guest token (`Authorization`) joins the Clerk account
 * (`X-Clerk-Session`), in the `link-account` Inngest function.
 */
export const POST = route('/api/account/link', async (request) => {
  await requireUser(request);
  const clerkUserId = await requireClerkUserId(request);
  await queue(accountLinked.create({ tokenHash: hashToken(deviceToken(request)), clerkUserId, at: Date.now() }));
  return Response.json({ queued: true }, { status: 202 });
});

/** Sign out: the device's token stops opening the account (`unlink-account`). */
export const DELETE = route('/api/account/link', async (request) => {
  await requireUser(request);
  await queue(accountUnlinked.create({ tokenHash: hashToken(deviceToken(request)), at: Date.now() }));
  return Response.json({ queued: true }, { status: 202 });
});
