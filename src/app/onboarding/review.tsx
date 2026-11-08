import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn, useReducedMotion } from 'react-native-reanimated';

import { MascotCluster } from '@/components/onboarding/MascotCluster';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { Sparkle } from '@/components/onboarding/Sparkle';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { Title } from '@/components/onboarding/Typography';
import { Fonts, useTheme } from '@/theme';

/** iOS system blue, as in the native rating prompt. */
const SYSTEM_BLUE = '#0A84FF';

/**
 * Screen 18 — Review moment. A rating card in the style of the iOS prompt; later the
 * stars hand over to the real App Store review prompt (expo-store-review).
 */
export default function Review() {
  const t = useTheme();
  const ob = useOB();
  const reduceMotion = useReducedMotion();
  const [stars, setStars] = useState(0);
  const next = () => goNext('/onboarding/review');

  const rate = (n: number) => {
    setStars(n);
    Haptics.selectionAsync().catch(() => {});
    setTimeout(next, 650);
  };

  const divider = { height: 1, alignSelf: 'stretch' as const, backgroundColor: t.divider };

  return (
    <OnboardingPage background="hero" header={false} scroll={false} contentStyle={{ justifyContent: 'center' }} primary={{ label: '' }} footer={<View />}>
      <View style={{ height: ob.s(220) }}>
        <MascotCluster />
      </View>
      <Title hero style={{ marginTop: ob.space.md }}>{'Did we just become\nbest friends? 🥺'}</Title>

      <Animated.View
        entering={reduceMotion ? undefined : FadeInDown.delay(500).duration(400)}
        style={{
          alignSelf: 'center',
          marginTop: ob.space.xl,
          width: ob.s(270),
          borderRadius: ob.s(18),
          alignItems: 'center',
          paddingTop: ob.s(16),
          backgroundColor: t.bubble,
          borderWidth: 1,
          borderColor: t.rowBorder,
          boxShadow: '0 12px 30px rgba(42,27,94,0.18)',
        }}>
        <View style={{ width: ob.s(48), height: ob.s(48), borderRadius: ob.s(12), alignItems: 'center', justifyContent: 'center', backgroundImage: t.primaryGradient }}>
          <Sparkle size={ob.s(24)} color="#FFFFFF" />
        </View>
        <Text style={{ marginTop: ob.s(10), fontFamily: Fonts.bodyBold, fontSize: ob.s(17), color: t.ink }}>Enjoying Flittry?</Text>
        <Text style={{ marginTop: ob.s(2), marginBottom: ob.s(12), fontFamily: Fonts.body, fontSize: ob.caption.size + 0.5, color: t.inkMuted, textAlign: 'center' }}>
          Tap a star to rate it on the{'\n'}App Store.
        </Text>
        <View style={divider} />
        <View style={{ flexDirection: 'row', gap: ob.s(14), paddingVertical: ob.s(12) }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`} hitSlop={6} onPress={() => rate(n)}>
              {n <= stars ? (
                <Animated.View entering={reduceMotion ? undefined : ZoomIn.duration(180)}>
                  <SymbolView name="star.fill" size={ob.s(26)} tintColor={SYSTEM_BLUE} />
                </Animated.View>
              ) : (
                <SymbolView name="star" size={ob.s(26)} tintColor={SYSTEM_BLUE} />
              )}
            </Pressable>
          ))}
        </View>
        <View style={divider} />
        <Pressable accessibilityRole="button" onPress={next} style={{ alignSelf: 'stretch', alignItems: 'center', paddingVertical: ob.s(12) }}>
          <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(17), color: SYSTEM_BLUE }}>Not Now</Text>
        </Pressable>
      </Animated.View>
    </OnboardingPage>
  );
}
