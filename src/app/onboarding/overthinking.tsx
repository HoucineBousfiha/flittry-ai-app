import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import { Text, View, type GestureResponderEvent } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { Mascot, type Overlay } from '@/components/onboarding/Mascot';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { Fonts, useTheme, type MoodId } from '@/theme';

const LEVELS = ['I reply instantly 😎', 'A few seconds, max', 'A few minutes…', 'Way too long', 'I need a week to recover 💀'];
const LAST = LEVELS.length - 1;
/** Starts in the middle: "A few minutes…". */
const START = 2;

/** The three mascots and their expression at each level, from relaxed to panicking. */
const FACES: { mood: MoodId; expressions: number[] }[] = [
  { mood: 'sweet', expressions: [1, 3, 4, 4, 6] },
  { mood: 'playful', expressions: [3, 1, 5, 4, 4] },
  { mood: 'chill', expressions: [1, 6, 2, 5, 5] },
];

/** Screen 10 (overthinking version): the slider decides how stressed the mascots look. */
export default function Overthinking() {
  const t = useTheme();
  const ob = useOB();
  const reduceMotion = useReducedMotion();
  const [level, setLevel] = useState(START);
  const value = useSharedValue(START / LAST);
  const width = useRef(0);
  const touch = useRef({ x: 0, page: 0 });
  const lastLevel = useRef(START);

  const update = (v: number) => {
    const clamped = Math.min(1, Math.max(0, v));
    value.value = clamped;
    const next = Math.round(clamped * LAST);
    if (next !== lastLevel.current) {
      lastLevel.current = next;
      setLevel(next);
      Haptics.selectionAsync().catch(() => {});
    }
  };
  const onGrant = (e: GestureResponderEvent) => {
    touch.current = { x: e.nativeEvent.locationX, page: e.nativeEvent.pageX };
    update(touch.current.x / width.current);
  };
  const onMove = (e: GestureResponderEvent) => {
    update((touch.current.x + e.nativeEvent.pageX - touch.current.page) / width.current);
  };
  const stepBy = (delta: number) => {
    const next = Math.min(LAST, Math.max(0, level + delta));
    lastLevel.current = next;
    setLevel(next);
    value.value = reduceMotion ? next / LAST : withTiming(next / LAST, { duration: 150 });
  };

  const thumb = ob.s(30);
  const trackH = ob.s(10);
  const hitH = ob.s(48);
  const fill = useAnimatedStyle(() => ({ width: `${value.value * 100}%` }));
  // The knob stays inside the track at both ends.
  const knob = useAnimatedStyle(() => ({ left: `${value.value * 100}%`, transform: [{ translateX: -thumb * value.value }] }));

  const size = ob.s(84);
  const overlay: Overlay = level >= 2 ? 'sweat' : 'none';

  return (
    <OnboardingPage scroll={false} contentStyle={{ justifyContent: 'center' }} primary={{ label: 'Continue', onPress: () => goNext('/onboarding/overthinking') }}>
      <Title>{'How bad is your\noverthinking?'}</Title>
      <Subtitle style={{ marginTop: ob.space.xs }}>Be honest. They can tell.</Subtitle>

      <View style={{ marginTop: ob.space.xxl, flexDirection: 'row', justifyContent: 'center', gap: ob.s(16) }}>
        {FACES.map(({ mood, expressions }) => (
          <Squash key={mood} value={value}>
            <Mascot mood={mood} expression={expressions[level]} size={size} overlay={overlay} />
          </Squash>
        ))}
      </View>

      <View style={{ marginTop: ob.space.xxl, height: ob.s(34), justifyContent: 'center' }}>
        <Animated.Text
          key={level}
          entering={reduceMotion ? undefined : FadeIn.duration(150)}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(24), color: t.ink, textAlign: 'center' }}>
          {LEVELS[level]}
        </Animated.Text>
      </View>

      {/* Slider */}
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="How bad is your overthinking?"
        accessibilityValue={{ text: LEVELS[level] }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => stepBy(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        onLayout={(e) => {
          width.current = e.nativeEvent.layout.width;
        }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={onGrant}
        onResponderMove={onMove}
        style={{ marginTop: ob.space.lg, height: hitH, justifyContent: 'center' }}>
        <View pointerEvents="none" style={{ height: trackH, borderRadius: 999, backgroundColor: t.scheme === 'dark' ? 'rgba(203,178,249,0.16)' : 'rgba(122,77,240,0.14)' }}>
          <Animated.View style={[{ height: '100%', borderRadius: 999, backgroundImage: t.primaryGradient }, fill]} />
        </View>
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              top: (hitH - thumb) / 2,
              width: thumb,
              height: thumb,
              borderRadius: thumb / 2,
              backgroundColor: '#FFFFFF',
              borderWidth: 2,
              borderColor: t.rowSelectedBorder,
              boxShadow: '0 4px 12px rgba(91,57,227,0.35)',
            },
            knob,
          ]}
        />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.inkMuted }}>I reply instantly</Text>
        <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.inkMuted }}>Send help</Text>
      </View>
    </OnboardingPage>
  );
}

/** Flattens its child toward the floor over the top part of the slider. */
function Squash({ value, children }: { value: SharedValue<number>; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => {
    const k = Math.min(1, Math.max(0, (value.value - 0.55) / 0.45));
    return { transformOrigin: 'bottom', transform: [{ scaleX: 1 + 0.16 * k }, { scaleY: 1 - 0.3 * k }] };
  });
  return <Animated.View style={style}>{children}</Animated.View>;
}
