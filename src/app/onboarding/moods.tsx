import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { MoodsPlayground } from '@/components/onboarding/MoodsPlayground';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { Sparkle } from '@/components/onboarding/Sparkle';
import { goNext } from '@/components/onboarding/steps';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import { Fonts, useTheme, type MoodId } from '@/theme';

/** How long they get to play before the button appears. */
const BUTTON_AFTER_MS = 2500;

/** Screen 4 — Meet the Moods: a shake (or a tap) wakes them, then they can be played with. */
export default function Moods() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const [awake, setAwake] = useState(false);
  const [ready, setReady] = useState(false);
  const [greeting, setGreeting] = useState<{ mood: MoodId; at: number } | null>(null);
  const [screenReader, setScreenReader] = useState(false);

  // A shake can't be done with VoiceOver, so the button must not lock those users out.
  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(setScreenReader);
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReader);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!awake) return;
    const timer = setTimeout(() => setReady(true), BUTTON_AFTER_MS);
    return () => clearTimeout(timer);
  }, [awake]);

  const unlocked = ready || screenReader;

  return (
    <OnboardingPage
      background="hero"
      scroll={false}
      contentStyle={{ paddingTop: ob.space.lg }}
      primary={{ label: unlocked ? tr.meetMoods.cta : tr.meetMoods.wakeFirst, locked: !unlocked, onPress: () => goNext('/onboarding/moods') }}
      secondary={{ label: tr.meetMoods.learn }}>
      <MoodsPlayground onFirstWake={() => setAwake(true)} onGreet={(mood) => setGreeting({ mood, at: Date.now() })} />

      <View pointerEvents="none">
        <Title hero>{tr.meetMoods.title}</Title>
        {!awake ? (
          <GlassCard style={{ alignSelf: 'center', marginTop: ob.space.xl, width: ob.s(236), paddingVertical: ob.space.xl, alignItems: 'center' }}>
            <ShakingPhone />
            <Text style={{ marginTop: ob.space.md, fontFamily: Fonts.bodyBold, fontSize: ob.subtitle.size, lineHeight: ob.subtitle.line, color: t.ink, textAlign: 'center' }}>
              {tr.meetMoods.shake}
            </Text>
          </GlassCard>
        ) : (
          <Animated.View key={greeting?.at ?? 'hint'} entering={FadeIn.duration(180)} style={{ alignSelf: 'center', marginTop: ob.space.md, maxWidth: ob.content, paddingHorizontal: ob.s(14), paddingVertical: ob.s(10), borderRadius: ob.s(18), backgroundColor: t.bubble, borderWidth: 1.2, borderColor: t.rowBorder, boxShadow: t.rowShadow }}>
            <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(16), lineHeight: ob.s(22), color: t.ink, textAlign: 'center' }}>
              {greeting ? (
                <>
                  <Text style={{ fontFamily: Fonts.bodyBold }}>{tr.moods[greeting.mood]}: </Text>
                  {tr.meetMoods.greetings[greeting.mood]}
                </>
              ) : (
                tr.meetMoods.playHint
              )}
            </Text>
          </Animated.View>
        )}
      </View>
    </OnboardingPage>
  );
}

/** The phone illustration, gently shaking. */
function ShakingPhone() {
  const t = useTheme();
  const ob = useOB();
  const reduceMotion = useReducedMotion();
  const tilt = useSharedValue(0);
  useEffect(() => {
    if (!reduceMotion) tilt.set(withRepeat(withTiming(1, { duration: 140, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [tilt, reduceMotion]);
  const wobble = useAnimatedStyle(() => ({ transform: [{ rotate: `${8 + tilt.value * 8}deg` }] }));

  return (
    <View style={{ width: ob.s(140), height: ob.s(124), alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={wobble}>
        <SymbolView name="iphone.gen3" size={ob.s(110)} weight="ultraLight" tintColor={t.icon} style={{ width: ob.s(110), height: ob.s(110) }} />
      </Animated.View>
      <Sparkle size={ob.s(18)} color={t.lavender} style={{ position: 'absolute' }} />
      <SymbolView name="wave.3.left" size={ob.s(22)} weight="light" tintColor={t.icon} style={{ position: 'absolute', left: -ob.s(2), top: ob.s(36) }} />
      <SymbolView name="wave.3.right" size={ob.s(22)} weight="light" tintColor={t.icon} style={{ position: 'absolute', right: -ob.s(4), top: ob.s(44) }} />
    </View>
  );
}
