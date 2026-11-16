import { newestAiConsent } from '@/lib/aiDisclosure';
import { GENDERS } from '@/lib/answerOptions';
import { requireUser } from '@/server/auth';
import { assertAiAvailable } from '@/server/appGate';
import { afterResponse, ApiError, readBody, route } from '@/server/http';
import { inngest } from '@/server/inngest/client';
import { textToolUsed } from '@/server/inngest/events';
import { deviceOf, reserveUse } from '@/server/plan';
import { assertAiConsent } from '@/server/profile';
import { savedVoice, withSafeNote } from '@/server/customMoodVoice';
import { assertMoodAllowed } from '@/server/replies';
import { Sentry } from '@/server/sentry';
import { runTextTool, textToolBody } from '@/server/textTools';

/**
 * The keyboard's Shorten, Expand and Rewrite: the user's message, made shorter or longer in their
 * own voice, or said in their mood (Rewrite; 403 `mood_adult_only` for Sassy under 18, 422
 * `ai_blocked` when moderation stops it).
 * The route runs it itself instead of queueing, because the user is watching the keyboard (same
 * exception as the replies, see AGENTS.md); nothing is saved, and the `text-tool-used` run records
 * each one (never the text).
 *
 * 403 `ai_consent_required` without consent; 502 `ai_unavailable` / `ai_unusable` when the AI
 * fails (the keyboard offers to try again). Flittry Plus only (402 `plus_required`; 429
 * `fair_use_reached` past the daily cap); a successful one counts on the user's day.
 */
export const POST = route('/api/text-tools', async (request) => {
  assertAiAvailable();
  const user = await requireUser(request);
  const input = await readBody(request, textToolBody);
  assertAiConsent({ aiConsent: newestAiConsent(user.aiConsent, input.aiConsent) });
  // Rewrite in the user's own mood (its note moderated first), else a Flittry mood: Sassy for adults.
  const found = input.action === 'rewrite' && input.customMoodId ? await savedVoice(user.id, input.customMoodId) : null;
  const voice = found ? await withSafeNote(found, user.isAdult) : null;
  if (input.action === 'rewrite' && input.mood && !voice) assertMoodAllowed(input.mood, user.isAdult);
  const device = deviceOf(request);
  const { day, release } = await reserveUse(user, 'plus', device);
  Sentry.setUser({ id: user.id });

  const started = Date.now();
  const record = (outcome: string) =>
    inngest
      .send(textToolUsed.create({ userId: user.id, action: input.action, ...(input.mood ? { mood: input.mood } : {}), outcome, ms: Date.now() - started, day, ...(device ? { device } : {}) }))
      .catch((error) => Sentry.captureException(error));
  try {
    // The keyboard's gender when it sent one (the app's latest), else the saved one.
    const saved = GENDERS.find((g) => g === user.gender) ?? null;
    const result = await runTextTool({ ...input, gender: input.gender !== undefined ? input.gender : saved, isAdult: user.isAdult, voice });
    await afterResponse(() => record('written'));
    return Response.json(result);
  } catch (error) {
    // Nothing written: the use goes back.
    await release();
    await record(error instanceof ApiError ? error.code : 'error');
    throw error;
  }
});
