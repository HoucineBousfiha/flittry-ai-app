import { Image } from 'expo-image';
import { Mascot } from '@/components/onboarding/Mascot';
import { faceUri } from '@/lib/imagekit';
import { getFace } from '@/lib/moodFaces';
import type { MoodId } from '@/theme';

/**
 * A custom mood's face: one of the 96 faces (ImageKit), or, for a mood saved before faces existed,
 * the mascot of its voice.
 */
export function MoodFace({ face, mood, size }: { face?: string | null; mood: MoodId; size: number }) {
  if (!getFace(face)) return <Mascot mood={mood} size={size} glow={false} />;
  return <Image source={{ uri: faceUri(face!, size) }} style={{ width: size, height: size }} contentFit="contain" cachePolicy="memory-disk" transition={150} recyclingKey={face!} />;
}
