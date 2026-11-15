import { requireUser } from '@/server/auth';
import { makeChallenge } from '@/server/appAttest';
import { ApiError, route } from '@/server/http';
import { deviceOf } from '@/server/plan';

/**
 * A one-time App Attest challenge for this iPhone (`X-Flittry-Device`), valid 10 minutes. Signed,
 * not stored: a read, so no Inngest. 503 `attest_not_configured` while the server has no secret.
 */
export const GET = route('/api/attest/challenge', async (request) => {
  await requireUser(request);
  const device = deviceOf(request);
  if (!device) throw new ApiError(400, 'device_key_required', 'This request needs the device key.');
  return Response.json({ challenge: makeChallenge(device) }, { headers: { 'Cache-Control': 'no-store' } });
});
