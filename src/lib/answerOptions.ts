/** The allowed values of the onboarding answers and the profile, shared by the app and the backend. */
export const MOODS = ['sweet', 'playful', 'sassy', 'chill', 'confident'] as const;
export const GENDERS = ['woman', 'man', 'nonbinary', 'none'] as const;
export const CHATS = ['crush', 'family', 'work', 'situationship', 'matches', 'partner', 'groups', 'friends', 'other'] as const;
export const HARDEST = ['start', 'flirt', 'going', 'confident', 'no', 'sorry'] as const;
export const TRICKY = ['overthink', 'fast', 'ghost', 'glowup'] as const;
export const PERSONAS = ['overthinking_romantic', 'speedy_sender', 'mysterious_ghost', 'main_character'] as const;
export const SPICE_LEVELS = ['teasing', 'bold', 'fire'] as const;
export const APP_LANGUAGE_CODES = ['en', 'fr', 'ar'] as const;

export type Mood = (typeof MOODS)[number];
export type Gender = (typeof GENDERS)[number];
export type Chat = (typeof CHATS)[number];
export type Hardest = (typeof HARDEST)[number];
export type Tricky = (typeof TRICKY)[number];
export type Persona = (typeof PERSONAS)[number];
export type SpiceLevel = (typeof SPICE_LEVELS)[number];

export type TextingStyle = {
  laugh: 'haha' | 'lol';
  emojis: boolean;
  length: 'long' | 'short';
  vibe: 'sweet' | 'chaotic';
};
