import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '@/theme';

/**
 * A slow, living layer for hero screens: soft color glows that drift and breathe,
 * plus sparkle dust that twinkles. Sits between the background image and the content.
 * Everything is static when Reduce Motion is on.
 */

/** Glows: center (share of screen w/h), size (share of width), drift (pt), loop (ms). */
const GLOWS = [
  { x: 0.15, y: 0.18, size: 0.95, dx: 34, dy: 26, ms: 11000, light: 'rgba(196,176,250,0.7)', dark: 'rgba(122,77,240,0.32)' },
  { x: 0.9, y: 0.42, size: 0.85, dx: -30, dy: 34, ms: 13000, light: 'rgba(250,196,236,0.72)', dark: 'rgba(180,60,170,0.22)' },
  { x: 0.3, y: 0.78, size: 1.0, dx: 26, dy: -30, ms: 9000, light: 'rgba(165,132,255,0.42)', dark: 'rgba(91,57,227,0.3)' },
];

/** Sparkle dust: position (share of screen), size (pt), delay (ms). */
const DUST: [number, number, number, number][] = [
  [0.12, 0.12, 3, 0],
  [0.82, 0.09, 2.5, 900],
  [0.92, 0.26, 3.5, 400],
  [0.06, 0.36, 2.5, 1600],
  [0.5, 0.06, 2, 2200],
  [0.95, 0.55, 3, 1200],
  [0.08, 0.6, 3, 2600],
  [0.88, 0.7, 2.5, 600],
  [0.15, 0.82, 2, 1900],
  [0.62, 0.88, 3, 300],
  [0.36, 0.3, 2, 2900],
  [0.7, 0.36, 2.5, 1400],
];

export function LivingBackdrop() {
  const { width, height } = useWindowDimensions();
  const t = useTheme();
  const dark = t.scheme === 'dark';
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {GLOWS.map((g, i) => (
        <Glow key={i} {...g} color={dark ? g.dark : g.light} w={width} h={height} />
      ))}
      {DUST.map(([x, y, s, delay], i) => (
        <Twinkle key={i} x={x * width} y={y * height} size={s} delay={delay} dark={dark} />
      ))}
    </View>
  );
}

type GlowProps = { x: number; y: number; size: number; dx: number; dy: number; ms: number; color: string; w: number; h: number };

function Glow({ x, y, size, dx, dy, ms, color, w, h }: GlowProps) {
  const reduceMotion = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (!reduceMotion) p.value = withRepeat(withTiming(1, { duration: ms, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [p, ms, reduceMotion]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: dx * p.value }, { translateY: dy * p.value }, { scale: 0.92 + 0.16 * p.value }],
  }));
  const d = size * w;
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: x * w - d / 2,
          top: y * h - d / 2,
          width: d,
          height: d,
          borderRadius: d / 2,
          backgroundImage: `radial-gradient(circle, ${color} 0%, rgba(255,255,255,0) 68%)`,
        },
        style,
      ]}
    />
  );
}

function Twinkle({ x, y, size, delay, dark }: { x: number; y: number; size: number; delay: number; dark: boolean }) {
  const reduceMotion = useReducedMotion();
  const o = useSharedValue(0.35);
  useEffect(() => {
    if (reduceMotion) return;
    o.value = withDelay(
      delay,
      withRepeat(withSequence(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.quad) }), withTiming(0.2, { duration: 1700, easing: Easing.inOut(Easing.quad) })), -1),
    );
  }, [o, delay, reduceMotion]);
  const style = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ scale: 0.7 + 0.5 * o.value }] }));
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: x,
          top: y,
          width: size,
          height: size,
          borderRadius: size,
          backgroundColor: '#FFFFFF',
          boxShadow: `0 0 ${size * 3}px ${dark ? 'rgba(203,178,249,0.9)' : 'rgba(140,105,240,0.75)'}`,
        },
        style,
      ]}
    />
  );
}
