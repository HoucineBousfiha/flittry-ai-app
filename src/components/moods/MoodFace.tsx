import { Image } from 'expo-image';
import { View } from 'react-native';

import { Mascot } from '@/components/onboarding/Mascot';
import { faceUri } from '@/lib/imagekit';
import { getFace } from '@/lib/moodFaces';
import type { MoodId } from '@/theme';

/**
 * Each face image (512 px) keeps room around its ball for accessories: the ball is 300 px across.
 * Drawn this much bigger, the ball fills the `size` box exactly (the same as a Flittry mascot of
 * that size); crowns, hats and hearts reach a little past it, like an emoji's.
 */
const BALL_FILL = 512 / 300;

/**
 * A custom mood's face: one of the 96 faces (ImageKit), its ball filling `size`, or, for a mood
 * saved before faces existed, the mascot of its voice. `instant`: no fade-in (the slot reel).
 * `gray`: in grayscale (the keyboard's mood bar).
 */
export function MoodFace({ face, mood, size, instant, gray }: { face?: string | null; mood: MoodId; size: number; instant?: boolean; gray?: boolean }) {
  if (!getFace(face)) return <Mascot mood={mood} size={size} glow={false} gray={gray} />;
  const drawn = size * BALL_FILL;
  return (
    <View pointerEvents="none" style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Image
        source={{ uri: faceUri(face!, drawn, gray) }}
        style={{ position: 'absolute', width: drawn, height: drawn, left: (size - drawn) / 2, top: (size - drawn) / 2 }}
        contentFit="contain"
        cachePolicy="memory-disk"
        transition={instant ? 0 : 150}
        recyclingKey={`${face}${gray ? '-gray' : ''}`}
      />
    </View>
  );
}
