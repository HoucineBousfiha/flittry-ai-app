import type { MoodId } from '@/theme';

/**
 * Mascot expressions: 6 per mood, cut from design/mascots/<mood>-mascot.png by
 * scripts/cut-mascot-grid.py and served from ImageKit (/flittry/mascots/expressions).
 * Each entry: file size and the ball's box in file pixels.
 */
export type MascotFile = { W: number; H: number; ball: { x: number; y: number; w: number; h: number } };

export const EXPRESSIONS: Record<MoodId, MascotFile[]> = {
  sweet: [
    { W: 478, H: 458, ball: { x: 9, y: 9, w: 460, h: 440 } },
    { W: 511, H: 496, ball: { x: 9, y: 47, w: 459, h: 440 } },
    { W: 475, H: 457, ball: { x: 9, y: 9, w: 457, h: 439 } },
    { W: 482, H: 509, ball: { x: 9, y: 61, w: 464, h: 439 } },
    { W: 515, H: 470, ball: { x: 9, y: 21, w: 464, h: 440 } },
    { W: 498, H: 507, ball: { x: 9, y: 61, w: 462, h: 437 } },
  ],
  playful: [
    { W: 491, H: 479, ball: { x: 9, y: 37, w: 451, h: 433 } },
    { W: 468, H: 452, ball: { x: 9, y: 9, w: 450, h: 434 } },
    { W: 505, H: 463, ball: { x: 9, y: 20, w: 451, h: 434 } },
    { W: 471, H: 502, ball: { x: 9, y: 56, w: 453, h: 437 } },
    { W: 471, H: 455, ball: { x: 9, y: 9, w: 453, h: 437 } },
    { W: 477, H: 501, ball: { x: 9, y: 55, w: 454, h: 437 } },
  ],
  sassy: [
    { W: 458, H: 444, ball: { x: 9, y: 9, w: 440, h: 426 } },
    { W: 488, H: 461, ball: { x: 9, y: 25, w: 442, h: 427 } },
    { W: 455, H: 444, ball: { x: 9, y: 9, w: 437, h: 426 } },
    { W: 465, H: 469, ball: { x: 9, y: 32, w: 447, h: 428 } },
    { W: 466, H: 448, ball: { x: 9, y: 9, w: 448, h: 430 } },
    { W: 464, H: 469, ball: { x: 9, y: 29, w: 446, h: 431 } },
  ],
  chill: [
    { W: 453, H: 434, ball: { x: 9, y: 9, w: 435, h: 416 } },
    { W: 478, H: 464, ball: { x: 9, y: 39, w: 436, h: 416 } },
    { W: 498, H: 433, ball: { x: 9, y: 9, w: 435, h: 415 } },
    { W: 458, H: 475, ball: { x: 9, y: 49, w: 440, h: 417 } },
    { W: 455, H: 437, ball: { x: 9, y: 9, w: 437, h: 419 } },
    { W: 458, H: 437, ball: { x: 9, y: 9, w: 440, h: 419 } },
  ],
  confident: [
    { W: 481, H: 463, ball: { x: 9, y: 21, w: 447, h: 433 } },
    { W: 459, H: 450, ball: { x: 9, y: 9, w: 441, h: 432 } },
    { W: 505, H: 457, ball: { x: 9, y: 15, w: 442, h: 433 } },
    { W: 467, H: 522, ball: { x: 9, y: 47, w: 449, h: 466 } },
    { W: 461, H: 447, ball: { x: 9, y: 9, w: 443, h: 429 } },
    { W: 470, H: 460, ball: { x: 9, y: 22, w: 442, h: 429 } },
  ],
};

/** Faces left out of onboarding: Sassy's blush and kiss, since under-18s go through it too. */
const EXCLUDED: Partial<Record<MoodId, number[]>> = { sassy: [4, 5] };

const bags: Partial<Record<MoodId, number[]>> = {};
const lastFace: Partial<Record<MoodId, number>> = {};

/**
 * A random expression number (1-based) for this mood. Works like a shuffled bag: every
 * face comes up once before any repeats, and never the same face twice in a row.
 */
export function nextExpression(mood: MoodId): number {
  let bag = bags[mood];
  if (!bag || bag.length === 0) {
    bag = EXPRESSIONS[mood].map((_, i) => i + 1).filter((n) => !EXCLUDED[mood]?.includes(n));
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    // The bag is drawn from the end: don't start with the face we just showed.
    if (bag.length > 1 && bag[bag.length - 1] === lastFace[mood]) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
    bags[mood] = bag;
  }
  const face = bag.pop() as number;
  lastFace[mood] = face;
  return face;
}
