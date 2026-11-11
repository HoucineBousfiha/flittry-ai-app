import type { Mood, MoodEmojiUse, MoodFormality, MoodLength, MoodTrait } from './answerOptions';
import { FACE_DATA } from './moodFaces.data';

/**
 * The custom-mood faces: 96 mascots (design/mascots/perso-mascots), each with
 *  - a mood: one of Flittry's 5 voices, the collection it's shown in and the voice it gives the mood;
 *  - a feeling: what the face shows, to match it to what the user is making;
 *  - its color, measured from the art.
 *
 * `suggestFaces` picks the face for a new mood from what the user entered (name, traits, length,
 * emojis, tone): it finds the mood those point to, then ranks that collection by matching feeling
 * and by a color the user doesn't have yet, so every new mood looks different. Pure and instant
 * (96 faces), shared by the app and the backend (which checks a saved face exists and fits its mood).
 * Images: ImageKit `/flittry/faces/<id>.png` (`faceUri` in imagekit.ts).
 */

export const FEELINGS = [
  'laughing', 'happy', 'cheeky', 'shocked', 'starstruck', 'dizzy', 'curious',
  'love', 'kiss', 'heart-eyes', 'shy', 'blush', 'sad', 'crying', 'worried', 'nervous',
  'smirk', 'sly', 'flirty', 'smug', 'angry', 'grumpy', 'devil',
  'sleepy', 'angel', 'calm', 'blossom', 'music', 'cozy',
  'cool', 'smart', 'royal', 'thinking', 'proud', 'cowboy', 'fancy',
] as const;
export type Feeling = (typeof FEELINGS)[number];

export type FaceData = { id: string; mood: Mood; feeling: Feeling; color: string; hue: number; sat: number; light: number };

export const FACES: readonly FaceData[] = FACE_DATA;
const BY_ID = new Map(FACES.map((f) => [f.id, f]));
export const getFace = (id: string | null | undefined) => (id ? BY_ID.get(id) : undefined);
export const isFaceId = (id: string) => BY_ID.has(id);

const MOODS: readonly Mood[] = ['sweet', 'playful', 'sassy', 'chill', 'confident'];
/** Each collection, in the order shown. */
export const FACES_BY_MOOD: Record<Mood, readonly FaceData[]> = Object.fromEntries(MOODS.map((m) => [m, FACES.filter((f) => f.mood === m)])) as Record<Mood, FaceData[]>;

/** What the user has entered so far in the creator. */
export type MoodSignals = {
  name: string;
  traits: readonly MoodTrait[];
  length?: MoodLength;
  emojiUse?: MoodEmojiUse;
  formality?: MoodFormality;
};

type Weights = Partial<Record<Mood, number>>;

/** How each trait leans: which voices it fits, and which faces show it. */
const TRAIT_SIGNAL: Record<MoodTrait, { moods: Weights; feelings: Feeling[] }> = {
  flirty: { moods: { sassy: 2, sweet: 1, playful: 1 }, feelings: ['flirty', 'kiss', 'smirk'] },
  funny: { moods: { playful: 3 }, feelings: ['laughing', 'cheeky', 'happy'] },
  sweet: { moods: { sweet: 3 }, feelings: ['love', 'blush', 'shy'] },
  witty: { moods: { sassy: 1.5, confident: 1, playful: 0.5 }, feelings: ['smirk', 'sly', 'smart'] },
  bold: { moods: { confident: 2, sassy: 1.5 }, feelings: ['cool', 'royal', 'cowboy'] },
  calm: { moods: { chill: 3 }, feelings: ['calm', 'sleepy', 'angel', 'blossom'] },
  caring: { moods: { sweet: 2.5, chill: 0.5 }, feelings: ['love', 'shy', 'angel'] },
  direct: { moods: { confident: 3 }, feelings: ['cool', 'smart', 'proud'] },
  sarcastic: { moods: { sassy: 3 }, feelings: ['smirk', 'smug', 'sly', 'grumpy'] },
  romantic: { moods: { sweet: 3 }, feelings: ['heart-eyes', 'love', 'kiss'] },
  chaotic: { moods: { playful: 2.5, sassy: 0.5 }, feelings: ['dizzy', 'shocked', 'cheeky', 'starstruck'] },
  polite: { moods: { confident: 1.5, chill: 1, sweet: 0.5 }, feelings: ['angel', 'smart', 'blush'] },
};

/**
 * Words in the mood's name (English, French, Arabic, Arabizi; accents ignored) and what they point
 * to. A word matches at the start of any word of the name ("work" in "Work me", "travail" in "au travail").
 */
const NAME_SIGNALS: { words: string[]; moods: Weights; feelings: Feeling[] }[] = [
  { words: ['love', 'lover', 'crush', 'babe', 'baby', 'bae', 'honey', 'heart', 'romance', 'romantic', 'date', 'amour', 'coeur', 'cheri', 'bisou', 'حب', 'حبيب', 'قلب', 'عشق', 'habibi', 'hobb'], moods: { sweet: 3 }, feelings: ['love', 'kiss', 'heart-eyes'] },
  { words: ['flirt', 'charm', 'seduc', 'tease', 'spicy', 'drague', 'charmeu', 'غزل', 'دلع'], moods: { sassy: 2, sweet: 1 }, feelings: ['flirty', 'kiss', 'smirk'] },
  { words: ['work', 'office', 'boss', 'pro', 'business', 'job', 'client', 'meeting', 'email', 'travail', 'bureau', 'boulot', 'reunion', 'عمل', 'شغل', 'مدير', 'khedma'], moods: { confident: 3 }, feelings: ['smart', 'cool', 'thinking'] },
  { words: ['night', 'sleep', 'late', 'dream', 'bed', 'nuit', 'dodo', 'reve', 'ليل', 'نوم', 'lil'], moods: { chill: 3 }, feelings: ['sleepy', 'angel', 'calm'] },
  { words: ['chill', 'calm', 'zen', 'relax', 'peace', 'soft', 'cool', 'tranquil', 'هادئ', 'رايق', 'hadi'], moods: { chill: 2, confident: 0.5 }, feelings: ['calm', 'cool', 'blossom'] },
  { words: ['fun', 'party', 'bestie', 'best', 'friend', 'crazy', 'lol', 'haha', 'joke', 'silly', 'fou', 'folle', 'pote', 'fete', 'delire', 'ضحك', 'صاحب', 'صديق', 'sahbi'], moods: { playful: 3 }, feelings: ['laughing', 'cheeky', 'happy'] },
  { words: ['savage', 'sassy', 'diva', 'attitude', 'petty', 'salty', 'shade', 'sarcas', 'cash', 'clash', 'ساخر'], moods: { sassy: 3 }, feelings: ['smirk', 'sly', 'smug'] },
  { words: ['angry', 'mad', 'rage', 'furious', 'annoyed', 'colere', 'enerve', 'عصبي', 'غاضب', 'zaafan'], moods: { sassy: 2 }, feelings: ['angry', 'grumpy'] },
  { words: ['sad', 'cry', 'miss', 'sorry', 'hurt', 'triste', 'pardon', 'desole', 'حزين', 'آسف', 'سامح'], moods: { sweet: 2 }, feelings: ['sad', 'crying', 'worried'] },
  { words: ['smart', 'genius', 'nerd', 'study', 'school', 'exam', 'prof', 'intello', 'ecole', 'ذكي', 'دراسة'], moods: { confident: 2 }, feelings: ['smart', 'thinking', 'fancy'] },
  { words: ['shy', 'cute', 'soft', 'gentle', 'mignon', 'doux', 'timide', 'لطيف', 'خجول'], moods: { sweet: 2 }, feelings: ['shy', 'blush'] },
  { words: ['music', 'song', 'vibe', 'musique', 'موسيقى'], moods: { chill: 1 }, feelings: ['music'] },
  { words: ['coffee', 'morning', 'cafe', 'matin', 'قهوة', 'صباح'], moods: { chill: 1 }, feelings: ['cozy'] },
  { words: ['devil', 'evil', 'naughty', 'diable', 'coquin', 'شيطان'], moods: { sassy: 2 }, feelings: ['devil'] },
  { words: ['king', 'queen', 'royal', 'princess', 'prince', 'reine', 'roi', 'ملك', 'ملكة', 'أمير'], moods: { confident: 2 }, feelings: ['royal'] },
  { words: ['cowboy', 'wild', 'western'], moods: { confident: 1 }, feelings: ['cowboy'] },
  { words: ['wow', 'omg', 'drama', 'shock', 'oups', 'oops'], moods: { playful: 1 }, feelings: ['shocked', 'starstruck'] },
];

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[ً-ْ]/g, ''); // Arabic short vowels

/** Arabic "the" and the letters that attach before it (و ب ف ك ل). */
const ARABIC_ARTICLE = /^(وال|بال|فال|كال|لل|ال)/;

/** The words of a name, for matching; an Arabic word also counts without its article ("الليل" → "ليل"). */
const wordsOf = (name: string) =>
  normalize(name)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .flatMap((w) => (ARABIC_ARTICLE.test(w) && w.length > 3 ? [w, w.replace(ARABIC_ARTICLE, '')] : [w]));

/** What the entered values point to: a score per mood, and a boost per feeling. */
export function readSignals(signals: MoodSignals) {
  const moods: Record<Mood, number> = { sweet: 0, playful: 0, sassy: 0, chill: 0, confident: 0 };
  const feelings = new Map<Feeling, number>();
  const add = (weights: Weights, boost: Feeling[], strength = 1) => {
    for (const [m, w] of Object.entries(weights) as [Mood, number][]) moods[m] += w * strength;
    boost.forEach((f, i) => feelings.set(f, (feelings.get(f) ?? 0) + strength * (1 - i * 0.15)));
  };
  for (const trait of signals.traits) add(TRAIT_SIGNAL[trait].moods, TRAIT_SIGNAL[trait].feelings);
  const words = wordsOf(signals.name);
  for (const signal of NAME_SIGNALS) {
    if (signal.words.some((w) => words.some((word) => word.startsWith(normalize(w))))) add(signal.moods, signal.feelings, 1.2);
  }
  if (signals.emojiUse === 'lots') add({ playful: 1, sweet: 0.5 }, ['laughing', 'heart-eyes'], 0.5);
  if (signals.emojiUse === 'none') add({ confident: 1, chill: 0.5 }, ['cool'], 0.5);
  if (signals.formality === 'formal') add({ confident: 2 }, ['smart', 'fancy'], 0.6);
  if (signals.formality === 'casual') add({ playful: 0.5, chill: 0.5 }, [], 1);
  if (signals.length === 'long') add({ sweet: 0.5, confident: 0.5 }, [], 1);
  if (signals.length === 'short') add({ chill: 0.5, sassy: 0.3 }, [], 1);
  return { moods, feelings };
}

/** RGB distance between two #RRGGBB colors, 0 (same) to 1 (black vs white). */
function colorDistance(a: string, b: string) {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [x, y] = [rgb(a), rgb(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) / 441.7;
}

/** A small repeatable number in [0, 1) from a seed and a face, so suggestions vary between sessions. */
function jitter(seed: number, id: string) {
  let h = seed | 0;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 2654435761);
  return ((h >>> 0) % 1000) / 1000;
}

export type Suggestion = {
  /** The mood the entered values point to (its collection is shown first). */
  mood: Mood;
  /** Every mood, best match first (Sassy left out under 18). */
  moods: Mood[];
  /** The suggested face: the best of `ranked`. */
  face: FaceData;
  /** The detected mood's faces, best first: "Another face" walks down this list. */
  ranked: FaceData[];
};

/**
 * Picks the face for a new mood.
 * - `used`: faces of the user's other moods: avoided, and their colors kept away from.
 * - `adult`: Sassy faces only for confirmed adults.
 * - `fallback`: the mood to use when nothing points anywhere yet (the user's default mood).
 * - `seed`: varies the order between two otherwise equal faces (one per creator session).
 */
export function suggestFaces({ signals, used = [], adult, fallback = 'playful', seed = 0 }: { signals: MoodSignals; used?: readonly string[]; adult: boolean; fallback?: Mood; seed?: number }): Suggestion {
  const { moods: scores, feelings } = readSignals(signals);
  const allowed = MOODS.filter((m) => adult || m !== 'sassy');
  const safeFallback = allowed.includes(fallback) ? fallback : 'playful';
  const moods = [...allowed].sort((a, b) => scores[b] - scores[a] || (a === safeFallback ? -1 : b === safeFallback ? 1 : 0));
  const mood = scores[moods[0]] > 0 ? moods[0] : safeFallback;
  if (mood !== moods[0]) {
    moods.splice(moods.indexOf(mood), 1);
    moods.unshift(mood);
  }
  return { mood, moods, ...rankCollection(mood, { feelings, used, seed }) };
}

/** A collection's faces, best first, for the given signals (also used when the user picks a collection). */
export function rankCollection(mood: Mood, { feelings, used = [], seed = 0 }: { feelings: Map<Feeling, number>; used?: readonly string[]; seed?: number }) {
  const usedColors = used.map((id) => BY_ID.get(id)?.color).filter((c): c is string => !!c);
  const usedIds = new Set(used);
  const score = (face: FaceData) => {
    const feeling = feelings.get(face.feeling) ?? 0;
    // Away from the colors the user already has (0.5 when they have none: no preference).
    const color = usedColors.length ? Math.min(...usedColors.map((c) => colorDistance(face.color, c))) : 0.5;
    return feeling * 1.0 + color * 2.0 + jitter(seed, face.id) * 0.35 - (usedIds.has(face.id) ? 5 : 0);
  };
  const ranked = [...FACES_BY_MOOD[mood]].sort((a, b) => score(b) - score(a));
  return { face: ranked[0], ranked };
}
