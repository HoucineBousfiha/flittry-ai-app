import { Image } from 'expo-image';
import { View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { TrialFooter } from '@/components/onboarding/TrialFooter';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import { markUri } from '@/lib/imagekit';
import { paywallPrices, usePlan } from '@/lib/purchases';
import { Fonts, useTheme } from '@/theme';
import { Text } from '@/components/AppText';

const TIMELINE = [
  { day: '1', id: 'today' },
  { day: '5', id: 'dayFive' },
  { day: '7', id: 'daySeven' },
] as const;

/** Screen 23 — Trial reminder: how the 7 free days work. */
export default function Trial() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const dot = ob.s(44);
  // Day 7 says what is charged, in the App Store's own price (3.1.2(c)).
  const prices = paywallPrices(usePlan().packages);

  return (
    <OnboardingPage header={false} scroll={false} contentStyle={{ justifyContent: 'center' }} primary={{ label: tr.common.continue }} footer={<TrialFooter label={tr.common.continue} onPress={() => goNext('/onboarding/trial')} />}>
      <Title hero>{tr.trial.title}</Title>
      <Subtitle style={{ marginTop: ob.space.xs }}>{tr.trial.subtitle}</Subtitle>

      <View style={{ marginTop: ob.space.xl }}>
        <GlassCard style={{ padding: ob.card.padding, paddingBottom: ob.space.xl }}>
          {TIMELINE.map((step, i) => (
            <Animated.View key={step.id} entering={reduceMotion ? undefined : FadeInDown.delay(150 + i * 180).duration(380)} style={{ flexDirection: 'row', gap: ob.s(14) }}>
              <View style={{ alignItems: 'center' }}>
                <Image source={{ uri: markUri(`num-${step.day}`) }} style={{ width: dot, height: dot }} contentFit="contain" cachePolicy="memory-disk" />
                {i < TIMELINE.length - 1 && <View style={{ width: 2, flex: 1, minHeight: ob.s(22), backgroundColor: t.rowSelectedBorder, opacity: 0.5 }} />}
              </View>
              <View style={{ flex: 1, paddingTop: ob.s(2), paddingBottom: i < TIMELINE.length - 1 ? ob.space.md : 0 }}>
                <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(18), color: t.ink }}>{tr.trial[step.id].title}</Text>
                <Text style={{ marginTop: ob.s(2), fontFamily: Fonts.body, fontSize: ob.s(14.5), lineHeight: ob.s(20), color: t.inkMuted }}>{step.id === 'daySeven' ? tr.trial.daySeven.text(prices.yearly) : tr.trial[step.id].text}</Text>
              </View>
            </Animated.View>
          ))}
        </GlassCard>
      </View>
    </OnboardingPage>
  );
}
