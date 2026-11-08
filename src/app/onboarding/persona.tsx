import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { PrimaryButton, SecondaryButton } from '@/components/onboarding/Buttons';
import { Mascot } from '@/components/onboarding/Mascot';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { PERSONA, SAMPLE_ANSWERS, recapMood } from '@/components/onboarding/recap';
import { goNext } from '@/components/onboarding/steps';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { Fonts, MoodColors, ONBOARDING_MOODS, useTheme } from '@/theme';

/** How many times the five moods go by before the reel stops. */
const CYCLES = 6;
const SPIN_MS = 3600;
const REEL = Array.from({ length: CYCLES }, () => ONBOARDING_MOODS).flat();

/** Screen 14 — Texting persona: a slot reel spins and lands on your default mascot. */
export default function Persona() {
  const t = useTheme();
  const ob = useOB();
  const reduceMotion = useReducedMotion();
  // Static for now: the answers will decide the persona later.
  const mood = recapMood(SAMPLE_ANSWERS);
  const personaName = 'The Mysterious Ghost';
  const [landed, setLanded] = useState(reduceMotion);

  const cardW = ob.s(272);
  const cardH = ob.s(330);
  const step = ob.s(84); // distance between two balls on the reel
  const size = ob.s(74);
  const start = ONBOARDING_MOODS.indexOf('sassy'); // reel starts centered on Sassy
  const target = (CYCLES - 1) * ONBOARDING_MOODS.length + ONBOARDING_MOODS.indexOf(mood);
  /** Reel position, in balls: the ball at this index sits in the middle. */
  const pos = useSharedValue(reduceMotion ? target : start);
  /** 0 while spinning, 1 once landed: the other balls fade to gray. */
  const settle = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) return;
    // Fast spin, slowing down like a slot machine, with a tiny settle at the end.
    pos.value = withDelay(400, withTiming(target, { duration: SPIN_MS, easing: Easing.bezier(0.12, 0.7, 0.2, 1.02) }));
    const timer = setTimeout(() => {
      setLanded(true);
      settle.value = withTiming(1, { duration: 450 });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }, 400 + SPIN_MS);
    return () => clearTimeout(timer);
  }, [pos, settle, target, reduceMotion]);

  // A tick each time a ball passes the middle, like the clicks of a slot reel.
  const tick = () => Haptics.selectionAsync().catch(() => {});
  useAnimatedReaction(
    () => Math.round(pos.value),
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(tick);
    },
  );

  return (
    <OnboardingPage
      background="hero"
      primary={{ label: 'Let’s go' }}
      footer={
        <View style={{ flexDirection: 'row', gap: ob.space.md }}>
          <SecondaryButton label="Share" style={{ width: ob.s(110) }} />
          <PrimaryButton label={landed ? `Let’s go, ${PERSONA[mood].name}` : 'Spinning…'} locked={!landed} onPress={() => goNext('/onboarding/persona')} style={{ flex: 1 }} />
        </View>
      }>
      <View style={{ height: ob.title.line }}>
        <Animated.View key={landed ? 'a' : 'b'} entering={reduceMotion ? undefined : FadeIn.duration(250)}>
          <Title>{landed ? 'Meet your texting persona' : 'Finding your texting persona…'}</Title>
        </Animated.View>
      </View>

      <GlassCard radius={ob.s(36)} style={{ alignSelf: 'center', marginTop: ob.space.lg, width: cardW, height: cardH, overflow: 'hidden' }}>
        {/* Glow and rays behind the middle slot, once it lands */}
        {landed && <Rays color={MoodColors[mood]} cx={cardW / 2} cy={cardH / 2} />}

        {REEL.map((m, i) => (
          <ReelBall key={i} index={i} pos={pos} step={step} size={size} cx={cardW / 2} cy={cardH / 2}>
            <Mascot mood={m} size={size} glow={false} set="hero" gray />
            <ColorLayer settle={settle} winner={i === target}>
              <Mascot mood={m} size={size} glow={false} set="hero" />
            </ColorLayer>
          </ReelBall>
        ))}

        {/* Soft fade at the top and bottom of the window */}
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundImage: `linear-gradient(180deg, ${t.surfacePage} 0%, ${t.surfacePage}00 26%, ${t.surfacePage}00 74%, ${t.surfacePage} 100%)`,
              opacity: 0.85,
            },
          ]}
        />
      </GlassCard>

      {landed ? (
        <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(380)} style={{ marginTop: ob.space.lg, alignItems: 'center' }}>
          <Title hero>{personaName}</Title>
          <Subtitle style={{ marginTop: ob.space.xs, color: t.ink }}>…and I’m your {PERSONA[mood].name}.</Subtitle>
          <View
            style={{
              marginTop: ob.space.md,
              flexDirection: 'row',
              alignItems: 'center',
              gap: ob.s(6),
              paddingHorizontal: ob.s(12),
              paddingVertical: ob.s(7),
              borderRadius: 999,
              backgroundColor: t.row,
              borderWidth: 1.2,
              borderColor: t.rowBorder,
            }}>
            <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.inkMuted }}>Your default mood. Change it anytime.</Text>
          </View>
        </Animated.View>
      ) : (
        <View style={{ marginTop: ob.space.lg, height: ob.titleHero.line + ob.space.xs + ob.subtitle.line + ob.space.md + ob.s(32) }} />
      )}
    </OnboardingPage>
  );
}

type BallProps = { index: number; pos: SharedValue<number>; step: number; size: number; cx: number; cy: number; children: React.ReactNode };

/** One ball on the reel: smaller and fainter the further it is from the middle. */
function ReelBall({ index, pos, step, size, cx, cy, children }: BallProps) {
  const style = useAnimatedStyle(() => {
    const d = index - pos.value;
    const far = Math.min(Math.abs(d), 2.6);
    return {
      opacity: far > 2.5 ? 0 : 1 - far * 0.28,
      transform: [{ translateY: d * step }, { scale: 1.14 - far * 0.16 }],
    };
  });
  return <Animated.View style={[{ position: 'absolute', left: cx - size / 2, top: cy - size / 2, width: size, height: size }, style]}>{children}</Animated.View>;
}

/** The color version of a ball: stays for the winner, fades out for the others once landed. */
function ColorLayer({ settle, winner, children }: { settle: SharedValue<number>; winner: boolean; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => ({ opacity: winner ? 1 : 1 - settle.value }));
  return <Animated.View style={[StyleSheet.absoluteFill, style]}>{children}</Animated.View>;
}

/** The win moment: just a soft glow in the winner's color. */
function Rays({ color, cx, cy }: { color: string; cx: number; cy: number }) {
  const ob = useOB();
  const R = ob.s(100);
  return (
    <Animated.View entering={FadeIn.duration(350)} pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={{ position: 'absolute', left: cx - R, top: cy - R, width: R * 2, height: R * 2, borderRadius: R, backgroundImage: `radial-gradient(circle, ${color}55 0%, ${color}1A 45%, rgba(255,255,255,0) 70%)` }} />
    </Animated.View>
  );
}
