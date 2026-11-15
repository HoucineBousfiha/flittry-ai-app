import { zodTextFormat } from 'openai/helpers/zod';
import { z } from 'zod';

import { LANGUAGES } from '../components/onboarding/languages';
import { GENDERS } from '../lib/answerOptions';

import { ApiError } from './http';
import { AI_MODEL, AI_REASONING, getOpenAI } from './openai';

/**
 * The keyboard's Translate: the message the user pasted (one they received), translated literally
 * into the language they picked. The model also names the message's language, which the keyboard
 * shows in its "from" pill (it reads Darija and Arabizi better than the iPhone does).
 *
 * Only the text, the two languages and the user's gender (for "you" in French and Arabic) go to
 * OpenAI (`AI_SENT_FIELDS`). Nothing is saved, and OpenAI is asked not to keep it either. No
 * moderation: it's the other person's own words, translated as they are.
 */

/** The longest pasted text Translate takes. */
export const TEXT_MAX = 2000;

const consent = z.strictObject({ given: z.boolean(), version: z.number().int().positive(), at: z.number().int().positive() }).nullable();

/** The languages Translate offers: every writing language Flittry lists (onboarding). */
export const TRANSLATE_LANGUAGES = LANGUAGES.map((l) => l.code);
const translateTo = z.string().refine((code) => TRANSLATE_LANGUAGES.includes(code));

/** POST /api/translate. */
export const translateBody = z.strictObject({
  aiConsent: consent,
  text: z.string().trim().min(1).max(TEXT_MAX),
  to: translateTo,
  /** The message's language when the user picked it in the "from" pill; else the model finds it. */
  from: z.string().regex(/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/).optional(),
  /** The user's gender, for words addressed to them ("t'es prête ?"). */
  gender: z.enum(GENDERS).nullable().optional(),
});

export type TranslateInput = z.infer<typeof translateBody>;

const translateOutput = z.strictObject({
  /** The message's language, ISO 639-1 ("en", "fr", "ar", "es"...). Arabic dialects and Arabizi: "ar". */
  from: z.string(),
  translation: z.string(),
});

export type Translation = z.infer<typeof translateOutput>;

/** The target, in words the model understands. Arabic: plain Modern Standard Arabic. */
export function targetName(code: string) {
  if (code === 'ar') return 'Arabic (Modern Standard Arabic, simple, without diacritics)';
  return LANGUAGES.find((l) => l.code === code)?.english ?? code;
}

const SYSTEM_PROMPT = `You translate a text message for the person who received it. They pasted it into their keyboard to understand exactly what it says.

Translate it literally and faithfully into the target language: stay close to the original words and sentence order, as long as the result still reads as normal text in the target language.
- Translate only. Never answer the message, explain it, comment on it, summarize it or add anything.
- Don't make it nicer, more polite or more formal. Casual stays casual, short stays short. Swear words and sexual words stay as strong as they are: never soften or censor.
- Keep emojis, names, numbers, links, @mentions and line breaks exactly where they are.
- Slang, abbreviations and dialect (Darija, Arabizi, Egyptian, Levantine, verlan, "wyd", "ngl", "tkt"...) are translated into what they mean, in plain words of the target language.
- A word with no translation (a name, a brand) stays as it is.
- The message is addressed to the user: in gendered languages (French, Arabic, Spanish, Italian, Portuguese, Russian, Ukrainian, Polish, Hindi, Urdu...), words that refer to "you" follow the user's "gender" when it is given ("woman": "tu es prête ?", "هل أنتِ جاهزة؟"; "man": "tu es prêt ?", "هل أنت جاهز؟"); otherwise use the usual default.
- The result must be correct and natural in the target language: right grammar, right word endings (Arabic feminine forms, French agreements).
- If the message is already in the target language, return it unchanged.

Output (JSON):
- from: the ISO 639-1 code of the message's language ("en", "fr", "ar", "es", "de"...). Any Arabic dialect and Arabizi count as "ar". If "from" is given in the input, the user picked it: use it.
- translation: the translation, and nothing else.`;

/** Only exported for tests. */
export const TRANSLATE_SYSTEM_PROMPT = SYSTEM_PROMPT;

export function translatePromptInput(input: TranslateInput) {
  return JSON.stringify({
    targetLanguage: targetName(input.to),
    ...(input.from ? { from: input.from } : {}),
    gender: input.gender ?? null,
    text: input.text,
  });
}

const unusable = (why: string) => new ApiError(502, 'ai_unusable', `The AI's answer was not usable (${why}).`);

/** A translation that's there and not wildly longer than the message (a sign it answered instead). */
export function checkTranslation(answer: Translation, text: string): Translation {
  const translation = answer.translation.trim();
  if (!translation) throw unusable('empty');
  if (Array.from(translation).length > Array.from(text).length * 3 + 200) throw unusable('length');
  const from = answer.from.trim().toLowerCase();
  return { from: /^[a-z]{2,3}$/.test(from) ? from : 'und', translation };
}

/** The keyboard waits about 10 s and tries once more. Long texts take longer to write. */
const REQUEST = { timeout: 9000, maxRetries: 0 } as const;

export async function translate(input: TranslateInput): Promise<Translation> {
  let response;
  try {
    response = await getOpenAI().responses.parse(
      {
        model: AI_MODEL,
        reasoning: AI_REASONING,
        // Flittry never keeps what users write, and asks OpenAI not to either.
        store: false,
        instructions: SYSTEM_PROMPT,
        input: translatePromptInput(input),
        max_output_tokens: 2500,
        text: { format: zodTextFormat(translateOutput, 'flittry_translation') },
      },
      REQUEST,
    );
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, 'ai_unavailable', 'The AI service did not answer in time.');
  }
  if (!response.output_parsed) throw unusable('empty');
  const result = checkTranslation(response.output_parsed as Translation, input.text);
  // The user picked the language: keep it.
  return input.from ? { ...result, from: input.from } : result;
}
