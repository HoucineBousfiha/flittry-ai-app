import type { Strings } from '@/i18n/en';
import type { MoodId } from '@/theme';

/**
 * Screen 13 recap: which mascot fits the user, and the lines shown, from their answers.
 * Answers are sample data until onboarding saves them; later an AI writes the lines.
 */
export type Answers = {
  name: string;
  adult: boolean;
  chats: string[];
  hardest: string[];
  tricky: 'overthink' | 'fast' | 'ghost' | 'glowup';
  style: { vibe: 'sweet' | 'chaotic'; length: 'long' | 'short'; emojis: boolean };
  /** Writing languages, by code; the first is the main one. */
  languages: string[];
  /** The mascot picked on the persona screen (defaults to the best match). */
  mood?: MoodId;
};

export const SAMPLE_ANSWERS: Answers = {
  name: 'Maya',
  adult: true,
  chats: ['crush', 'situationship', 'friends'],
  hardest: ['flirt', 'start'],
  tricky: 'ghost',
  style: { vibe: 'chaotic', length: 'short', emojis: true },
  languages: ['en', 'fr'],
};

/** The mascot that matches the answers best (Sassy only for 18+). */
export function recapMood(a: Answers): MoodId {
  const score: Record<MoodId, number> = { sweet: 0, playful: 0, sassy: 0, chill: 0, confident: 0 };
  score[{ overthink: 'sweet', fast: 'playful', ghost: 'chill', glowup: 'confident' }[a.tricky] as MoodId] += 1;
  score[a.style.vibe === 'sweet' ? 'sweet' : 'playful'] += 1;
  if (a.chats.some((c) => c === 'crush' || c === 'partner' || c === 'matches')) score.sassy += 1;
  if (a.hardest.includes('flirt')) score.sassy += 1;
  if (a.hardest.includes('confident') || a.hardest.includes('no')) score.confident += 1;
  if (a.hardest.includes('sorry')) score.sweet += 1;
  if (!a.adult) score.sassy = -1;
  const order: MoodId[] = ['sassy', 'playful', 'sweet', 'chill', 'confident'];
  return order.reduce((best, m) => (score[m] > score[best] ? m : best), order[a.adult ? 0 : 1]);
}

/** The user's default mascot: the one they picked, else the best match. */
export function chosenMood(a: Answers): MoodId {
  return a.mood ?? recapMood(a);
}

/** One insight per topic; `emoji` is the decoration image used as its icon. */
export function recapLines(a: Answers, heard: Strings['heard']): { emoji: MoodId; text: string }[] {
  const length = a.style.length === 'short' ? heard.short : heard.long;
  const emojis = a.style.emojis ? heard.emojiHeavy : heard.noEmojis;
  const vibe = a.style.vibe === 'chaotic' ? heard.chaotic : heard.sweet;
  return [
    { emoji: 'sweet', text: heard.chats },
    { emoji: 'sassy', text: heard.hardest },
    { emoji: 'chill', text: heard.tricky[a.tricky] },
    { emoji: 'confident', text: heard.styleLine(length, emojis, vibe) },
  ];
}
