import type { z } from 'zod';

import { newestAiConsent } from '../lib/aiDisclosure';

import { and, eq, inArray } from 'drizzle-orm';

import { requireUser } from './auth';
import { getDb } from './db';
import { assertAiAvailable } from './appGate';
import { ApiError, readBody } from './http';
import { inngest } from './inngest/client';
import { onboardingAiWritten } from './inngest/events';
import { deviceOf, localDay } from './plan';
import { assertAiConsent } from './profile';
import { onboardingAiCalls } from './schema';
import { Sentry } from './sentry';

type Kind = 'recap' | 'glow-up';

/**
 * Onboarding AI calls a day, per user and per iPhone (recap and glow-up together). A real onboarding
 * makes 2 or 3; this stops a script with a guest token from calling them in a loop.
 */
export const ONBOARDING_AI_PER_DAY = 10;

/** 429 `too_many_requests` once the user or the iPhone made today's calls. */
async function assertOnboardingAiLeft(userId: string, deviceHash: string | null, day: string) {
  const keys = [`u:${userId}`, ...(deviceHash ? [`d:${deviceHash}`] : [])];
  const rows = await getDb()
    .select({ count: onboardingAiCalls.count })
    .from(onboardingAiCalls)
    .where(and(inArray(onboardingAiCalls.key, keys), eq(onboardingAiCalls.day, day)));
  if (rows.some((r) => r.count >= ONBOARDING_AI_PER_DAY)) throw new ApiError(429, 'too_many_requests', 'Too many requests today. Try again tomorrow.');
}

/**
 * The onboarding AI routes. They write the text themselves instead of queueing it, because the user
 * is watching the screen (exception agreed with Houcine, 2026-11-15; nothing is saved); the
 * `onboarding-ai-written` run records each one. Nothing is sent to OpenAI without the user's
 * consent: the phone's decision (sent with the request, since the profile is only saved at the end
 * of onboarding) or the saved one, whichever is newer. At most 10 calls a day per user and per
 * iPhone (429 `too_many_requests`; the app then shows its own text), counted by that run.
 */
export async function onboardingAiRoute<S extends z.ZodType<{ aiConsent: Parameters<typeof newestAiConsent>[0] }>, T>(
  request: Request,
  kind: Kind,
  schema: S,
  write: (input: z.output<S>) => Promise<T>,
) {
  // The app keeps its own text when the AI is paused (it falls back on any failure).
  assertAiAvailable();
  const user = await requireUser(request);
  const input = await readBody(request, schema);
  assertAiConsent({ aiConsent: newestAiConsent(user.aiConsent, input.aiConsent) });
  const day = localDay(user.timeZone);
  const device = deviceOf(request);
  await assertOnboardingAiLeft(user.id, device, day);
  Sentry.setUser({ id: user.id });

  const started = Date.now();
  const record = (outcome: string) =>
    inngest.send(onboardingAiWritten.create({ userId: user.id, kind, outcome, ms: Date.now() - started, day, ...(device ? { device } : {}) })).catch((error) => Sentry.captureException(error));
  try {
    const result = await write(input);
    await record('written');
    return Response.json(result);
  } catch (error) {
    await record(error instanceof ApiError ? error.code : 'error');
    throw error;
  }
}
