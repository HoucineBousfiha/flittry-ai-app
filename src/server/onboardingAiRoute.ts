import type { z } from 'zod';

import { newestAiConsent } from '../lib/aiDisclosure';

import { requireUser } from './auth';
import { ApiError, readBody } from './http';
import { inngest } from './inngest/client';
import { onboardingAiWritten } from './inngest/events';
import { assertAiConsent } from './profile';
import { Sentry } from './sentry';

type Kind = 'recap' | 'glow-up';

/**
 * The onboarding AI routes. They write the text themselves instead of queueing it, because the user
 * is watching the screen (exception agreed with Houcine, 2026-11-15; nothing is saved); the
 * `onboarding-ai-written` run records each one. Nothing is sent to OpenAI without the user's
 * consent: the phone's decision (sent with the request, since the profile is only saved at the end
 * of onboarding) or the saved one, whichever is newer.
 */
export async function onboardingAiRoute<S extends z.ZodType<{ aiConsent: Parameters<typeof newestAiConsent>[0] }>, T>(
  request: Request,
  kind: Kind,
  schema: S,
  write: (input: z.output<S>) => Promise<T>,
) {
  const user = await requireUser(request);
  const input = await readBody(request, schema);
  assertAiConsent({ aiConsent: newestAiConsent(user.aiConsent, input.aiConsent) });
  Sentry.setUser({ id: user.id });

  const started = Date.now();
  const record = (outcome: string) =>
    inngest.send(onboardingAiWritten.create({ userId: user.id, kind, outcome, ms: Date.now() - started })).catch((error) => Sentry.captureException(error));
  try {
    const result = await write(input);
    await record('written');
    return Response.json(result);
  } catch (error) {
    await record(error instanceof ApiError ? error.code : 'error');
    throw error;
  }
}
