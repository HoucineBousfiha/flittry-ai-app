import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/AppText';
import { useT } from '@/i18n';
import { Brand, Fonts, MoodColors, ONBOARDING_MOODS, type MoodId } from '@/theme';

import { useOB } from './tokens';
import { VIDEO_SIZE } from './MeetMoodsFilm';

/**
 * Meet the Moods: once the scene ends, each mood says hello in its own way ("Ugh, hi. I'm
 * Sassy."), one after the other, in a little bubble next to it. After a moment the bubbles fade
 * back, so the moods invite a tap: tapping a mood brings its hello back. Houcine, 2026-11-16.
 *
 * Places are the moods' spots in the scene's last frame (`GROUP` in
 * design/onboarding/meet-moods/source/meet-moods.html, 402 × 874 pt), scaled from the screen's
 * center as the video covers it. The scene isn't mirrored in Arabic, so this layer is laid out
 * left to right. `still` (Reduce Motion, VoiceOver): the bubbles just show, and stay.
 */

/** Each mood's spot (center x, y and size), and where its bubble goes: under it or above it. */
const SPOTS: Record<MoodId, { x: number; y: number; d: number; above: boolean; bubbleX: number }> = {
  playful: { x: 130, y: 348, d: 84, above: true, bubbleX: 120 },
  chill: { x: 272, y: 346, d: 84, above: true, bubbleX: 282 },
  sweet: { x: 60, y: 452, d: 78, above: false, bubbleX: 62 },
  sassy: { x: 201, y: 440, d: 112, above: false, bubbleX: 201 },
  confident: { x: 342, y: 452, d: 78, above: false, bubbleX: 340 },
};
/** Bright, then faded back (still readable). */
const FULL = 1;
const FADED = 0.4;
/** How long a hello stays bright before it fades back. */
const HOLD_MS = 2600;
const BUBBLE_W = 116;
const GAP = 5;
const TAIL = 7;

export function MoodHellos({ start, still }: { start: boolean; still: boolean }) {
  const { width, height } = useWindowDimensions();
  const k = Math.max(width / VIDEO_SIZE.w, height / VIDEO_SIZE.h);
  if (!start && !still) return null;
  return (
    // Left to right in every language: the places follow the video, which isn't mirrored.
    <View style={[StyleSheet.absoluteFill, { direction: 'ltr' }]} pointerEvents="box-none">
      {ONBOARDING_MOODS.map((mood, i) => (
        <Hello key={mood} mood={mood} order={i} still={still} k={k} width={width} height={height} />
      ))}
    </View>
  );
}

function Hello({ mood, order, still, k, width, height }: { mood: MoodId; order: number; still: boolean; k: number; width: number; height: number }) {
  const tr = useT();
  const ob = useOB();
  const spot = SPOTS[mood];
  const opacity = useSharedValue(still ? FULL : 0);
  const pop = useSharedValue(still ? 1 : 0.6);

  // One after the other, then faded back.
  useEffect(() => {
    if (still) return;
    const delay = 150 + order * 260;
    opacity.set(withDelay(delay, withSequence(withTiming(FULL, { duration: 260 }), withDelay(HOLD_MS + (4 - order) * 260, withTiming(FADED, { duration: 700 })))));
    pop.set(withDelay(delay, withSpring(1, { damping: 11, stiffness: 220 })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const say = () => {
    Haptics.selectionAsync().catch(() => {});
    pop.set(withSequence(withTiming(1.08, { duration: 110 }), withSpring(1, { damping: 10, stiffness: 240 })));
    opacity.set(still ? FULL : withSequence(withTiming(FULL, { duration: 160 }), withDelay(HOLD_MS, withTiming(FADED, { duration: 700 }))));
  };

  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: pop.value }] }));

  // Screen points, from the video's center.
  const toX = (x: number) => width / 2 + (x - VIDEO_SIZE.w / 2) * k;
  const toY = (y: number) => height / 2 + (y - VIDEO_SIZE.h / 2) * k;
  const cx = toX(spot.x);
  const cy = toY(spot.y);
  const r = (spot.d / 2) * k;
  const w = ob.s(BUBBLE_W);
  const left = Math.min(Math.max(toX(spot.bubbleX) - w / 2, 6), width - w - 6);
  // The tail points at the mood, wherever the bubble had to sit.
  const tailX = Math.min(Math.max(cx - left, 16), w - 16);
  const edge = spot.above ? cy - r - GAP : cy + r + GAP;
  const hello = tr.meetMoods.hello[mood];

  return (
    <>
      {/* The mood itself is the button (its bubble too). */}
      <Pressable
        onPress={say}
        accessibilityRole="button"
        accessibilityLabel={hello}
        hitSlop={6}
        style={{ position: 'absolute', left: cx - r, top: cy - r, width: r * 2, height: r * 2, borderRadius: r }}
      />
      <Animated.View
        pointerEvents="box-none"
        style={[
          { position: 'absolute', left, width: w, alignItems: 'center', transformOrigin: [tailX, spot.above ? '100%' : '0%', 0] },
          spot.above ? { bottom: height - edge } : { top: edge },
          style,
        ]}>
        <Pressable onPress={say} accessible={false} style={{ width: w, alignItems: 'center' }}>
          {!spot.above && <Tail x={tailX} w={w} up color={MoodColors[mood]} />}
          <View style={[styles.bubble, { borderColor: MoodColors[mood], paddingHorizontal: ob.s(10), paddingVertical: ob.s(6), borderRadius: ob.s(14) }]}>
            <Text
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              style={{ fontFamily: Fonts.display, fontSize: ob.s(13), lineHeight: ob.s(17), color: Brand.violetDeep, textAlign: 'center' }}>
              {hello}
            </Text>
          </View>
          {spot.above && <Tail x={tailX} w={w} color={MoodColors[mood]} />}
        </Pressable>
      </Animated.View>
    </>
  );
}

/** The bubble's little point, toward the mood: a turned square with the bubble's border. */
function Tail({ x, w, up, color }: { x: number; w: number; up?: boolean; color: string }) {
  return (
    <View style={{ width: w, height: TAIL, zIndex: 1 }}>
      <View
        style={[
          styles.tail,
          { left: x - TAIL, borderColor: color },
          up ? { top: 1, borderRightWidth: 0, borderBottomWidth: 0 } : { top: -TAIL - 1, borderLeftWidth: 0, borderTopWidth: 0 },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    maxWidth: '100%',
    shadowColor: '#14065A',
    shadowOpacity: 0.28,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  tail: {
    position: 'absolute',
    width: TAIL * 2,
    height: TAIL * 2,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    transform: [{ rotate: '45deg' }],
  },
});
