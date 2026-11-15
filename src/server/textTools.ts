import { zodTextFormat } from 'openai/helpers/zod';
import { z } from 'zod';

import { GENDERS } from '../lib/answerOptions';

import { ApiError } from './http';
import { AI_MODEL, AI_REASONING, getOpenAI } from './openai';

/**
 * The keyboard's Shorten and Expand: the message the user is writing (or pasted), made shorter or
 * longer, in their own voice, language and tone. Luna, like Translate (PLAN.md → Decisions → AI model).
 *
 * Only the text and the user's gender (for grammar) go to OpenAI (`AI_SENT_FIELDS`). Nothing is
 * saved, and OpenAI is asked not to keep it either. No moderation: it's the user's own text, not
 * something Flittry made up.
 */

export const TEXT_TOOLS = ['shorten', 'expand'] as const;
export type TextTool = (typeof TEXT_TOOLS)[number];

/** The longest text the tools take. */
export const TOOL_TEXT_MAX = 2000;

const consent = z.strictObject({ given: z.boolean(), version: z.number().int().positive(), at: z.number().int().positive() }).nullable();

/** POST /api/text-tools. */
export const textToolBody = z.strictObject({
  aiConsent: consent,
  action: z.enum(TEXT_TOOLS),
  text: z.string().trim().min(1).max(TOOL_TEXT_MAX),
  /** The user's gender, so words about themself keep the right grammar. */
  gender: z.enum(GENDERS).nullable().optional(),
  /** "Try again": the versions already shown, so the new one is different. */
  previous: z.array(z.string().max(4000)).max(5).optional(),
});

export type TextToolInput = z.infer<typeof textToolBody>;

const output = z.strictObject({ text: z.string() });

const SHARED = `You edit a text message the user wrote and is about to send. You return their message, edited, ready to send as their own words.
- Same person speaking (the user, in the first person), same meaning, same tone and register (casual stays casual, slang stays slang, polite stays polite).
- Exactly the same language, dialect and script, word for word in that variety: Modern Standard Arabic stays Modern Standard Arabic (never add Darija, Egyptian or Gulf words like بزاف, اوي, وايد), Darija stays Darija, Arabizi stays Arabizi, a French and English mix stays mixed.
- Same writing habits: all lowercase stays all lowercase (no capital letters added, even at the start of a new sentence), no final period stays without one, the same kind of punctuation.
- Keep names, numbers, times, links and @mentions exactly. Keep the emojis that carry meaning.
- Grammar about the user follows their "gender" when given (French "je suis prête" for a woman, "prêt" for a man; Arabic and Darija likewise).
- Never answer the message, never comment, never add a greeting or a signature that wasn't there, no quotation marks around it.
- If "previous" is given, those versions were already shown: write a different one.
- If "script" is given, write only in that script.
Output (JSON): text: the edited message, and nothing else.`;

const PROMPTS: Record<TextTool, string> = {
  shorten: `${SHARED}

TASK: SHORTEN. Make it clearly shorter, about half the length (never more than two thirds of it), so it reads quick and natural.
- Keep every point that matters (the ask, the plan, the feeling); cut filler, repetition, hedging and over-explaining.
- It must still sound like the user, not like a telegram: no missing words that make it awkward.
- Already very short (a few words): make it as tight as it can be while keeping the meaning.`,
  expand: `${SHARED}

TASK: EXPAND. Make it longer and fuller, about one and a half to two times the length, so it says more and lands better.
- Develop what's already there: a bit more warmth, feeling, context or a natural follow-up line (a question back, a reason, a next step) that fits the message.
- Never invent facts: no new names, places, times, events or plans the user didn't mention.
- Still a text message from a real person, in their voice: not an essay, not formal (unless the original is), no lists.`,
};

/** Only exported for tests. */
export const TEXT_TOOL_PROMPTS = PROMPTS;

const ARABIC_LETTER = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
const LATIN_LETTER = /[A-Za-z\u00C0-\u024F]/;
/** Written in Latin letters only (English, French, Arabizi...): the edit must stay that way. */
const latinOnly = (text: string) => LATIN_LETTER.test(text) && !ARABIC_LETTER.test(text);

export function textToolPromptInput(input: TextToolInput) {
  return JSON.stringify({
    gender: input.gender ?? null,
    text: input.text,
    // Small models drift into Arabic letters when they recognize Darija written in Latin letters.
    ...(latinOnly(input.text) ? { script: 'Latin letters only (digits allowed, as in Arabizi), no Arabic letters' } : {}),
    ...(input.previous?.length ? { previous: input.previous } : {}),
  });
}

const unusable = (why: string) => new ApiError(502, 'ai_unusable', `The AI's answer was not usable (${why}).`);
const length = (text: string) => Array.from(text).length;

/** The edit is there, and really shorter (or longer) than the original. */
export function checkTextTool(action: TextTool, original: string, edited: string): string {
  const text = edited.trim().replace(/^["“”«»]+|["“”«»]+$/g, '').trim();
  if (!text) throw unusable('empty');
  if (latinOnly(original) && ARABIC_LETTER.test(text)) throw unusable('script');
  if (action === 'shorten' && length(text) >= length(original)) throw unusable('not shorter');
  if (action === 'expand' && (length(text) <= length(original) || length(text) > length(original) * 4 + 300)) throw unusable('length');
  return text;
}

const REQUEST = { timeout: 9000, maxRetries: 0 } as const;

async function write(input: TextToolInput): Promise<string> {
  let response;
  try {
    response = await getOpenAI().responses.parse(
      {
        model: AI_MODEL,
        reasoning: AI_REASONING,
        // Flittry never keeps what users write, and asks OpenAI not to either.
        store: false,
        instructions: PROMPTS[input.action],
        input: textToolPromptInput(input),
        max_output_tokens: 2500,
        text: { format: zodTextFormat(output, 'flittry_text_tool') },
      },
      REQUEST,
    );
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, 'ai_unavailable', 'The AI service did not answer in time.');
  }
  if (!response.output_parsed) throw unusable('empty');
  return checkTextTool(input.action, input.text, (response.output_parsed as z.infer<typeof output>).text);
}

/** Under this many characters, there's nothing left to cut (Shorten says so without the AI). */
export const SHORTEN_MIN = 25;

/** One more try when the first answer isn't shorter (or longer): small models sometimes miss. */
export async function runTextTool(input: TextToolInput): Promise<{ text: string }> {
  if (input.action === 'shorten' && length(input.text) < SHORTEN_MIN) {
    throw new ApiError(422, 'already_short', 'This message is already short.');
  }
  try {
    return { text: await write(input) };
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'ai_unusable') throw error;
  }
  return { text: await write(input) };
}
