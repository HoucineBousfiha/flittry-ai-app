import type { Mood, MoodEmojiUse, MoodFormality, MoodLength, MoodTrait } from './answerOptions';
import { FACE_DATA } from './moodFaces.data';

/**
 * The custom-mood faces: 96 mascots (design/mascots/perso-mascots), each with
 *  - a mood tag: which of Flittry's 5 voices it's closest to (internal: ranking, and later the AI's base voice);
 *  - a feeling: what the face shows, to match it to what the user is making;
 *  - its color, measured from the art.
 *
 * `suggestFaces` picks the face for a new mood from what the user entered (name, traits, length,
 * emojis, tone), ranking all 96 by matching feeling, by the lean of their tag, and by a color the
 * user doesn't have yet, so every new mood looks different. Faces are free (no collections shown,
 * none locked): a custom mood is the user's own. Pure and instant, shared by the app and the backend
 * (which checks a saved face exists and records its tag as the mood's base voice for the AI).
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
/** The faces by tag (tests and tools). */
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
  /** What the entered values lean towards (internal: helps the ranking, never shown to the user). */
  mood: Mood;
  /** The suggested face: the best of `ranked`. */
  face: FaceData;
  /** All 96 faces, best match first: "Another face" walks down this list, and the picker shows it. */
  ranked: FaceData[];
};

/**
 * Picks the face for a new mood. Faces are free: any of the 96 can be suggested or chosen; a custom
 * mood is the user's own, not tied to a Flittry mood. Each face's mood tag only helps the ranking.
 *
 * A face scores for: its feeling matching what was entered, its tag leaning the same way, and a
 * color far from the user's other moods (a face already used goes to the end).
 * - `used`: faces of the user's other moods.
 * - `fallback`: the lean to use when nothing was entered that points anywhere (the user's default mood).
 * - `seed`: varies the order between otherwise equal faces (one per creator session).
 */
export function suggestFaces({ signals, used = [], fallback = 'playful', seed = 0 }: { signals: MoodSignals; used?: readonly string[]; fallback?: Mood; seed?: number }): Suggestion {
  const { moods: scores, feelings } = readSignals(signals);
  const best = Math.max(...MOODS.map((m) => scores[m]));
  const mood = best > 0 ? MOODS.reduce((a, b) => (scores[b] > scores[a] ? b : a)) : fallback;
  const lean = (m: Mood) => (best > 0 ? scores[m] / best : m === fallback ? 0.4 : 0);
  const usedColors = used.map((id) => BY_ID.get(id)?.color).filter((c): c is string => !!c);
  const usedIds = new Set(used);
  const score = (face: FaceData) => {
    const feeling = feelings.get(face.feeling) ?? 0;
    // Away from the colors the user already has (0.5 when they have none: no preference).
    const color = usedColors.length ? Math.min(...usedColors.map((c) => colorDistance(face.color, c))) : 0.5;
    return feeling * 1.0 + lean(face.mood) * 1.2 + color * 2.0 + jitter(seed, face.id) * 0.35 - (usedIds.has(face.id) ? 5 : 0);
  };
  return { mood, ...diversify(FACES.map((face) => ({ face, score: score(face) }))) };
}

/**
 * Best first, but varied: each next face must also differ from the last few already placed (in
 * color and in kind), so "Another face" brings something new each time instead of near-twins.
 */
function diversify(scored: { face: FaceData; score: number }[]) {
  const remaining = [...scored];
  const ranked: FaceData[] = [];
  const likeness = (a: FaceData, b: FaceData) => (a.mood === b.mood ? 0.45 : 0) + (a.feeling === b.feeling ? 0.35 : 0) + (1 - colorDistance(a.color, b.color)) * 0.6;
  while (remaining.length) {
    const recent = ranked.slice(-4);
    let at = 0;
    let top = -Infinity;
    remaining.forEach((c, i) => {
      const value = c.score - (recent.length ? Math.max(...recent.map((r) => likeness(c.face, r))) * 0.9 : 0);
      if (value > top) [top, at] = [value, i];
    });
    ranked.push(remaining.splice(at, 1)[0].face);
  }
  return { face: ranked[0], ranked };
}
