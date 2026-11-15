import { zodTextFormat } from 'openai/helpers/zod';
import { z } from 'zod';

import { GENDERS, MOODS, SPICE_LEVELS } from '../lib/answerOptions';

import { ApiError } from './http';
import { AI_MODEL, AI_REASONING, REPLIES_MODEL, getOpenAI } from './openai';
import { CUSTOM_MOOD_RULES, voicePromptInput, type CustomVoice } from './customMoodVoice';
import { assertSafe, isRefusal, MOODS_GUIDE, VOICE } from './replies';

/**
 * The keyboard's Shorten and Expand: the message the user is writing (or pasted), made shorter or
 * longer, in their own voice, language and tone. Luna, like Translate (PLAN.md → Decisions → AI model).
 *
 * Only the text and the user's gender (for grammar) go to OpenAI (`AI_SENT_FIELDS`). Nothing is
 * saved, and OpenAI is asked not to keep it either. No moderation: it's the user's own text, not
 * something Flittry made up.
 */

export const TEXT_TOOLS = ['shorten', 'expand', 'rewrite'] as const;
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
  /** Rewrite: the mood to say it in (the space bar's), and Sassy's spice. */
  mood: z.enum(MOODS).optional(),
  spice: z.enum(SPICE_LEVELS).optional(),
  /** Rewrite in one of the user's own moods (saved in their account). */
  customMoodId: z.uuid().optional(),
}).refine((body) => body.action !== 'rewrite' || body.mood !== undefined, { path: ['mood'] });

/** The body, plus what the server knows: whether the user is an adult, and their own mood (Rewrite). */
export type TextToolInput = z.infer<typeof textToolBody> & { isAdult?: boolean; voice?: CustomVoice | null };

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

/**
 * Rewrite: the user's own message, said in a mood. The replies' voice and mood guide, so Sassy
 * sounds the same in Rewrite as in the replies.
 */
const REWRITE_PROMPT = `You are Flittry, the texting sidekick inside a phone keyboard. The user typed a message they're about to send and picked a mood: you rewrite THEIR message in that mood. It's still their message, from them, to the same person, saying the same thing: only the way it's said changes.

${VOICE}

${MOODS_GUIDE}

THE TASK: REWRITE IN THE MOOD
- Keep the meaning, the intent and every fact (names, places, times, plans, numbers, links). Never answer the message, never add a new question or plan that changes what it says, never invent facts.
- Say it fully in the mood ("mood"): someone reading it must guess the mood at once. The examples above are replies to messages; here you transform the user's own words with the same voice.
- Same language, dialect and script as the original (Modern Standard Arabic stays Modern Standard Arabic, Darija stays Darija, Arabizi stays in Latin letters: use the script named in "script" when given). Never mix two dialects.
- Grammar about the user follows their "gender" ("nonbinary" or null: avoid gendered forms about themself).
- Make a visible difference: it must read clearly different from the original, with new wording and the mood's own moves and emojis, never the same text with one word swapped. Even Chill and Confident change it: Chill makes it relaxed and low-key ("no rush", "all good", lowercase, few words), Confident makes it direct and decisive.
- Spell every word correctly (accents included): the user sends it as it is.
- Length close to the original (a little shorter or longer is fine). A text message, not a speech.

The same message rewritten in each mood (English examples of the right feel; in other languages write the natural local equivalent):
"sorry i'm late, i'll be there in 10 min"
- sweet: "so sorry for being late 🥺 there in 10, promise"
- playful: "traffic is officially my nemesis 😭 eta 10 min"
- sassy: "fashionably late, as always 💅 10 min"
- chill: "running a bit behind, there in 10, no rush 😌"
- confident: "Running 10 minutes behind. See you soon."
"thanks for the gift, i loved it"
- sweet: "thank u so much for the gift 🥺 i love it sm"
- playful: "the gift?? obsessed. might frame it 😭"
- sassy: "ok the gift? u clearly know my taste 😏"
- chill: "thanks for the gift, really dig it 😌"
- confident: "Thank you for the gift. You nailed it."
- If "isAdult" is false: no swearing, no sexual hints. Adults: swearing only if the original swears or the mood and spice call for it. Sassy follows "spice" ("teasing": cheeky, light words; "bold": savage, can swear; "fire": no filter, filthy-minded, still never graphic). Never slurs, hate or threats.
- If "previous" is given, those versions were already shown: write a different one.
Output (JSON): text: their message rewritten, and nothing else.

${CUSTOM_MOOD_RULES}`;

const PROMPTS: Record<TextTool, string> = {
  rewrite: REWRITE_PROMPT,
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
    ...(input.action === 'rewrite'
      ? {
          mood: input.voice?.base ?? input.mood,
          ...(input.voice ? { customMood: voicePromptInput(input.voice) } : {}),
          isAdult: input.isAdult ?? false,
          ...((input.voice?.base ?? input.mood) === 'sassy' && input.isAdult ? { spice: input.spice ?? 'teasing' } : {}),
        }
      : {}),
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
  if (isRefusal(text)) throw unusable('refusal');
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
        // Rewrite writes in a mood, like the replies: same model. Shorten and Expand: Luna.
        model: input.action === 'rewrite' ? REPLIES_MODEL : AI_MODEL,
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
  const attempt = async (shown: string[]) => {
    const text = await write({ ...input, previous: [...(input.previous ?? []), ...shown] });
    // Rewrite makes new wording in a mood (Sassy can swear): moderated like the replies.
    if (input.action === 'rewrite') await assertSafe([text], input.isAdult ?? false).catch((error) => {
      throw Object.assign(error, { blockedText: text });
    });
    return { text };
  };
  try {
    return await attempt([]);
  } catch (error) {
    const retry = error instanceof ApiError && (error.code === 'ai_unusable' || error.code === 'ai_blocked');
    if (!retry) throw error;
    const blocked = (error as ApiError & { blockedText?: string }).blockedText;
    return attempt(blocked ? [blocked] : []);
  }
}
