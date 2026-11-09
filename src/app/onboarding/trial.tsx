import { Image } from 'expo-image';
import { Text, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { TrialFooter } from '@/components/onboarding/TrialFooter';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { markUri } from '@/lib/imagekit';
import { Fonts, useTheme } from '@/theme';

const TIMELINE: { day: string; title: string; text: string }[] = [
  { day: '1', title: 'Today', text: 'Full access to everything.' },
  { day: '5', title: 'Day 5', text: 'We’ll send you a friendly reminder.' },
  { day: '7', title: 'Day 7', text: 'Your plan starts. Cancel anytime before.' },
];

/** Screen 23 — Trial reminder: how the 7 free days work. */
export default function Trial() {
  const t = useTheme();
  const ob = useOB();
  const reduceMotion = useReducedMotion();
  const dot = ob.s(44);

  return (
    <OnboardingPage header={false} scroll={false} contentStyle={{ justifyContent: 'center' }} primary={{ label: 'Try for $0.00' }} footer={<TrialFooter label="Try for $0.00" onPress={() => goNext('/onboarding/trial')} />}>
      <Title hero>Don’t worry</Title>
      <Subtitle style={{ marginTop: ob.space.xs }}>{'We’ll send you a reminder before\nyour free trial ends'}</Subtitle>

      <View style={{ marginTop: ob.space.xl }}>
        <GlassCard style={{ padding: ob.card.padding, paddingBottom: ob.space.xl }}>
          {TIMELINE.map((step, i) => (
            <Animated.View key={step.title} entering={reduceMotion ? undefined : FadeInDown.delay(150 + i * 180).duration(380)} style={{ flexDirection: 'row', gap: ob.s(14) }}>
              <View style={{ alignItems: 'center' }}>
                <Image source={{ uri: markUri(`num-${step.day}`) }} style={{ width: dot, height: dot }} contentFit="contain" cachePolicy="memory-disk" />
                {i < TIMELINE.length - 1 && <View style={{ width: 2, flex: 1, minHeight: ob.s(22), backgroundColor: t.rowSelectedBorder, opacity: 0.5 }} />}
              </View>
              <View style={{ flex: 1, paddingTop: ob.s(2), paddingBottom: i < TIMELINE.length - 1 ? ob.space.md : 0 }}>
                <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(18), color: t.ink }}>{step.title}</Text>
                <Text style={{ marginTop: ob.s(2), fontFamily: Fonts.body, fontSize: ob.s(14.5), lineHeight: ob.s(20), color: t.inkMuted }}>{step.text}</Text>
              </View>
            </Animated.View>
          ))}
        </GlassCard>
      </View>
    </OnboardingPage>
  );
}
