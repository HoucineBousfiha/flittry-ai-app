/**
 * Everything about Flittry that the pages repeat. Change a fact here, once.
 * Values marked TODO are stand-ins until Houcine supplies the real ones.
 */
export const SITE = {
  name: 'Flittry',
  /** The contact address shown on every page (Contact, About, Privacy, Terms, Support). */
  email: 'flittry.contact@gmail.com',
  /** TODO: the App Store link, once the app is live. While null, the buttons say "Coming soon". */
  appStoreUrl: null as string | null,
  /**
   * Flittry's social accounts, shown on the Follow Flittry page (`/follow`, opened by the app's
   * Settings → Follow Flittry). Paste a profile link to turn its card on; null shows "Soon".
   */
  social: {
    instagram: null as string | null,
    tiktok: null as string | null,
    x: null as string | null,
  },
  maker: {
    name: 'Houcine Bousfiha',
    github: 'https://github.com/HoucineBousfiha',
    linkedin: 'https://www.linkedin.com/in/houcine-bousfiha',
  },
} as const;

const IMAGEKIT = 'https://ik.imagekit.io/ythxcqer8';

/** An ImageKit URL for an uploaded image (scripts/upload-images.mjs), at `w` image pixels wide. */
export function ik(path: string, w: number, extra = '') {
  return `${IMAGEKIT}${path}?tr=${extra ? `${extra}:` : ''}f-auto,q-90,w-${w}`;
}

export const IMG = {
  icon: (scheme: 'light' | 'dark', w = 160) => ik(`/flittry/brand/app-icon${scheme === 'dark' ? '-dark' : ''}.png`, w),
  mascot: (id: string, w = 480) => ik(`/flittry/mascots/${id}.png`, w),
  face: (id: string, w = 160) => ik(`/flittry/faces/${id}.png`, w),
  /** The keyboard's tool icons (3D), the same ones the app and keyboard use. */
  tool: (id: string, w = 240) => ik(`/flittry/tools/${id}.png`, w),
  /** The social networks' round badges (Follow Flittry page). */
  social: (id: string, w = 160) => ik(`/flittry/social/${id}.png`, w),
  /** The App Store screenshots (1206×2622), one set per language (`n`: 1 to 5). */
  screen: (lang: 'en' | 'fr' | 'ar', n: number, w = 600) => ik(`/flittry/screenshots/${lang}/0${n}.png`, w),
  /** The link preview card (1200×630, design/share, one per language): JPEG, ~80 KB, for WhatsApp, iMessage, X… */
  share: (lang: 'en' | 'fr' | 'ar') => `${IMAGEKIT}/flittry/share/share-${lang}.png?tr=f-jpg,q-85,w-1200&v=6`,
};
