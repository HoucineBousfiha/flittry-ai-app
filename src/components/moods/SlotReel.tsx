import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { MoodFace } from '@/components/moods/MoodFace';
import { faceUri } from '@/lib/imagekit';
import { FACES, type FaceData } from '@/lib/moodFaces';

/** Longest wait for the reel's faces to load before it spins anyway. */
const LOAD_WAIT_MS = 800;
/** Ticks closer than this are skipped: iOS blurs faster taps into one buzz. */
const TICK_GAP_MS = 45;

/**
 * A slot-machine reel of mood faces: it spins through `count` faces, fast then slowing down in one
 * smooth curve, with a light tap for each face that passes, and lands on `target` with a firmer tap
 * and a success buzz, so the user feels Flittry choosing it for them. `onLanded` runs once it stops.
 * With Reduce Motion it just shows the target.
 *
 * The faces come from `pool` (all 96 by default), shuffled by `seed`, the target last. They're loaded
 * before the spin starts (at most 0.8 s), and shown without a fade, so it never stutters.
 */
export function SlotReel({
  target,
  size,
  count = 20,
  duration = 2600,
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
  const item = size * 1.3;
  const reel = useMemo(() => {
    const others = pool.filter((f) => f.id !== target.id);
    let h = seed | 0 || 1;
    const next = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ (h + 0x9e3779b9)) >>> 0) / 4294967296;
    const picked: FaceData[] = [];
    while (picked.length < count - 1 && others.length) picked.push(others.splice(Math.floor(next() * others.length), 1)[0]);
    return [...picked, target];
  }, [pool, target, count, seed]);

  const y = useSharedValue(0);
  const end = -(reel.length - 1) * item;
  const lastTick = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const landed = () => {
      if (cancelled) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}), 90);
      onLanded?.();
    };
    if (reduceMotion) {
      y.set(end);
      landed();
      return;
    }
    y.set(0);
    // The faces first (or 0.8 s at most), then the spin: fast, then one long, even slow-down.
    const loaded = Image.prefetch(
      reel.map((f) => faceUri(f.id, size * 1.6)),
      'memory-disk',
    ).catch(() => false);
    Promise.race([loaded, new Promise((resolve) => setTimeout(resolve, LOAD_WAIT_MS))]).then(() => {
      if (cancelled) return;
      y.set(
        withTiming(end, { duration, easing: Easing.bezier(0.1, 0.75, 0.15, 1) }, (done) => {
          'worklet';
          if (done) scheduleOnRN(landed);
        }),
      );
    });
    return () => {
      cancelled = true;
    };
    // One spin per reel (a new target or seed starts a new one).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reel, reduceMotion]);

  // A light tap each time a face passes the middle of the window.
  const tick = () => {
    const now = Date.now();
    if (now - lastTick.current < TICK_GAP_MS) return;
    lastTick.current = now;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };
  useAnimatedReaction(
    () => Math.round(-y.get() / item),
    (now, before) => {
      if (before !== null && now !== before && now < reel.length - 1) scheduleOnRN(tick);
    },
  );

  const strip = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const window = item * 1.55;

  return (
    <View accessible accessibilityRole="image" style={{ width: size * 1.7, height: window, overflow: 'hidden', alignItems: 'center' }}>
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
    return { opacity: 1 - away * 0.8, transform: [{ scale: 1 - away * 0.3 }] };
  });
  return (
    <Animated.View style={[{ height: item, alignItems: 'center', justifyContent: 'center' }, style]}>
      <MoodFace face={face.id} mood={face.mood} size={size} instant />
    </Animated.View>
  );
}
