import { zodTextFormat } from 'openai/helpers/zod';
import { z } from 'zod';

import { LANGUAGES } from '../components/onboarding/languages';
import { APP_LANGUAGE_CODES, CHATS, GENDERS, HARDEST, MOODS, TRICKY, type Mood } from '../lib/answerOptions';

import { ApiError } from './http';
import { AI_MODEL, AI_REASONING, MODERATION_MODEL, getOpenAI } from './openai';

/**
 * What Flittry writes with AI during onboarding (after the AI consent screen):
 * - the recap on "This is you, texting" (a headline and four lines) and a tagline for each persona card;
 * - the glow-up screen's rewrites of its sample texts, one per mood.
 *
 * Only the fields in `AI_SENT_FIELDS` (`src/lib/aiDisclosure.ts`) go to OpenAI: never the name (the
 * model may write `{name}`, which the phone fills in), email or ids. The system prompts never change
 * between calls, so OpenAI keeps them cached (cheaper, faster). Every answer is checked (shape,
 * length, moderation) before it reaches the app; when anything fails the app keeps its own text.
 */

const consent = z.strictObject({ given: z.boolean(), version: z.number().int().positive(), at: z.number().int().positive() }).nullable();
const languageCodes = LANGUAGES.map((l) => l.code);
const unique = (list: string[]) => new Set(list).size === list.length;
const listOf = <T extends readonly [string, ...string[]]>(options: T) => z.array(z.enum(options)).max(options.length).refine(unique);

const about = {
  appLanguage: z.enum(APP_LANGUAGE_CODES),
  gender: z.enum(GENDERS).nullable(),
  isAdult: z.boolean(),
  writingLanguages: z.array(z.string().refine((code) => languageCodes.includes(code))).max(3).refine(unique),
};

/** POST /api/onboarding/recap. `aiConsent`: the phone's decision (the profile is only saved at the end of onboarding). */
export const recapBody = z.strictObject({
  aiConsent: consent,
  ...about,
  /** Whether the user gave a name: the model may then write `{name}`. The name itself is never sent. */
  hasName: z.boolean(),
  chats: listOf(CHATS),
  hardest: listOf(HARDEST),
  tricky: z.enum(TRICKY),
  overthinking: z.number().int().min(0).max(4).nullable(),
  textingStyle: z.strictObject({
    laugh: z.enum(['haha', 'lol']),
    emojis: z.boolean(),
    length: z.enum(['long', 'short']),
    vibe: z.enum(['sweet', 'chaotic']),
  }),
});

/** POST /api/onboarding/glow-up: the screen's sample texts, in the app language. */
export const glowUpBody = z.strictObject({
  aiConsent: consent,
  ...about,
  texts: z.array(z.string().trim().min(1).max(80)).min(1).max(4),
});

export type RecapInput = z.infer<typeof recapBody>;
export type GlowUpInput = z.infer<typeof glowUpBody>;

const perMood = <T extends z.ZodType>(value: T) => z.strictObject(Object.fromEntries(MOODS.map((m) => [m, value])) as Record<Mood, T>);

const recapOutput = z.strictObject({
  headline: z.string(),
  lines: z.strictObject({ chats: z.string(), hardest: z.string(), tricky: z.string(), style: z.string() }),
  /** The persona's name, made personal (the card's big title). */
  personaTitle: z.string(),
  taglines: perMood(z.string()),
});

const glowUpOutput = z.strictObject({ rewrites: z.array(perMood(z.string())) });

export type Recap = z.infer<typeof recapOutput>;
export type GlowUp = z.infer<typeof glowUpOutput>;

/** Hard limits, a little above what the prompts ask for (the screens shrink text to fit up to here). */
export const LIMITS = { headline: 110, line: 46, personaTitle: 34, tagline: 44, rewrite: 90 } as const;

// --- What the model is told ---------------------------------------------------------------------

const LANGUAGE_NAMES = { en: 'English', fr: 'French', ar: 'Arabic' } as const;

const MOOD_VOICES = `The five Flittry moods (each has a mascot):
- sweet: soft, kind, affectionate, warm; gentle emojis like 🌸💗🥺
- playful: fun, silly, energetic, a bit chaotic; emojis like 🤪😜✨
- sassy: bold, teasing, quick-witted, a little cheeky; emojis like 😏💅
- chill: relaxed, calm, low-effort cool, no stress; emojis like 😌✌️
- confident: direct, self-assured, takes the lead; emojis like 😎🔥`;

const SHARED_RULES = `Rules for every answer:
- Write in the language named in "language" ("Arabic" means Modern Standard Arabic, light and friendly, without diacritics). Never mix in another language.
- "gender" is the user's: use the right grammatical forms for it in French and Arabic. For "nonbinary", "none" or null, use neutral wording that avoids gendered forms.
- Always kind and fun. Never mean, sexual, crude or about appearance. Never assume a romantic relationship with family or work contacts.
- If "isAdult" is false, everything stays PG: sassy is witty and teasing, never flirty innuendo.
- Never invent facts beyond the answers given.`;

const RECAP_PROMPT = `You are Flittry, a playful AI texting app with five mascot moods. At the end of onboarding the user sees "This is you, texting": a short, flattering recap of their answers. You write it.

${MOOD_VOICES}

${SHARED_RULES}

What to write (JSON):
- headline: one sentence, at most 70 characters, speaking to the user ("you"). Capture who they are as a texter, mixing two or three of their answers. Wrap the two key phrases in **double asterisks**. End with exactly one emoji. If "hasName" is true you may start with {name} followed by a comma (the app fills in the name); otherwise never write {name}.
- lines: four short facts read back to the user, each at most 34 characters, no emoji, no final period, sentence case:
  - chats: who they text, naming at most two of "chats" (e.g. "In your chats: crush & besties")
  - hardest: what they find hardest, from "hardest" (e.g. "Hardest part: flirting")
  - tricky: their texting habit, from "tricky" and "overthinking" (0 = barely, 4 = all the time)
  - style: their style, from "textingStyle" (e.g. "Short, emoji-heavy & a bit chaotic")
- personaTitle: the big title on the user's Flittry card. Start from "persona" (their texting persona) and make it theirs with one concrete detail from their answers, so they think "that's so me". 2 to 4 words, at most 26 characters, no emoji. English: "The" + title case (e.g. "The 2 AM Overthinker", "The Apologize-First Romantic", "The Lol-Then-Panic Texter"). French and Arabic: the natural equivalent, with the right gender forms.
- taglines: one line under the title on each of the five mood cards. Each one must name something specific and true from this user's answers (who they text, what's hardest for them, their habit, how they laugh or use emojis) and say it in that mood's voice, like a friend who knows them well teasing them kindly. 4 to 7 words, at most 34 characters. The card reads "<name> is <personaTitle>" above it, so write about the user in the third person without a subject pronoun (never "you", "tu", "he" or "she"): start with a verb or a noun, with the verb in the user's gender in French and Arabic. Sentence case, ends with a period, no emoji. Never a list of generic personality words like "Soft, kind, and radiant." Examples of the right feel (English, for different users): "Rewrites the text, sends 'lol'.", "Apologizes first, overthinks after.", "Crush texts? Five drafts minimum.", "Leaves you on read, cutely." The five taglines must all be different.`;

const GLOW_UP_PROMPT = `You are Flittry, a playful AI texting app. On the glow-up screen the user watches one plain text get rewritten in each of the five moods.

${MOOD_VOICES}

${SHARED_RULES}

What to write (JSON): "rewrites" has one entry per text in "texts", in the same order. Each entry rewrites that text in all five moods, as the user would send it to a friend or a crush:
- keep the meaning of the original text, in the same language;
- at most 60 characters, casual texting style, lowercase is fine;
- one or two emojis that fit the mood;
- the five versions must clearly sound different from each other.`;

const HARDEST_WORDS: Record<(typeof HARDEST)[number], string> = {
  start: 'starting a conversation',
  flirt: 'flirting',
  going: 'keeping the conversation going',
  confident: 'sounding confident',
  no: 'saying no',
  sorry: 'apologizing',
};

const TRICKY_WORDS: Record<(typeof TRICKY)[number], string> = {
  overthink: 'overthinks every reply',
  fast: 'sometimes hits send too fast',
  ghost: 'sometimes leaves people on read',
  glowup: 'feels their texts need a little glow-up',
};

/** The persona the app gives each tricky-text answer (`personaFor` in the app). */
const PERSONA_WORDS: Record<(typeof TRICKY)[number], string> = {
  overthink: 'The Overthinking Romantic',
  fast: 'The Speedy Sender',
  ghost: 'The Mysterious Ghost',
  glowup: 'The Main Character',
};

const CHAT_WORDS: Record<(typeof CHATS)[number], string> = {
  crush: 'crush',
  family: 'family',
  work: 'work',
  situationship: 'situationship',
  matches: 'new dating-app matches',
  partner: 'partner',
  groups: 'group chats',
  friends: 'best friends',
  other: 'other people',
};

const languageName = (code: string) => LANGUAGES.find((l) => l.code === code)?.english ?? code;

/** The user message for the recap: the answers, in words the model understands. No name, no ids. */
export function recapPromptInput(input: RecapInput) {
  return JSON.stringify({
    language: LANGUAGE_NAMES[input.appLanguage],
    gender: input.gender,
    isAdult: input.isAdult,
    hasName: input.hasName,
    writingLanguages: input.writingLanguages.map(languageName),
    chats: input.chats.map((c) => CHAT_WORDS[c]),
    hardest: input.hardest.map((h) => HARDEST_WORDS[h]),
    tricky: TRICKY_WORDS[input.tricky],
    persona: PERSONA_WORDS[input.tricky],
    overthinking: input.overthinking,
    textingStyle: {
      laughsWith: input.textingStyle.laugh,
      emojis: input.textingStyle.emojis ? 'lots of emojis' : 'no emojis',
      length: input.textingStyle.length === 'short' ? 'short texts' : 'long texts',
      vibe: input.textingStyle.vibe,
    },
  });
}

export function glowUpPromptInput(input: GlowUpInput) {
  return JSON.stringify({
    language: LANGUAGE_NAMES[input.appLanguage],
    gender: input.gender,
    isAdult: input.isAdult,
    texts: input.texts,
  });
}

// --- Checks on what came back ------------------------------------------------------------------

const unusable = (why: string) => new ApiError(502, 'ai_unusable', `The AI's answer was not usable (${why}).`);
const tooLong = (text: string, max: number) => Array.from(text).length > max;

/** Shape and lengths of a recap. Throws `ai_unusable` (the app then keeps its own text). */
export function checkRecap(recap: Recap, hasName: boolean): Recap {
  const { headline, lines, personaTitle, taglines } = recap;
  if (!personaTitle.trim() || tooLong(personaTitle, LIMITS.personaTitle) || personaTitle.includes('{name}')) throw unusable('persona title');
  if (new Set(Object.values(taglines).map((x) => x.trim().toLowerCase())).size !== Object.keys(taglines).length) throw unusable('same taglines');
  if (!headline.trim() || tooLong(headline, LIMITS.headline)) throw unusable('headline');
  if ((headline.match(/\*\*/g)?.length ?? 0) % 2 !== 0) throw unusable('headline bold');
  if (!hasName && headline.includes('{name}')) throw unusable('name');
  for (const line of Object.values(lines)) if (!line.trim() || tooLong(line, LIMITS.line) || line.includes('{name}')) throw unusable('line');
  for (const tagline of Object.values(taglines)) if (!tagline.trim() || tooLong(tagline, LIMITS.tagline) || tagline.includes('{name}')) throw unusable('tagline');
  return recap;
}

export function checkGlowUp(glowUp: GlowUp, count: number): GlowUp {
  if (glowUp.rewrites.length !== count) throw unusable('rewrites');
  for (const entry of glowUp.rewrites) for (const text of Object.values(entry)) if (!text.trim() || tooLong(text, LIMITS.rewrite)) throw unusable('rewrite');
  return glowUp;
}

/** Every text the app would show, run through OpenAI's moderation. One flag and nothing is shown. */
async function assertSafe(texts: string[], timeout: number) {
  let flagged: boolean;
  try {
    const result = await getOpenAI().moderations.create({ model: MODERATION_MODEL, input: texts }, { timeout, maxRetries: 0 });
    flagged = result.results.some((r) => r.flagged);
  } catch {
    throw new ApiError(502, 'ai_unavailable', 'The moderation check did not answer in time.');
  }
  if (flagged) throw unusable('moderation');
}

// --- Calls -------------------------------------------------------------------------------------

/**
 * Measured 2026-11-15: about 3 to 4.2 s for writing + moderation (Arabic is the slowest). The recap
 * screen waits up to 5 s; a later answer still fills in the persona cards, so the server gives it
 * longer. No retries.
 */
const RECAP_REQUEST = { timeout: 7000, maxRetries: 0 } as const;
const RECAP_MODERATION_MS = 2000;
/** The glow-up screen shows its own rewrites meanwhile: a little more time is fine. */
const GLOW_UP_REQUEST = { timeout: 8000, maxRetries: 0 } as const;
const GLOW_UP_MODERATION_MS = 3000;

async function ask<T extends z.ZodType>(system: string, user: string, schema: T, name: string, maxTokens: number, options: { timeout: number; maxRetries: number }): Promise<z.infer<T>> {
  let response;
  try {
    response = await getOpenAI().responses.parse(
      {
        model: AI_MODEL,
        reasoning: AI_REASONING,
        // Flittry never keeps what users write, and asks OpenAI not to either.
        store: false,
        instructions: system,
        input: user,
        max_output_tokens: maxTokens,
        text: { format: zodTextFormat(schema, name) },
      },
      options,
    );
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, 'ai_unavailable', 'The AI service did not answer in time.');
  }
  if (!response.output_parsed) throw unusable('empty');
  return response.output_parsed as z.infer<T>;
}

export async function writeRecap(input: RecapInput): Promise<Recap> {
  const recap = checkRecap(await ask(RECAP_PROMPT, recapPromptInput(input), recapOutput, 'flittry_recap', 600, RECAP_REQUEST), input.hasName);
  await assertSafe([recap.headline.replaceAll('{name}', 'you'), ...Object.values(recap.lines), recap.personaTitle, ...Object.values(recap.taglines)], RECAP_MODERATION_MS);
  return recap;
}

export async function writeGlowUp(input: GlowUpInput): Promise<GlowUp> {
  const glowUp = checkGlowUp(await ask(GLOW_UP_PROMPT, glowUpPromptInput(input), glowUpOutput, 'flittry_glow_up', 900, GLOW_UP_REQUEST), input.texts.length);
  await assertSafe(glowUp.rewrites.flatMap((entry) => Object.values(entry)), GLOW_UP_MODERATION_MS);
  return glowUp;
}
