import { useEffect, useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import type { MoodId } from '@/theme';

import { ContactShadow, Mascot } from './Mascot';

/**
 * Screen 1 hero group, in a box 1 wide and TALL high: center x, center y, diameter (in box widths).
 * Sassy is the center and the biggest (brand rule); the others sit on near-equal
 * diagonals with edges just touching, so the group reads as one family.
 * Order = draw order (Sassy last, on top). `phase` = offset in the float cycle (0–1).
 */
const TALL = 1.12;
/** Mascots drawn a bit smaller than their slots (centers unchanged) for more air. */
const SCALE = 0.9;
/** One full float (down → up → down). */
const CYCLE_MS = 3600;
/** Float height, as a share of the group width. */
const FLOAT = 0.03;
const LAYOUT: { mood: MoodId; x: number; y: number; d: number; phase: number }[] = [
  { mood: 'sweet', x: 0.25, y: 0.23, d: 0.36, phase: 0 },
  { mood: 'playful', x: 0.76, y: 0.2, d: 0.34, phase: 0.19 },
  { mood: 'chill', x: 0.24, y: 0.89, d: 0.35, phase: 0.39 },
  { mood: 'confident', x: 0.77, y: 0.87, d: 0.38, phase: 0.1 },
  { mood: 'sassy', x: 0.5, y: 0.56, d: 0.42, phase: 0.29 },
];

/** Height of a mascot at this point of the cycle: 0 = lowest, 1 = highest. */
function lift(clock: number, phase: number) {
  'worklet';
  return 0.5 + 0.5 * Math.sin(2 * Math.PI * (clock + phase));
}

/** Fills its parent (flex: 1) and scales the whole group to the space it gets. */
export function MascotCluster() {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const reduceMotion = useReducedMotion();
  // One clock for every mascot and shadow, so a shadow always matches its mascot's height.
  const clock = useSharedValue(0);

  useEffect(() => {
    if (!reduceMotion) clock.value = withRepeat(withTiming(1, { duration: CYCLE_MS, easing: Easing.linear }), -1, false);
  }, [clock, reduceMotion]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox({ w: width, h: height });
  };
  // Group as large as fits (width-limited or height-limited), with a little breathing room.
  const side = Math.min(box.w, box.h / TALL) * 0.97;
  const slots = LAYOUT.map((m) => {
    const size = m.d * SCALE * side;
    return { ...m, size, left: m.x * side - size / 2, top: m.y * side - size / 2 };
  });

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} onLayout={onLayout}>
      {side > 0 && (
        <View style={{ width: side, height: side * TALL }}>
          {/* Shadows first, so none of them lands on a mascot. They stay on the ground. */}
          {slots.map((m) => (
            <GroundShadow key={m.mood} clock={clock} phase={m.phase} style={{ position: 'absolute', left: m.left + m.size * 0.04, top: m.top + m.size * 0.94 }}>
              <ContactShadow size={m.size} />
            </GroundShadow>
          ))}
          {slots.map((m) => (
            <Floating key={m.mood} clock={clock} phase={m.phase} height={side * FLOAT} style={{ position: 'absolute', left: m.left, top: m.top }}>
              <Mascot mood={m.mood} set="hero" size={m.size} glow={false} />
            </Floating>
          ))}
        </View>
      )}
    </View>
  );
}

type Driven = { clock: SharedValue<number>; phase: number; style: ViewStyle; children: ReactNode };

/** The mascot: only this part moves up and down. */
function Floating({ clock, phase, height, style, children }: Driven & { height: number }) {
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: -height * lift(clock.value, phase) }] }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

/** The shadow: stays in place; smaller and lighter the higher its mascot is. */
function GroundShadow({ clock, phase, style, children }: Driven) {
  const anim = useAnimatedStyle(() => {
    const p = lift(clock.value, phase);
    return { opacity: 1 - 0.5 * p, transform: [{ scale: 1 - 0.3 * p }] };
  });
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}
