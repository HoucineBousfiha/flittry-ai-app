import { newestAiConsent } from '@/lib/aiDisclosure';
import { GENDERS } from '@/lib/answerOptions';
import { requireUser } from '@/server/auth';
import { assertAiAvailable } from '@/server/appGate';
import { afterResponse, ApiError, readBody, route } from '@/server/http';
import { inngest } from '@/server/inngest/client';
import { translationWritten } from '@/server/inngest/events';
import { deviceOf, reserveUse } from '@/server/plan';
import { assertAiConsent } from '@/server/profile';
import { Sentry } from '@/server/sentry';
import { translate, translateBody } from '@/server/translate';

/**
 * The keyboard's Translate: the pasted message, translated literally into the picked language, and
 * the message's own language. The route translates itself instead of queueing, because the user is
 * watching the keyboard (same exception as the replies, see AGENTS.md); nothing is saved, and the
 * `translation-written` run records each one (never the text).
 *
 * 403 `ai_consent_required` without consent; 502 `ai_unavailable` / `ai_unusable` when the AI
 * fails (the keyboard offers to try again). Flittry Plus only (402 `plus_required`; 429
 * `fair_use_reached` past the daily cap); a successful one counts on the user's day.
 */
export const POST = route('/api/translate', async (request) => {
  assertAiAvailable();
  const user = await requireUser(request);
  const input = await readBody(request, translateBody);
  assertAiConsent({ aiConsent: newestAiConsent(user.aiConsent, input.aiConsent) });
  const device = deviceOf(request);
  const { day, release } = await reserveUse(user, 'plus', device);
  Sentry.setUser({ id: user.id });

  const started = Date.now();
  const record = (outcome: string, from: string) =>
    inngest
      .send(translationWritten.create({ userId: user.id, from, to: input.to, outcome, ms: Date.now() - started, day, ...(device ? { device } : {}) }))
      .catch((error) => Sentry.captureException(error));
  try {
    // The keyboard's gender when it sent one (the app's latest), else the saved one.
    const saved = GENDERS.find((g) => g === user.gender) ?? null;
    const result = await translate({ ...input, gender: input.gender !== undefined ? input.gender : saved });
    await afterResponse(() => record('written', result.from));
    return Response.json(result);
  } catch (error) {
    // Nothing written: the use goes back.
    await release();
    await record(error instanceof ApiError ? error.code : 'error', input.from ?? 'und');
    throw error;
  }
});
