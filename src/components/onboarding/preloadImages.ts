import { Image } from 'expo-image';
import { Appearance } from 'react-native';

import { backgroundUri, emojiUri, markUri, mascotUri, wordmarkUri } from '@/lib/imagekit';
import { ONBOARDING_MOODS } from '@/theme';

import { BALL_CROP } from './Mascot';
import { EXPRESSIONS } from './mascotExpressions';

/** Never hold the app back longer than this for images. */
const MAX_WAIT_MS = 2500;

/**
 * Downloads the onboarding images early, so mascots show instantly on their screens.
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
  ];

  const rest = [
    wordmarkUri(other),
    backgroundUri('hero', other),
    backgroundUri('soft', other),
    ...ONBOARDING_MOODS.flatMap((mood) => [
      mascotUri(mood),
      mascotUri(mood, { set: 'hero', gray: true }),
      ...EXPRESSIONS[mood].map((_, i) => mascotUri(mood, { expression: i + 1 })),
      emojiUri(mood),
    ]),
    ...['burst', 'burst-small', 'keyboard-bubble', 'lock', 'shield', 'sparkle', 'sparkles', 'confident-peek', 'confident-paws', 'swoosh', 'toggle', 'num-1', 'num-2', 'num-3', 'num-4', 'gear', 'keyboard', 'chevron'].map(markUri),
    ...Object.entries(BALL_CROP).map(([mood, crop]) => mascotUri(mood, { crop })),
  ];

  const critical = Image.prefetch(first, 'memory-disk')
    .catch(() => false)
    .finally(() => Image.prefetch(rest, 'memory-disk').catch(() => false));

  return Promise.race([critical, new Promise((resolve) => setTimeout(resolve, MAX_WAIT_MS))]);
}
