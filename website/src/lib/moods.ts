export type MoodId = 'sweet' | 'playful' | 'sassy' | 'chill' | 'confident';

/** Always in this order, Sassy in the center. Names and voices are in src/i18n. `color` is a fill, never text. */
export const MOODS: { id: MoodId; color: string }[] = [
  { id: 'sweet', color: '#F880AE' },
  { id: 'playful', color: '#6CD17E' },
  { id: 'sassy', color: '#FA4C60' },
  { id: 'chill', color: '#66BAFA' },
  { id: 'confident', color: '#5B39E3' },
];

export const DEFAULT_MOOD = 2;
