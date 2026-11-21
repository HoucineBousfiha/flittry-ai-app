import { newestAiConsent } from '@/lib/aiDisclosure';
import { requireUser } from '@/server/auth';
import { assertAiAvailable } from '@/server/appGate';
import { afterResponse, ApiError, readBody, route } from '@/server/http';
import { inngest } from '@/server/inngest/client';
import { repliesWritten } from '@/server/inngest/events';
import { deviceOf, hasPlus, reserveUse } from '@/server/plan';
import { assertAiConsent } from '@/server/profile';
import { savedVoice, voiceFromDraft, withSafeNote } from '@/server/customMoodVoice';
import { assertMoodAllowed, repliesBody, writeReplies } from '@/server/replies';
import { Sentry } from '@/server/sentry';

/**
 * The keyboard's three replies to a pasted message, in the mood picked on the space bar. The route
 * writes them itself instead of queueing, because the user is watching the keyboard (same
 * exception as the onboarding AI, see AGENTS.md); nothing is saved, and the `replies-written` run
 * records each one (never the text).
 *
 * 403 `ai_consent_required` without consent (the keyboard's decision, sent with the request, or the
 * saved one, whichever is newer); 403 `mood_adult_only` for Sassy without 18+; 422 `ai_blocked`
 * when moderation stops the replies (the keyboard suggests another mood); 502 `ai_unavailable` /
 * `ai_unusable` when the AI fails (the keyboard offers to try again).
 *
 * Plan (`src/server/plan.ts`): free users get 3 replies a day (402 `quota_reached`); the user's own
 * moods need Plus (402 `plus_required`); Plus has a fair-use cap (429 `fair_use_reached`). A
 * successful call counts on the user's day (the `replies-written` run).
 *
 * Chat Memory (Plus, `memory`): the user's recent conversations from the keyboard. The answer says
 * which one the message continues and its new summary (`chat`), for the keyboard to save; the
 * server keeps none of it. On the free plan the memory is left out and the replies are written
 * without it, with `memory: "plus_required"` so the keyboard turns it off and forgets the chats.
 */
export const POST = route('/api/replies', async (request) => {
  assertAiAvailable();
  const user = await requireUser(request);
  const input = await readBody(request, repliesBody);
  assertAiConsent({ aiConsent: newestAiConsent(user.aiConsent, input.aiConsent) });
  // The user's own mood (saved, or the creator's draft): its note is moderated first. Its 18+ rules
  // come from the profile, not its face, so the Sassy gate is only for Flittry's own Sassy.
  // Sassy without 18+, when no custom mood is involved: refused before any use is reserved.
  if (!input.customMoodId && !input.customMood) assertMoodAllowed(input.mood, user.isAdult);
  // The mood and the plan are looked up at the same time (the user is waiting); a mood refusal
  // still wins over a plan refusal, as before.
  const device = deviceOf(request);
  const [voiceCheck, planCheck] = await Promise.allSettled([
    (async () => {
      const found = input.customMoodId ? await savedVoice(user.id, input.customMoodId) : input.customMood ? voiceFromDraft(input.customMood) : null;
      return found ? await withSafeNote(found, user.isAdult) : null;
    })(),
    reserveUse(user, input.customMoodId || input.customMood ? 'plus' : 'reply', device),
  ]);
  if (planCheck.status === 'rejected') {
    if (voiceCheck.status === 'rejected') throw voiceCheck.reason;
    throw planCheck.reason;
  }
  // A use is reserved from here: any refusal or failure gives it back.
  const { release } = planCheck.value;
  if (voiceCheck.status === 'rejected') {
    await release();
    throw voiceCheck.reason;
  }
  const voice = voiceCheck.value;
  if (!voice) {
    try {
      assertMoodAllowed(input.mood, user.isAdult);
    } catch (error) {
      await release();
      throw error;
    }
  }
  const { day, freeLeft, plus } = planCheck.value;
  Sentry.setUser({ id: user.id });
  // Chat Memory is Plus: on the free plan the replies are still written, without it.
  const memoryAllowed = !input.memory || plus || (await hasPlus(user.id).catch(() => false));
  const asked = memoryAllowed ? input : { ...input, memory: undefined };

  const started = Date.now();
  const record = (outcome: string, memory?: 'continued' | 'new') =>
    inngest
      .send(repliesWritten.create({ userId: user.id, mood: voice?.base ?? input.mood, custom: !!voice, again: !!input.previous?.length, outcome, ms: Date.now() - started, day, ...(device ? { device } : {}), ...(memory ? { memory } : {}) }))
      .catch((error) => Sentry.captureException(error));
  try {
    const result = await writeReplies(asked, user, { voice });
    // Recorded once the replies are on their way: the keyboard doesn't wait for the record. Only
    // whether a conversation was continued, never the memory itself.
    const memory = result.chat ? (result.chat.index >= 0 ? 'continued' : 'new') : undefined;
    await afterResponse(() => record('written', memory));
    // Only the replies: the model's read of the situation stays on the server.
    // `left`: free replies left today (free plan only), so the keyboard and the app can say so.
    // `chat`: Chat Memory's match and summary, kept by the keyboard.
    return Response.json({
      replies: result.replies,
      ...(result.meanings ? { meanings: result.meanings } : {}),
      ...(freeLeft !== null ? { left: freeLeft } : {}),
      ...(result.chat ? { chat: result.chat } : {}),
      ...(memoryAllowed ? {} : { memory: 'plus_required' }),
    });
  } catch (error) {
    // Nothing written: the use goes back.
    await release();
    await record(error instanceof ApiError ? error.code : 'error');
    throw error;
  }
});
