import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { MoodFace } from '@/components/moods/MoodFace';
import { faceUri } from '@/lib/imagekit';
import { FACES, type FaceData } from '@/lib/moodFaces';

/**
 * A slot-machine reel of mood faces: it spins through `count` faces, fast then slowing down with a
 * tick on each one, and lands on `target` with a small settle, so the user feels Flittry choosing
 * it for them. `onLanded` runs once it stops. With Reduce Motion it just shows the target.
 *
 * The faces come from `pool` (all 96 by default), shuffled by `seed`, never the target twice in a
 * row, and are loaded ahead so the reel never spins over empty frames.
 */
export function SlotReel({
  target,
  size,
  count = 18,
  duration = 2400,
  pool = FACES,
  seed = 1,
  onLanded,
}: {
  target: FaceData;
  size: number;
  count?: number;
  duration?: number;
  pool?: readonly FaceData[];
  seed?: number;
  onLanded?: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const item = size * 1.12;
  const reel = useMemo(() => {
    // A repeatable shuffle (seeded), without the target, then the target last.
    const others = pool.filter((f) => f.id !== target.id);
    let h = seed | 0 || 1;
    const next = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ (h + 0x9e3779b9)) >>> 0) / 4294967296;
    const picked: FaceData[] = [];
    while (picked.length < count - 1 && others.length) picked.push(others.splice(Math.floor(next() * others.length), 1)[0]);
    return [...picked, target];
  }, [pool, target, count, seed]);

  const y = useSharedValue(0);
  const end = -(reel.length - 1) * item;

  useEffect(() => {
    Image.prefetch(
      reel.map((f) => faceUri(f.id, size)),
      'memory-disk',
    ).catch(() => {});
  }, [reel, size]);

  useEffect(() => {
    const landed = () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onLanded?.();
    };
    if (reduceMotion) {
      y.set(end);
      landed();
      return;
    }
    y.set(0);
    // Fast, then a long slow-down; a little past the face, then it settles back on it.
    y.set(
      withSequence(
        withTiming(end - item * 0.08, { duration, easing: Easing.bezier(0.15, 0.85, 0.25, 1) }),
        withSpring(end, { damping: 14, stiffness: 220 }, (done) => {
          'worklet';
          if (done) scheduleOnRN(landed);
        }),
      ),
    );
    // Runs once per spin: a new target or reel starts a new spin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reel, reduceMotion]);

  // A tick each time a face passes the window.
  const tick = () => Haptics.selectionAsync().catch(() => {});
  useAnimatedReaction(
    () => Math.round(-y.get() / item),
    (now, before) => {
      if (before !== null && now !== before && now < reel.length - 1) scheduleOnRN(tick);
    },
  );

  const strip = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const window = item * 1.6;

  return (
    <View accessible accessibilityRole="image" style={{ width: item * 1.1, height: window, overflow: 'hidden', alignItems: 'center' }}>
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: (window - item) / 2 }, strip]}>
        {reel.map((f, i) => (
          <ReelFace key={`${f.id}-${i}`} face={f} index={i} item={item} size={size} y={y} />
        ))}
      </Animated.View>
    </View>
  );
}

/** One face on the reel: full in the middle of the window, smaller and fainter towards its edges. */
function ReelFace({ face, index, item, size, y }: { face: FaceData; index: number; item: number; size: number; y: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const away = Math.min(1, Math.abs(index * item + y.get()) / item);
    return { opacity: 1 - away * 0.75, transform: [{ scale: 1 - away * 0.28 }] };
  });
  return (
    <Animated.View style={[{ height: item, alignItems: 'center', justifyContent: 'center' }, style]}>
      <MoodFace face={face.id} mood={face.mood} size={size} />
    </Animated.View>
  );
}
