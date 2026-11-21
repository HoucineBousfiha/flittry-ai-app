import { getAnswers } from '@/components/onboarding/answers';
import { LANGUAGES } from '@/components/onboarding/languages';
import { getLanguage } from '@/i18n';
import { getAiConsent } from '@/lib/aiConsent';
import { attestDevice } from '@/lib/appAttest';
import { BackendError, postAi } from '@/lib/backend';
import type { Mood } from '@/lib/answerOptions';

/**
 * Flittry's AI tools in the app (the Write screen): the same server routes as the keyboard.
 * - replies to a message someone sent (`/api/replies`), and translating it (`/api/translate`);
 * - the user's own message rewritten in a mood, shortened or expanded (`/api/text-tools`).
 * Each request carries the consent decision, the gender and the language, like the keyboard's.
 */

/** Why a tool gave nothing: the server's code, simplified for the screen. */
export type ToolFailure = 'blocked' | 'adultOnly' | 'alreadyShort' | 'consent' | 'plus' | 'quota' | 'fairUse' | 'paused' | 'update' | 'failed';

export function failureOf(error: unknown): ToolFailure {
  if (!(error instanceof BackendError)) return 'failed';
  switch (error.code) {
    case 'ai_blocked':
      return 'blocked';
    case 'mood_adult_only':
      return 'adultOnly';
    case 'already_short':
      return 'alreadyShort';
    case 'ai_consent_required':
      return 'consent';
    // Flittry Plus (src/server/plan.ts): a Plus tool, the free day's replies used, Plus's daily cap.
    case 'plus_required':
      return 'plus';
    case 'quota_reached':
      return 'quota';
    case 'fair_use_reached':
      return 'fairUse';
    // The server's switches (src/server/appGate.ts): the AI paused, or this build too old.
    case 'ai_paused':
      return 'paused';
    case 'update_required':
      return 'update';
    // The server wants this iPhone verified (App Attest): do it now; Try again then works.
    case 'device_not_verified':
      attestDevice(true);
      return 'failed';
    default:
      return 'failed';
  }
}

/** The languages Translate offers: every writing language Flittry lists. */
export const TRANSLATE_TO = LANGUAGES.map((l) => l.code);
export type TranslateTo = string;

/**
 * The languages in the order the user wants them: their writing languages first (as picked), then
 * the app language, then all the others in Flittry's order.
 */
export function translateChoices(writing: string[], appLanguage: string): string[] {
  const first = [...writing, appLanguage].filter((code, i, all) => TRANSLATE_TO.includes(code) && all.indexOf(code) === i);
  return [...first, ...TRANSLATE_TO.filter((code) => !first.includes(code))];
}

function profile() {
  const a = getAnswers();
  return { aiConsent: getAiConsent(), gender: a.gender, adult: a.adult, spice: a.spice };
}

/**
 * `left`: free replies left today (free plan only). `chat`: Chat Memory's match and summary;
 * `memory: 'plus_required'`: memory was sent on the free plan and left out.
 */
export type ReplySet = { replies: string[]; meanings?: string[]; left?: number; chat?: { index: number; summary: string }; memory?: 'plus_required' };

/** Three replies to `message` in `mood`. `explainIn`: also what each one means (after Translate). */
export async function writeReplies(
  {
    message,
    mood,
    previous,
    explainIn,
    customMoodId,
    customMood,
    memory,
  }: { message: string; mood: Mood; previous?: string[]; explainIn?: TranslateTo; customMoodId?: string; customMood?: CustomMoodDraft; memory?: object },
  signal: AbortSignal,
): Promise<ReplySet> {
  const p = profile();
  return postAi<ReplySet>(
    '/api/replies',
    {
      aiConsent: p.aiConsent,
      mood,
      message,
      appLanguage: getLanguage(),
      gender: p.gender,
      ...(mood === 'sassy' && p.adult ? { spice: p.spice } : {}),
      ...(previous?.length ? { previous: previous.slice(-9) } : {}),
      ...(explainIn ? { explainIn } : {}),
      ...(customMoodId ? { customMoodId } : {}),
      ...(customMood ? { customMood } : {}),
      ...(memory ? { memory } : {}),
    },
    signal,
  );
}

/** A custom mood not saved yet (the creator's "Try your mood"), as the server reads it. */
export type CustomMoodDraft = {
  name: string;
  mascot: Mood;
  traits: string[];
  length: string;
  emojiUse: string;
  formality: string;
  instructions: string | null;
};

export type Translation = { from: string; translation: string };

export async function translateText({ text, to }: { text: string; to: TranslateTo }, signal: AbortSignal): Promise<Translation> {
  const p = profile();
  return postAi<Translation>('/api/translate', { aiConsent: p.aiConsent, text, to, gender: p.gender }, signal);
}

export type TextTool = 'rewrite' | 'shorten' | 'expand';

/** The user's own message, rewritten in `mood` (Rewrite), shorter or longer. */
export async function runTextTool(
  { action, text, mood, previous, customMoodId }: { action: TextTool; text: string; mood?: Mood; previous?: string[]; customMoodId?: string },
  signal: AbortSignal,
): Promise<string> {
  const p = profile();
  const { text: result } = await postAi<{ text: string }>(
    '/api/text-tools',
    {
      aiConsent: p.aiConsent,
      action,
      text,
      gender: p.gender,
      ...(action === 'rewrite' && mood ? { mood, ...(mood === 'sassy' && p.adult ? { spice: p.spice } : {}) } : {}),
      ...(action === 'rewrite' && customMoodId ? { customMoodId } : {}),
      ...(previous?.length ? { previous: previous.slice(-5) } : {}),
    },
    signal,
  );
  return result;
}
