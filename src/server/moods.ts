import { z } from 'zod';

import { CUSTOM_MOOD_LIMITS, MOOD_EMOJI_USES, MOOD_FORMALITIES, MOOD_LENGTHS, MOOD_TRAITS, MOODS } from '../lib/answerOptions';
import { getFace, isFaceId } from '../lib/moodFaces';
import { ApiError } from './http';
import type { customMoods } from './schema';

/** A custom mood as the app sends it (create and edit alike: the id comes from the app). */
export const customMoodBody = z.strictObject({
  id: z.uuid(),
  name: z.string().trim().min(1).max(CUSTOM_MOOD_LIMITS.name),
  mascot: z.enum(MOODS),
  /** One of the 96 faces, from the mascot's collection. */
  face: z.string().refine(isFaceId, 'Unknown face'),
  traits: z
    .array(z.enum(MOOD_TRAITS))
    .max(CUSTOM_MOOD_LIMITS.traits)
    .refine((list) => new Set(list).size === list.length, 'No repeats'),
  length: z.enum(MOOD_LENGTHS),
  emojiUse: z.enum(MOOD_EMOJI_USES),
  formality: z.enum(MOOD_FORMALITIES),
  instructions: z.string().trim().max(CUSTOM_MOOD_LIMITS.note).nullable(),
});
export type CustomMoodInput = z.output<typeof customMoodBody>;

/** Sassy is for confirmed adults only, like everywhere else; a face belongs to its mood's collection. */
export function assertMoodAllowed(mood: Pick<CustomMoodInput, 'mascot' | 'face'>, user: { isAdult: boolean }) {
  if (mood.mascot === 'sassy' && !user.isAdult) throw new ApiError(403, 'adult_only', 'Sassy needs the 18+ confirmation.');
  if (getFace(mood.face)?.mood !== mood.mascot) throw new ApiError(400, 'face_mismatch', 'This face belongs to another mood.');
}

type Row = typeof customMoods.$inferSelect;

/** What the app receives. */
export function publicCustomMood(row: Row) {
  return {
    id: row.id,
    name: row.name,
    mascot: row.mascot,
    face: row.face,
    traits: row.traits,
    length: row.length,
    emojiUse: row.emojiUse,
    formality: row.formality,
    instructions: row.instructions,
    locked: row.locked,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
