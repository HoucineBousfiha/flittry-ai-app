import { Image } from 'expo-image';
import { useEffect } from 'react';
import { Linking, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';

import { Mascot } from '@/components/onboarding/Mascot';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { useAnswers } from '@/components/onboarding/answers';
import { chosenMood } from '@/components/onboarding/recap';
import { Sparkle } from '@/components/onboarding/Sparkle';
import { goNext } from '@/components/onboarding/steps';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { TrialFooter } from '@/components/onboarding/TrialFooter';
import { Title } from '@/components/onboarding/Typography';
import { useLanguage, useT } from '@/i18n';
import { allSetMascotUri, markUri } from '@/lib/imagekit';
import { useKeyboardStatus } from '@/lib/keyboard';
import { Fonts, MoodColors, useTheme, type MoodId } from '@/theme';
import { Text } from '@/components/AppText';

/** You're all set: the user's mascot with a crown and a thumbs up, and what's ready. */
export default function AllSet() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const answers = useAnswers();
  const mood = chosenMood(answers);
  const appLanguage = useLanguage();
  // Skipped languages: Flittry writes in the app language (as the keyboard and the backend do).
  const languages = (answers.languages.length ? answers.languages : [appLanguage]).map((code) => tr.languageNames[code]).join(tr.allSet.list);
  const next = () => goNext('/onboarding/all-set');
  const heroH = ob.s(178);
  const heroW = heroH * 1.09;
  // Checked only when the keyboard is added AND has Full Access (both asked on the setup screen).
  // Read again each time the user comes back from iOS Settings, so the row updates by itself.
  const keyboard = useKeyboardStatus();
  const keyboardReady = keyboard.added && keyboard.fullAccess === true;
  const finishLater = <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.accent }}>{tr.allSet.finishLater}</Text>;
  const openSettings = () => Linking.openSettings().catch(() => {});

  const rows: { label: string; mark?: string; right?: React.ReactNode; onPress?: () => void }[] = [
    keyboardReady
      ? { label: tr.allSet.keyboard }
      : { label: keyboard.added ? tr.allSet.keyboardNoAccess : tr.allSet.keyboardMissing, mark: 'alert-gray', right: finishLater, onPress: openSettings },
    { label: tr.allSet.defaultMood(tr.moods[mood]), right: <Mascot mood={mood} set="hero" size={ob.s(26)} glow={false} /> },
    { label: tr.allSet.languages, right: <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.ink }}>{languages}</Text> },
  ];

  return (
    <OnboardingPage
      header={false}
      backdrop={<AliveBackdrop mood={mood} />}
      // Equal gaps around the three blocks (mascot, text, list); scrolls on small phones.
      contentStyle={{ justifyContent: 'space-evenly', paddingVertical: 0 }}
      primary={{ label: tr.common.continue }}
      footer={<TrialFooter label={tr.common.continue} onPress={next} />}>
      {/* Mascot, fixed, on a soft glow in its color with a floor shadow */}
      <View style={{ alignSelf: 'center', width: heroW, height: heroH, alignItems: 'center' }}>
        <View style={{ position: 'absolute', top: -heroH * 0.1, width: heroW * 1.25, height: heroH * 1.2, borderRadius: 999, backgroundImage: `radial-gradient(ellipse, ${MoodColors[mood]}40 0%, ${MoodColors[mood]}00 70%)` }} />
        <View style={{ position: 'absolute', bottom: -ob.s(6), width: heroW * 0.6, height: ob.s(22), borderRadius: 999, backgroundImage: `radial-gradient(ellipse, ${t.accent}66 0%, ${t.accent}00 72%)` }} />
        <Image source={{ uri: allSetMascotUri(mood) }} style={{ width: heroW, height: heroH }} contentFit="contain" cachePolicy="memory-disk" />
      </View>

      <View>
        <Title hero>{answers.name ? tr.allSet.titleName(answers.name) : tr.allSet.title}</Title>
        <Text style={{ marginTop: ob.s(8), fontFamily: Fonts.bodySemi, fontSize: ob.s(19), lineHeight: ob.s(25), color: t.ink, textAlign: 'center' }}>{tr.allSet.subtitle}</Text>
      </View>

      <View>
        <Text style={{ marginBottom: ob.space.md, fontFamily: Fonts.bodyBold, fontSize: ob.s(20), lineHeight: ob.s(27), color: t.ink, textAlign: 'center' }}>
          {tr.allSet.trial}
        </Text>
        <GlassCard radius={ob.s(20)} style={{ paddingHorizontal: ob.card.padding, paddingVertical: ob.s(4) }}>
          {rows.map((r, i) => (
            // A row still to finish opens iOS Settings (Flittry → Keyboards).
            <Pressable
              key={r.label}
              disabled={!r.onPress}
              onPress={r.onPress}
              accessibilityRole={r.onPress ? 'button' : undefined}
              style={({ pressed }) => ({ height: ob.s(50), flexDirection: 'row', alignItems: 'center', gap: ob.s(12), borderTopWidth: i ? 1 : 0, borderTopColor: t.divider, opacity: pressed ? 0.6 : 1 })}>
              <Image source={{ uri: markUri(r.mark ?? 'check-badge') }} style={{ width: ob.s(30), height: ob.s(30) }} contentFit="contain" cachePolicy="memory-disk" />
              <Text numberOfLines={1} style={{ flex: 1, fontFamily: Fonts.bodySemi, fontSize: ob.s(16), color: t.ink }}>{r.label}</Text>
              {r.right}
            </Pressable>
          ))}
        </GlassCard>
      </View>
    </OnboardingPage>
  );
}

/** A sparkle that slowly fades in and out. */
function Twinkle({ left, top, size, color, delay }: { left: number; top: number; size: number; color: string; delay: number }) {
  const reduceMotion = useReducedMotion();
  const p = useSharedValue(reduceMotion ? 1 : 0.25);
  useEffect(() => {
    if (!reduceMotion) p.set(withDelay(delay, withRepeat(withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.sin) }), -1, true)));
  }, [p, delay, reduceMotion]);
  const glow = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ scale: 0.8 + p.value * 0.25 }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left, top }, glow]}>
      <Sparkle size={size} color={color} />
    </Animated.View>
  );
}

/** The living layer behind the screen: twinkling sparkles, some in the mascot's color. */
function AliveBackdrop({ mood }: { mood: MoodId }) {
  const t = useTheme();
  const ob = useOB();
  const { width: W, height: H } = useWindowDimensions();
  const c = MoodColors[mood];
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      <Twinkle left={W * 0.1} top={H * 0.15} size={ob.s(16)} color={t.icon} delay={0} />
      <Twinkle left={W * 0.86} top={H * 0.13} size={ob.s(12)} color={c} delay={500} />
      <Twinkle left={W * 0.9} top={H * 0.31} size={ob.s(18)} color={t.icon} delay={900} />
      <Twinkle left={W * 0.06} top={H * 0.36} size={ob.s(11)} color={c} delay={300} />
    </View>
  );
}
