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

/** Headline per mascot; **double stars** mark the words shown in bold. */
export const PERSONA: Record<MoodId, { name: string; headline: string }> = {
  sweet: { name: 'Sweet', headline: 'You’re all **heart**, with a soft spot for **your people** 💜' },
  playful: { name: 'Playful', headline: 'You’re **pure fun** with a **chaotic streak** 🤪' },
  sassy: { name: 'Sassy', headline: 'You’re a mix of **bold moves** and **quick wit** 😏' },
  chill: { name: 'Chill', headline: 'You’re a mix of **chill vibes** and **deep thoughts** 💜' },
  confident: { name: 'Confident', headline: 'You know **what you want**, and you **say it** 😎' },
};

/** One insight per topic; `emoji` is the decoration image used as its icon. */
export function recapLines(a: Answers): { emoji: MoodId; text: string }[] {
  const tricky = {
    overthink: 'You overthink every reply',
    fast: 'Sometimes you hit send too fast',
    ghost: 'Sometimes you leave people on read',
    glowup: 'Your texts just need a little glow-up',
  }[a.tricky];
  const style = [a.style.length === 'short' ? 'Short' : 'Long', a.style.emojis ? 'emoji-heavy' : 'no emojis', a.style.vibe === 'chaotic' ? 'a bit chaotic' : 'sweet'];
  return [
    { emoji: 'sweet', text: 'Your crush & besties fill your chats' },
    { emoji: 'sassy', text: 'Flirting & first texts are the hard part' },
    { emoji: 'chill', text: tricky },
    { emoji: 'confident', text: `${style[0]}, ${style[1]} & ${style[2]}` },
  ];
}
