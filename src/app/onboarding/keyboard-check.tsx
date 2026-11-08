import { router, useNavigation } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { Mascot } from '@/components/onboarding/Mascot';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { Title } from '@/components/onboarding/Typography';
import { Fonts, MoodColors, useTheme } from '@/theme';

/**
 * Screen 17 — Keyboard check. For now it unlocks once something is typed; real detection
 * of the Flittry keyboard comes with the keyboard extension.
 */
export default function KeyboardCheck() {
  const t = useTheme();
  const ob = useOB();
  const reduceMotion = useReducedMotion();
  const [text, setText] = useState('');
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const navigation = useNavigation();
  const next = () => goNext('/onboarding/keyboard-check');
  const typed = text.trim().length > 0;

  // Open the keyboard after the page has slid in.
  useEffect(() => {
    const focus = () => input.current?.focus();
    const fallback = setTimeout(focus, 600);
    const off = navigation.addListener('transitionEnd' as never, ((e: { data: { closing: boolean } }) => {
      clearTimeout(fallback);
      if (!e.data.closing) focus();
    }) as never);
    return () => {
      clearTimeout(fallback);
      off();
    };
  }, [navigation]);

  // A soft ring pulsing around the mascot while it waits.
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (!reduceMotion) pulse.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }), -1, false);
  }, [pulse, reduceMotion]);
  const ring = useAnimatedStyle(() => ({ opacity: 0.6 * (1 - pulse.value), transform: [{ scale: 1 + pulse.value * 0.45 }] }));

  const size = ob.s(76);
  const ringSize = ob.s(112);

  return (
    <OnboardingPage
      avoidKeyboard
      header={false}
      scroll={false}
      contentStyle={{ paddingTop: ob.space.md }}
      onSkip={next}
      primary={{ label: typed ? 'Continue' : 'Type something to test', locked: !typed, onPress: next }}>
      <Title>Let’s make sure it works</Title>
      <View
        style={{
          alignSelf: 'center',
          marginTop: ob.space.sm,
          height: ob.s(32),
          paddingHorizontal: ob.s(14),
          flexDirection: 'row',
          alignItems: 'center',
          gap: ob.s(6),
          borderRadius: 999,
          backgroundColor: t.row,
          borderWidth: 1.2,
          borderColor: t.rowBorder,
        }}>
        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.caption.size + 1, color: t.accent }}>Tap</Text>
        <SymbolView name="globe" size={ob.s(15)} tintColor={t.icon} />
        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.caption.size + 1, color: t.accent }}>and choose Flittry</Text>
      </View>

      <TextInput
        ref={input}
        value={text}
        onChangeText={setText}
        placeholder="Say hi to Flittry…"
        placeholderTextColor={t.inkSoft}
        selectionColor={t.violetDeep}
        accessibilityLabel="Test field"
        style={{
          marginTop: ob.space.md,
          height: ob.s(54),
          paddingHorizontal: ob.row.padding,
          borderRadius: ob.row.radius,
          fontFamily: Fonts.body,
          fontSize: ob.s(17),
          color: t.ink,
          backgroundColor: t.bubble,
          borderWidth: 1.2,
          borderColor: t.rowBorder,
          boxShadow: t.rowShadow,
        }}
      />

      <View style={{ marginTop: ob.space.lg, alignItems: 'center' }}>
        <View style={{ width: ringSize, height: ringSize, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View style={[{ position: 'absolute', width: ringSize, height: ringSize, borderRadius: ringSize / 2, borderWidth: 2, borderColor: MoodColors.sassy }, ring]} />
          <Mascot mood="sassy" set="hero" size={size} glow={false} />
        </View>
        <Text style={{ marginTop: ob.space.sm, fontFamily: Fonts.display, fontSize: ob.s(18), color: t.ink }}>{typed ? 'Nice, keep going!' : 'Waiting for Flittry…'}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/onboarding/aha')}
          style={({ pressed }) => ({
            marginTop: ob.space.sm,
            height: ob.s(36),
            paddingHorizontal: ob.s(16),
            flexDirection: 'row',
            alignItems: 'center',
            gap: ob.s(6),
            borderRadius: 999,
            borderWidth: 1.2,
            borderColor: t.accent,
            backgroundColor: t.bubble,
            opacity: pressed ? 0.7 : 1,
          })}>
          <SymbolView name="play.fill" size={ob.s(12)} tintColor={t.accent} />
          <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(14), color: t.accent }}>See demo</Text>
        </Pressable>
      </View>
    </OnboardingPage>
  );
}
