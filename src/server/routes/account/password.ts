import { z } from 'zod';

import { clerk, requireClerkSession } from '@/server/clerk';
import { ApiError, readBody, route } from '@/server/http';
import { inngest } from '@/server/inngest/client';
import { passwordChanged } from '@/server/inngest/events';
import { Sentry } from '@/server/sentry';

/** How recently the email code must have been confirmed (Clerk's "moderate" re-verification). */
export const REVERIFY_MINUTES = 10;

const body = z.object({ password: z.string().min(8).max(256) });

/**
 * Change password (Profile): the new password, without the current one, once the user has just
 * confirmed a code sent to their email (the session's first-factor age, `fva`, is under 10 minutes).
 *
 * The one other action done in the route rather than in an Inngest function (agreed exception): the
 * password must never sit in an event payload, and Clerk's answer (a leaked or too-short password)
 * must reach the screen at once. The `password-changed` run then signs out the other devices.
 */
export const POST = route('/api/account/password', async (request) => {
  const { userId, sessionId, firstFactorAge } = await requireClerkSession(request);
  if (firstFactorAge === null || firstFactorAge > REVERIFY_MINUTES) throw new ApiError(403, 'reverification_required', 'Confirm the code sent to your email first.');
  const { password } = await readBody(request, body);
  try {
    await clerk().users.updateUser(userId, { password });
  } catch (error) {
    const e = error as { status?: number; errors?: { code?: string; message?: string; longMessage?: string }[] };
    const first = e.errors?.[0];
    if (e.status === 400 || e.status === 422) throw new ApiError(422, first?.code ?? 'password_rejected', first?.longMessage ?? first?.message ?? 'This password can’t be used.');
    throw error;
  }
  await inngest.send(passwordChanged.create({ clerkUserId: userId, keepSessionId: sessionId, at: Date.now() })).catch((error) => Sentry.captureException(error));
  return Response.json({ changed: true });
});
