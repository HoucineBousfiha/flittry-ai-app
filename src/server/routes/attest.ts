import { z } from 'zod';

import { requireUser } from '@/server/auth';
import { checkAttestation, checkChallenge } from '@/server/appAttest';
import { ApiError, readBody, route } from '@/server/http';
import { deviceAttested } from '@/server/inngest/events';
import { queue } from '@/server/inngest/queue';
import { deviceOf } from '@/server/plan';

const body = z.strictObject({
  keyId: z.string().min(1).max(200),
  /** Apple's attestation object, base64. */
  attestation: z.string().min(1).max(20_000),
  challenge: z.string().min(1).max(300),
});

/**
 * The app's App Attest proof for this iPhone: checks the challenge (ours, this device, fresh) and
 * Apple's attestation (its certificates, Flittry's app id, the challenge), then hands the verified
 * iPhone to the `device-attested` run. 400 when either check fails.
 */
export const POST = route('/api/attest', async (request) => {
  await requireUser(request);
  const device = deviceOf(request);
  if (!device) throw new ApiError(400, 'device_key_required', 'This request needs the device key.');
  const input = await readBody(request, body);
  checkChallenge(input.challenge, device);
  const publicKey = checkAttestation(input);
  await queue(deviceAttested.create({ deviceHash: device, keyId: input.keyId, publicKey, at: Date.now() }));
  return Response.json({ queued: true }, { status: 202 });
});
