import type { Chat, Gender, Hardest, Persona, TextingStyle, Tricky } from '@/lib/answerOptions';
import type { Strings } from '@/i18n/en';
import type { MoodId } from '@/theme';

/** The onboarding answers. Screens save them as the user goes (see answers.ts). */
export type Answers = {
  name: string;
  gender: Gender | null;
  adult: boolean;
  chats: Chat[];
  hardest: Hardest[];
  tricky: Tricky | null;
  /** The overthinking slider (0–4), for those who saw it. */
  overthinking: number | null;
  style: TextingStyle;
  /** Writing languages, by code; the first is the main one. */
  languages: string[];
  /** The mascot picked on the persona screen (defaults to the persona's). */
  mood?: MoodId;
};

/** Before anything is answered. Each question must be answered to move on. */
export const EMPTY_ANSWERS: Answers = {
  name: '',
  gender: null,
  adult: false,
  chats: [],
  hardest: [],
  tricky: null,
  overthinking: null,
  style: { laugh: 'lol', emojis: true, length: 'short', vibe: 'chaotic' },
  languages: [],
};

/** The persona and its mascot follow the tricky-text answer (Sassy only for 18+). */
export function personaFor(a: Answers): { persona: Persona; mood: MoodId } {
  switch (a.tricky ?? 'overthink') {
    case 'overthink':
      return { persona: 'overthinking_romantic', mood: 'sweet' };
    case 'fast':
      return { persona: 'speedy_sender', mood: 'chill' };
    case 'ghost':
      return { persona: 'mysterious_ghost', mood: a.adult ? 'sassy' : 'chill' };
    case 'glowup':
      return { persona: 'main_character', mood: 'confident' };
  }
}

/** The user's default mascot: the one they picked, else their persona's. Never Sassy under 18. */
export function chosenMood(a: Answers): MoodId {
  return a.mood && (a.mood !== 'sassy' || a.adult) ? a.mood : personaFor(a).mood;
}

/** One insight per topic; `emoji` is the decoration image used as its icon. */
export function recapLines(a: Answers, tr: Strings): { emoji: MoodId; text: string }[] {
  const heard = tr.heard;
  const firstTwo = (names: string[]) => names.slice(0, 2).join(tr.allSet.list);
  const length = a.style.length === 'short' ? heard.short : heard.long;
  const emojis = a.style.emojis ? heard.emojiHeavy : heard.noEmojis;
  const vibe = a.style.vibe === 'chaotic' ? heard.chaotic : heard.sweet;
  return [
    { emoji: 'sweet', text: heard.chatsLine(firstTwo(a.chats.map((id) => tr.chats.chips[id]))) },
    { emoji: 'sassy', text: heard.hardestLine(firstTwo(a.hardest.map((id) => tr.hardest.tiles[id].label))) },
    { emoji: 'chill', text: heard.tricky[a.tricky ?? 'overthink'] },
    { emoji: 'confident', text: heard.styleLine(length, emojis, vibe) },
  ];
}
