import { PixelRatio } from 'react-native';

import { env } from './env';

const endpoint = env.imagekitUrl;

type Options = {
  /** Display width in points; converted to device pixels. */
  width?: number;
  /** Display height in points; converted to device pixels. */
  height?: number;
  quality?: number;
  /** Exact width in image pixels (same URL on every screen, so the cache is reused). */
  px?: number;
  /** Transform steps applied before resizing, e.g. a crop ("cm-extract,…:r-max"). */
  before?: string;
};

/**
 * Builds an ImageKit URL for an uploaded image, sized for this device.
 * `path` is the file path in ImageKit, e.g. "/flittry/mascots/sassy.png".
 * Uploads: scripts/upload-images.mjs.
 */
export function ik(path: string, { width, height, quality = 90, px, before }: Options = {}) {
  const ratio = PixelRatio.get();
  const tr = [`f-auto`, `q-${quality}`];
  if (px) tr.push(`w-${px}`);
  else if (width) tr.push(`w-${Math.ceil(width * ratio)}`);
  if (height) tr.push(`h-${Math.ceil(height * ratio)}`);
  return `${endpoint}${path}?tr=${before ? `${before}:` : ''}${tr.join(',')}`;
}

export const Images = {
  mascot: (id: string, set: 'default' | 'hero' = 'default') => `/flittry/mascots/${set === 'hero' ? 'hero/' : ''}${id}.png`,
  mascotExpression: (id: string, n: number) => `/flittry/mascots/expressions/${id}-${n}.png`,
  wordmark: (scheme: 'light' | 'dark') => `/flittry/brand/wordmark-3d${scheme === 'dark' ? '-dark' : ''}.png`,
  background: (kind: 'soft' | 'hero', scheme: 'light' | 'dark') => `/flittry/onboarding/bg-${kind}-${scheme}.png`,
} as const;

/** One standard size for every mascot: enough for the biggest on screen, and always cached. */
const MASCOT_PX = 480;
const WORDMARK_PX = 800;
/** Trims the wordmark file's empty margin. */
const WORDMARK_TRIM = 'cm-extract,x-41,y-41,w-1886,h-575';

type MascotImage = { set?: 'default' | 'hero'; expression?: number; gray?: boolean; crop?: string };

/** The one URL for a given mascot image, used by the screens and by the preloader. */
export function mascotUri(id: string, { set = 'default', expression, gray, crop }: MascotImage = {}) {
  const path = expression ? Images.mascotExpression(id, expression) : Images.mascot(id, set);
  const before = [crop, gray ? 'e-grayscale' : undefined].filter(Boolean).join(':') || undefined;
  return ik(path, { px: MASCOT_PX, before });
}

/** Flittry's app icon (design/Flittry Logo Kit/ios), in the appearance's version. */
export const appIconUri = (scheme: 'light' | 'dark') => ik(`/flittry/brand/app-icon${scheme === 'dark' ? '-dark' : ''}.png`, { px: 240 });

export const wordmarkUri = (scheme: 'light' | 'dark') => ik(Images.wordmark(scheme), { px: WORDMARK_PX, before: WORDMARK_TRIM });

export const backgroundUri = (kind: 'soft' | 'hero', scheme: 'light' | 'dark') => ik(Images.background(kind, scheme), { width: 430 });

/**
 * Meet the Moods scene (design/onboarding/meet-moods), one appearance for light and dark, served as
 * rendered: an H.264 MP4 every phone plays. Bump `v` after re-uploading (the player caches the file).
 */
export const meetMoodsVideoUri = () => `${endpoint}/flittry/onboarding/meet-moods.mp4?v=5`;
/** Its first frame (shown until the film plays) and last frame (Reduce Motion, VoiceOver). */
export const meetMoodsFrameUri = (which: 'start' | 'end') => ik(`/flittry/onboarding/meet-moods-${which}.jpg`, { width: 430 }) + '&v=4';

/** Screen 13: a mascot peeking over the card, and the decorations used as emoji icons. */
export const peekMascotUri = (mood: string) => ik(`/flittry/mascots/peek/${mood}.png`, { px: 600 });
/** Paywall art: design/paywell/lastversion.png (851 wide, the source size). */
export const paywallBgUri = () => ik('/flittry/onboarding/paywall-bg-3.png', { px: 851 });
/** "Subscription activated" background: design/paywell/success-screen.png (852 wide, the source size). */
export const successBgUri = () => ik('/flittry/paywall/success-bg.png', { px: 852 });
export type SuccessArt = 'crown' | 'badge' | 'medal' | 'check' | 'star-gold' | 'star-gold-small' | 'star-purple' | 'sparkle-white' | 'sparkle-purple' | 'sparkle-gold';
/** The success screen's crown, medal, green check and stars (cut from design/paywell/assets-success.png). */
export const successArtUri = (name: SuccessArt, px: number) => ik(`/flittry/paywall/success-${name}.png`, { px });
/** Mascot with crown and thumbs up ("You're all set"). */
export const allSetMascotUri = (mood: string) => ik(`/flittry/mascots/all-set/${mood}.png`, { px: 800 });
export const emojiUri = (mood: string) => ik(`/flittry/emoji/${mood}.png`, { px: 160 });
/** Home background, one per appearance (design/home-page-bg-imgs/bg-<light|dark>-moodv3.png, 941 px wide). */
/** A custom-mood face (src/lib/moodFaces.ts), at a few fixed sizes so the cache is shared. */
/** A custom mood's face; `gray`: the grayscale copy (ImageKit), as in the keyboard's mood bar. */
export const faceUri = (id: string, points: number, gray = false) =>
  ik(`/flittry/faces/${id}.png`, { px: points * PixelRatio.get() > 300 ? 512 : points * PixelRatio.get() > 160 ? 300 : 160, before: gray ? 'e-grayscale' : undefined });

/** The default profile picture (no account photo): 300 px covers the largest use (96 pt at 3x). */
export const defaultAvatarUri = () => ik('/flittry/profile/avatar-default.png', { px: 300 });

export const homeBgUri = (scheme: 'light' | 'dark') => ik(`/flittry/home/bg-${scheme}-v3.png`, { px: 941 });

/** Decorations cut from design/mascots/marks (sparkles, bursts, lock, toggle…). */
/** `v` busts the cache when a mark file is replaced on ImageKit. */
export const markUri = (name: string, v?: number) => ik(`/flittry/marks/${name}.png`, { px: 360 }) + (v ? `&v=${v}` : '');

/** A slice of a mark (ImageKit extract), e.g. the parts of a 3-slice frame. */
export const markSliceUri = (name: string, x: number, y: number, w: number, h: number, px: number) =>
  ik(`/flittry/marks/${name}.png`, { px, before: `cm-extract,x-${x},y-${y},w-${w},h-${h}` });
/** The 3D tool icons (Rewrite, Translate, Shorten, Expand…), the keyboard's options grid art. */
export const toolIconUri = (tool: 'rewrite' | 'translate' | 'moods' | 'shorten' | 'expand' | 'settings') => ik(`/flittry/tools/${tool}.png`, { px: 150 });
