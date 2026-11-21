import { Image } from 'expo-image';
import { Appearance } from 'react-native';

import { allSetMascotUri, paywallBgUri, backgroundUri, emojiUri, markUri, mascotUri, meetMoodsFrameUri, wordmarkUri } from '@/lib/imagekit';
import { prefetchMeetMoodsVideo } from '@/lib/meetMoodsVideo';
import { ONBOARDING_MOODS } from '@/theme';

import { BALL_CROP } from './Mascot';
import { ringCardUris } from './PersonaCard';
import { EXPRESSIONS } from './mascotExpressions';

/** Never hold the app back longer than this for images. */
const MAX_WAIT_MS = 2500;

/**
 * Downloads the onboarding images early, so mascots show instantly on their screens (and Meet the
 * Moods' film, so its scene starts at once).
 * Screen 1's images come first (the returned promise waits for those, up to MAX_WAIT_MS);
 * everything else follows in the background. URLs must match what the screens request.
 */
export function preloadOnboardingImages(): Promise<unknown> {
  const scheme = Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
  const other = scheme === 'dark' ? 'light' : 'dark';

  const first = [
    backgroundUri('hero', scheme),
    backgroundUri('soft', scheme),
    wordmarkUri(scheme),
    ...ONBOARDING_MOODS.map((mood) => mascotUri(mood, { set: 'hero' })),
    // Meet the Moods (screen 4): its first frame shows the moment the screen opens (17 KB).
    meetMoodsFrameUri('start'),
  ];

  const rest = [
    // Meet the Moods' last frame (Reduce Motion, VoiceOver, or the film failing).
    meetMoodsFrameUri('end'),
    wordmarkUri(other),
    backgroundUri('hero', other),
    backgroundUri('soft', other),
    ...ONBOARDING_MOODS.flatMap((mood) => [
      mascotUri(mood),
      mascotUri(mood, { set: 'hero', gray: true }),
      ...EXPRESSIONS[mood].map((_, i) => mascotUri(mood, { expression: i + 1 })),
      emojiUri(mood),
      allSetMascotUri(mood),
    ]),
    ...['burst', 'burst-small', 'keyboard-bubble', 'lock', 'shield', 'sparkle', 'sparkles', 'confident-peek', 'confident-paws', 'rate-hero', 'star-gold', 'star-empty-v3', 'swoosh', 'toggle', 'num-1', 'num-2', 'num-3', 'num-4', 'gear', 'keyboard', 'chevron'].map(markUri),
    paywallBgUri(),
    // Notifications screen
    ...['notif-hero', 'star-sky', 'heart-pink', 'num-5', 'num-7', 'check-badge', 'alert-gray'].map((m) => markUri(m)),
    // The cards on the persona ring
    ...ringCardUris(),
    ...Object.entries(BALL_CROP).map(([mood, crop]) => mascotUri(mood, { crop })),
  ];

  // Meet the Moods' film (1.1 MB) downloads in the background, so it plays at once on screen 4.
  prefetchMeetMoodsVideo();

  const critical = Image.prefetch(first, 'memory-disk')
    .catch(() => false)
    .finally(() => Image.prefetch(rest, 'memory-disk').catch(() => false));

  return Promise.race([critical, new Promise((resolve) => setTimeout(resolve, MAX_WAIT_MS))]);
}
