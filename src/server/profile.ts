import { z } from 'zod';

import { LANGUAGES } from '../components/onboarding/languages';
import { APP_LANGUAGE_CODES, CHATS, GENDERS, HARDEST, MOODS, PERSONAS, SPICE_LEVELS, TRICKY } from '../lib/answerOptions';

import { isAiConsentValid, type AiConsentRecord } from '../lib/aiDisclosure';

import { ApiError } from './http';
import type { users } from './schema';

const LANGUAGE_CODES = LANGUAGES.map((l) => l.code);

function isTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const noRepeats = (list: string[]) => new Set(list).size === list.length;

const fields = {
  name: z.string().trim().min(1).max(32).nullable(),
  gender: z.enum(GENDERS).nullable(),
  isAdult: z.boolean(),
  appLanguage: z.enum(APP_LANGUAGE_CODES),
  writingLanguages: z
    .array(z.string().refine((code) => LANGUAGE_CODES.includes(code)))
    .max(3)
    .refine(noRepeats),
  defaultMood: z.enum(MOODS).nullable(),
  persona: z.enum(PERSONAS).nullable(),
  textingStyle: z
    .strictObject({
      laugh: z.enum(['haha', 'lol']),
      emojis: z.boolean(),
      length: z.enum(['long', 'short']),
      vibe: z.enum(['sweet', 'chaotic']),
    })
    .nullable(),
  spiceLevel: z.enum(SPICE_LEVELS),
  timeZone: z.string().refine(isTimeZone).nullable(),
  /** The AI consent decision (null: never asked). */
  aiConsent: z
    .strictObject({ given: z.boolean(), version: z.number().int().positive(), at: z.number().int().positive() })
    .nullable(),
};

const list = <T extends readonly [string, ...string[]]>(options: T) => z.array(z.enum(options)).max(options.length).refine(noRepeats);

/** PATCH /api/profile: any of the fields, and at least one. */
export const profilePatch = z
  .strictObject(fields)
  .partial()
  .refine((patch) => Object.keys(patch).length > 0);

/** PUT /api/onboarding. */
export const onboardingBody = z.strictObject({
  profile: z.strictObject(fields).partial({ spiceLevel: true, aiConsent: true }),
  answers: z.strictObject({
    chats: list(CHATS),
    hardest: list(HARDEST),
    tricky: z.enum(TRICKY),
    overthinking: z.number().int().min(0).max(4).nullable(),
  }),
});

type User = typeof users.$inferSelect;

/** Sassy and anything above teasing are for confirmed adults only. Checked on the final values. */
export function assertAdultRules(profile: Pick<User, 'isAdult' | 'defaultMood' | 'spiceLevel'>) {
  if (profile.isAdult) return;
  if (profile.defaultMood === 'sassy' || profile.spiceLevel !== 'teasing') {
    throw new ApiError(403, 'adult_only', 'This setting needs the 18+ confirmation.');
  }
}

/**
 * The decision to keep: the newest one. A save without a decision (a phone that was never asked)
 * never erases one made elsewhere, and an older one never undoes a newer one.
 */
export function newerAiConsent(saved: AiConsentRecord | null, incoming: AiConsentRecord | null | undefined): AiConsentRecord | null {
  if (incoming === undefined || incoming === null) return saved;
  return saved && saved.at >= incoming.at ? saved : incoming;
}

/**
 * Every AI request (replies, rewrite, translate, custom mood previews) checks this first: nothing
 * is sent to the AI provider unless the user agreed to the current disclosure.
 */
export function assertAiConsent(user: Pick<User, 'aiConsent'>) {
  if (!isAiConsentValid(user.aiConsent)) {
    throw new ApiError(403, 'ai_consent_required', 'The user has not agreed to send their message to the AI provider.');
  }
}

/** What the app receives: never the token hash. */
export function publicProfile(user: User) {
  return {
    id: user.id,
    name: user.name,
    gender: user.gender,
    isAdult: user.isAdult,
    appLanguage: user.appLanguage,
    writingLanguages: user.writingLanguages,
    defaultMood: user.defaultMood,
    persona: user.persona,
    textingStyle: user.textingStyle,
    spiceLevel: user.spiceLevel,
    timeZone: user.timeZone,
    aiConsent: user.aiConsent,
  };
}
