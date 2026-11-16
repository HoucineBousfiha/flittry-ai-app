import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as StoreReview from 'expo-store-review';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  ZoomIn,
  useReducedMotion,
} from 'react-native-reanimated';

import { PrimaryButton } from '@/components/onboarding/Buttons';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { Title, emphasize } from '@/components/onboarding/Typography';
import { isArabicLaunch, useT } from '@/i18n';
import { markUri } from '@/lib/imagekit';
import { Fonts, useTheme } from '@/theme';
import { Text } from '@/components/AppText';

/** The next screen waits this long, so its slide-in doesn't compete with the prompt opening. */
const PROMPT_HEAD_START_MS = 600;

/**
 * Screen 18 — Review moment: star on a podium, a 5-star row, Rate App / Maybe Later.
 * Later, "Rate App" hands over to the real App Store prompt (expo-store-review).
 * Art: design/mascots/marks/rate-app.png, cut by scripts/cut-marks.py.
 */
export default function Review() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  // Starts empty, then the stars fill one by one up to 4 when the screen opens.
  const [stars, setStars] = useState(reduceMotion ? 4 : 0);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (reduceMotion || touched || stars >= 4) return;
    const timer = setTimeout(() => {
      setStars((n) => n + 1);
      // A real tap on each star (selection haptics are too faint to notice here).
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }, stars === 0 ? 400 : 140);
    return () => clearTimeout(timer);
  }, [stars, touched, reduceMotion]);
  const leaving = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const next = () => {
    clearTimeout(leaving.current);
    leaving.current = undefined;
    goNext('/onboarding/review');
  };
  const askForReview = () => {
    if (leaving.current) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    // Asked at once. iOS draws the prompt and decides if it shows (never in TestFlight, a few times a year at most).
    StoreReview.requestReview().catch(() => {});
    leaving.current = setTimeout(next, PROMPT_HEAD_START_MS);
  };

  const rate = (n: number) => {
    setTouched(true);
    setStars(n);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  };

  const heroW = ob.s(220);
  const starSize = ob.s(58);

  return (
    <OnboardingPage
      background="hero"
      header
      scroll={false}
      contentStyle={{ justifyContent: 'center' }}
      primary={{ label: tr.review.rate }}
      footer={
        <View>
          <PrimaryButton label={tr.review.rate} onPress={askForReview} style={{ height: ob.s(64) }} />
          <Pressable accessibilityRole="button" onPress={next} hitSlop={10} style={{ alignSelf: 'center', marginTop: ob.space.lg, marginBottom: ob.space.sm }}>
            <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(16), color: t.accent, textDecorationLine: 'underline' }}>{tr.review.later}</Text>
          </Pressable>
        </View>
      }>
      {/* Hero: fixed, with a soft glow behind it and a floor shadow under the podium */}
      <View style={{ alignSelf: 'center', width: heroW, height: heroW / (882 / 689) + ob.s(10), alignItems: 'center' }}>
        <View
          style={{
            position: 'absolute',
            top: heroW * 0.05,
            width: heroW * 0.9,
            height: heroW * 0.72,
            borderRadius: 999,
            backgroundImage: `radial-gradient(ellipse, ${t.scheme === 'dark' ? 'rgba(122,77,240,0.32)' : 'rgba(255,255,255,0.75)'} 0%, rgba(255,255,255,0) 70%)`,
          }}
        />
        <View
          style={{
            position: 'absolute',
            bottom: 0,
            width: heroW * 0.72,
            height: ob.s(26),
            borderRadius: 999,
            backgroundImage: 'radial-gradient(ellipse, rgba(91,57,227,0.30) 0%, rgba(91,57,227,0.12) 45%, rgba(91,57,227,0) 72%)',
          }}
        />
        <Image source={{ uri: markUri('rate-hero') }} style={{ width: heroW, height: heroW / (882 / 689) }} contentFit="contain" cachePolicy="memory-disk" />
      </View>

      <Title hero style={{ marginTop: ob.space.lg, fontSize: ob.s(38), lineHeight: ob.s(isArabicLaunch ? 54 : 42) }}>
        {emphasize(tr.review.title, { color: t.accent })}
      </Title>
      <Text style={{ marginTop: ob.space.sm, fontFamily: Fonts.bodySemi, fontSize: ob.s(18), lineHeight: ob.s(26), color: t.ink, textAlign: 'center' }}>
        {tr.review.subtitle}
      </Text>

      <Animated.View
        entering={reduceMotion ? undefined : FadeInDown.delay(300).duration(400)}
        style={{ marginTop: ob.space.xl + ob.space.sm, flexDirection: 'row', justifyContent: 'center', gap: ob.s(4) }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} accessibilityRole="button" accessibilityLabel={tr.review.stars(n)} accessibilityState={{ selected: n <= stars }} hitSlop={4} onPress={() => rate(n)}>
            <Animated.View key={`${n}-${n <= stars}`} entering={reduceMotion || n > stars ? undefined : ZoomIn.duration(150).easing(Easing.out(Easing.cubic))}>
              <Image
                source={{ uri: (n <= stars ? markUri('star-gold') : markUri('star-empty-v3', 2)) }}
                style={{ width: starSize, height: starSize / (190 / 183) }}
                contentFit="contain"
                cachePolicy="memory-disk"
              />
            </Animated.View>
          </Pressable>
        ))}
      </Animated.View>
    </OnboardingPage>
  );
}
