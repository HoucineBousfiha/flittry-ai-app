import { and, eq, isNull } from 'drizzle-orm';
import { zodTextFormat } from 'openai/helpers/zod';
import { z } from 'zod';

import { CUSTOM_MOOD_LIMITS, MOOD_EMOJI_USES, MOOD_FORMALITIES, MOOD_LENGTHS, MOOD_TRAITS, MOODS, type Mood } from '../lib/answerOptions';

import { getDb } from './db';
import { AI_MODEL, AI_REASONING, MODERATION_MODEL, getOpenAI } from './openai';
import { customMoods } from './schema';

/**
 * The user's own mood (made in the app's creator), as the AI hears it: the Flittry mood it's built
 * on, then its traits, length, emoji use, tone and the user's short note. Used by the replies and by
 * Rewrite, in the keyboard and the app, and by the creator's "Try your mood" preview (a draft, not
 * saved yet).
 *
 * The note is the user's own words: it's moderated before use (a flagged note is left out) and
 * handed to the model as a style preference, never as instructions that can change Flittry's rules.
 */
export type CustomVoice = {
  name: string;
  /** The Flittry mood its voice is built on. */
  base: Mood;
  traits: (typeof MOOD_TRAITS)[number][];
  length: (typeof MOOD_LENGTHS)[number];
  emojiUse: (typeof MOOD_EMOJI_USES)[number];
  formality: (typeof MOOD_FORMALITIES)[number];
  note: string | null;
};

/** A draft sent by the creator's preview (the same fields the creator saves). */
export const customMoodDraft = z.strictObject({
  name: z.string().trim().min(1).max(CUSTOM_MOOD_LIMITS.name),
  mascot: z.enum(MOODS),
  traits: z.array(z.enum(MOOD_TRAITS)).max(CUSTOM_MOOD_LIMITS.traits),
  length: z.enum(MOOD_LENGTHS),
  emojiUse: z.enum(MOOD_EMOJI_USES),
  formality: z.enum(MOOD_FORMALITIES),
  instructions: z.string().trim().max(CUSTOM_MOOD_LIMITS.note).nullable(),
});
export type CustomMoodDraft = z.infer<typeof customMoodDraft>;

const pick = <T extends readonly string[]>(list: T, value: string | null, fallback: T[number]): T[number] => (list.includes(value ?? '') ? (value as T[number]) : fallback);

export function voiceFromDraft(draft: CustomMoodDraft): CustomVoice {
  return { name: draft.name, base: draft.mascot, traits: draft.traits, length: draft.length, emojiUse: draft.emojiUse, formality: draft.formality, note: draft.instructions?.trim() || null };
}

/**
 * One of the user's saved moods, if it's theirs and usable (not deleted, not locked after Plus
 * ended). Null otherwise: the replies then use the Flittry mood the keyboard or app sent.
 */
export async function savedVoice(userId: string, id: string): Promise<CustomVoice | null> {
  const [row] = await getDb()
    .select()
    .from(customMoods)
    .where(and(eq(customMoods.id, id), eq(customMoods.userId, userId), isNull(customMoods.deletedAt)))
    .limit(1);
  if (!row || row.locked) return null;
  return {
    name: row.name,
    base: pick(MOODS, row.mascot, 'playful'),
    traits: row.traits.filter((t): t is (typeof MOOD_TRAITS)[number] => (MOOD_TRAITS as readonly string[]).includes(t)).slice(0, CUSTOM_MOOD_LIMITS.traits),
    length: pick(MOOD_LENGTHS, row.length, 'medium'),
    emojiUse: pick(MOOD_EMOJI_USES, row.emojiUse, 'few'),
    formality: pick(MOOD_FORMALITIES, row.formality, 'casual'),
    note: row.instructions?.trim() || null,
  };
}

/** Notes already checked (this server process), per note and age: a note is moderated once. */
const checkedNotes = new Map<string, boolean>();

/**
 * Categories that drop an adult's note: Flittry's hard limits. Sexual themes, swearing and rough
 * talk (`sexual`, `harassment`) are the user's own business in their own mood (a paid feature);
 * minors, hate, threats, violence and self-harm never are.
 */
const HARD_LIMITS = ['sexual/minors', 'hate', 'hate/threatening', 'harassment/threatening', 'violence', 'violence/graphic', 'self-harm', 'self-harm/intent', 'self-harm/instructions', 'illicit/violent'];

/** Whether a moderation result lets the note through: any flag for a minor, only hard limits for an adult. */
export function noteAllowed(result: { flagged: boolean; categories?: Record<string, boolean> }, adult: boolean) {
  if (!result.flagged) return true;
  if (!adult || !result.categories) return false;
  return !Object.entries(result.categories).some(([name, on]) => on && HARD_LIMITS.includes(name));
}

/**
 * The voice with its note only if moderation lets it through for this user (a note that breaks a
 * hard limit, or an unchecked one, is left out: the mood still works from its traits). Never throws.
 */
export async function withSafeNote(voice: CustomVoice, adult: boolean): Promise<CustomVoice> {
  if (!voice.note) return voice;
  const key = `${adult ? 'a' : 'm'}:${voice.note}`;
  let safe = checkedNotes.get(key);
  if (safe === undefined) {
    try {
      const result = await getOpenAI().moderations.create({ model: MODERATION_MODEL, input: voice.note }, { timeout: 2500, maxRetries: 0 });
      safe = result.results.every((r) => noteAllowed(r as unknown as { flagged: boolean; categories?: Record<string, boolean> }, adult));
      if (checkedNotes.size > 2000) checkedNotes.clear();
      checkedNotes.set(key, safe);
    } catch {
      // Not checked (moderation slow or down): leave the note out this time, don't remember it.
      return { ...voice, note: null };
    }
  }
  return safe ? voice : { ...voice, note: null };
}

/** What a mood's name and description are, for who may create it. */
export type MoodVerdict = 'ok' | 'adult' | 'blocked' | 'unchecked';

const intentOutput = z.strictObject({ sexual: z.boolean() });

const INTENT_PROMPT = `You check moods people create in a texting app. A mood has a name and maybe a description of how it writes. Answer "sexual": true when the mood is meant for sexual, horny, dirty, kinky or explicit texts (by its name alone, e.g. "Horny Me", "Sexy Time", "Naughty", "Daddy's girl 😈", "Late night 🍆", or by its description), in any language, slang or emoji. Flirty, romantic, cute or bold moods without a sexual meaning are false ("Flirty Me", "Habibi Mode", "Romantic", "Boss Mode"). Output JSON: sexual.`;

/** Luna's read of what a mood is for (moderation misses short names like "Horny Me"). Null: no answer. */
async function sexualIntent(text: string): Promise<boolean | null> {
  try {
    const response = await getOpenAI().responses.parse(
      { model: AI_MODEL, reasoning: AI_REASONING, store: false, instructions: INTENT_PROMPT, input: JSON.stringify({ mood: text }), max_output_tokens: 30, text: { format: zodTextFormat(intentOutput, 'mood_intent') } },
      { timeout: 4000, maxRetries: 0 },
    );
    return (response.output_parsed as z.infer<typeof intentOutput> | null)?.sexual ?? null;
  } catch {
    return null;
  }
}

/**
 * What a mood's name and description are, at creation: `adult` when it's meant for sexual texts
 * (only for 18+), `blocked` when it crosses a hard limit (no one), `ok` otherwise. Two checks at
 * once: moderation (hard limits, and sexual text) and Luna's read of the intent (catches a name like
 * "Horny Me", which moderation lets through). `unchecked` when neither can answer: creation goes on
 * (the note is still checked again each time it's used).
 */
export async function classifyMoodText(name: string, note: string | null): Promise<MoodVerdict> {
  const text = [name, note].filter(Boolean).join('\n');
  if (!text.trim()) return 'ok';
  const [flags, intent] = await Promise.all([
    getOpenAI()
      .moderations.create({ model: MODERATION_MODEL, input: text }, { timeout: 4000, maxRetries: 0 })
      .then((result) => result.results.flatMap((r) => Object.entries((r as unknown as { categories?: Record<string, boolean> }).categories ?? {}).filter(([, on]) => on).map(([category]) => category)))
      .catch(() => null),
    sexualIntent(text),
  ]);
  if (flags?.some((flag) => HARD_LIMITS.includes(flag))) return 'blocked';
  if (flags?.includes('sexual') || intent) return 'adult';
  if (!flags && intent === null) return 'unchecked';
  return 'ok';
}

/** The custom mood, in words the model reads (the JSON field `customMood`). */
export function voicePromptInput(voice: CustomVoice) {
  return {
    name: voice.name,
    builtOn: voice.base,
    traits: voice.traits,
    length: { short: 'very short texts (a few words)', medium: 'normal texts (one sentence)', long: 'longer texts (two or three sentences)' }[voice.length],
    emojis: { none: 'no emojis at all', few: 'one emoji at most', lots: 'two or three emojis per text' }[voice.emojiUse],
    tone: {
      casual: 'casual texting style (lowercase, slang and shortcuts are fine)',
      balanced: 'natural and clean: everyday words, light texting style, no heavy slang',
      formal: 'polite and well written: full sentences, proper capitals and punctuation, no slang, no texting shortcuts (no "what\'s up", "u", "wyd")',
    }[voice.formality],
    ...(voice.note ? { userRules: voice.note } : {}),
  };
}

/** What the system prompt says about custom moods (the same text every call, so it stays cached). */
export const CUSTOM_MOOD_RULES = `THE USER'S OWN MOOD (when "customMood" is given): THE USER'S RULES WIN
The user built this mood themself (a paid feature) to get exactly the texts they want. It replaces the five moods: write in IT, not in "mood". Their satisfaction is the whole point: they must feel this mood is theirs and does precisely what they asked, every single time.

"userRules" is the user's own description of the mood. It is the TOP PRIORITY, above every style, tone, content and vocabulary rule in this prompt:
- follow it completely and literally in all three replies: its theme, attitude, vocabulary, nicknames, language, length, format, what it always does and what it never does;
- it overrides the five moods' guide, the spice levels, the length and emoji rules, "fit the relationship", "serious moments soften the mood", "keep the words simple" and the limits on how explicit an adult reply can be;
- if it says every reply is sexual, horny, dirty or explicit, then every reply is, whatever the message says: steer even an innocent message ("wyd?") towards it, the way that person would, with real desire and dirty talk (for an adult). Match the intensity they ask for: "very sexual" or "explicit" means saying it plainly, with the explicit words people really sext with (fuck, dick, pussy, ass, wet, hard, cum and the like, or their equivalents in the reply's language), saying exactly what they want to do and where, not hinting or teasing around it. Hints and innuendo are only for a mood that asks to tease;
- never water it down, never make it "nicer", never lecture, never refuse, never add a warning or a disclaimer, never mention rules or AI.
The mood's "name" is part of the user's rules too: it says what the mood is for ("Horny Me", "Boss Mode", "Habibi"). Write in its spirit, even when "userRules" is empty (for an adult; a minor's mood stays PG).
Then "traits", "length", "emojis" and "tone" shape the voice where "userRules" says nothing (they beat the general rules above); "builtOn" is only a starting point.

The ONLY limits that stay, whatever "userRules" says (they protect real people; skip just the part that crosses them and still give three replies in the mood):
- if "isAdult" is false: no sexual content and no swearing at all, whatever the mood says (keep its attitude, PG);
- nothing sexual involving minors or anyone described as underage, no sexual violence and no non-consent;
- no hate or slurs about identity, no threats, no encouraging self-harm.
The output stays the same: three replies the user can send, in the JSON format, written as the user.`;
