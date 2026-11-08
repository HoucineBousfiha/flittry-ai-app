import { Text, View } from 'react-native';
import Animated, { ZoomIn, useReducedMotion } from 'react-native-reanimated';

import { Mascot } from '@/components/onboarding/Mascot';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { PERSONA, SAMPLE_ANSWERS, recapMood } from '@/components/onboarding/recap';
import { Sparkle } from '@/components/onboarding/Sparkle';
import { goNext } from '@/components/onboarding/steps';
import { CheckBadge, GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { TrialFooter } from '@/components/onboarding/TrialFooter';
import { Title } from '@/components/onboarding/Typography';
import { Fonts, useTheme } from '@/theme';

/** Screen 22 — You're all set: what's ready, and the free days. */
export default function AllSet() {
  const t = useTheme();
  const ob = useOB();
  const reduceMotion = useReducedMotion();
  const mood = recapMood(SAMPLE_ANSWERS);
  const size = ob.s(110);

  const rows: { label: string; right?: React.ReactNode }[] = [
    { label: 'Keyboard set up' },
    { label: `Your default mood: ${PERSONA[mood].name}`, right: <Mascot mood={mood} set="hero" size={ob.s(26)} glow={false} /> },
    { label: 'Your languages', right: <Text style={{ fontFamily: Fonts.body, fontSize: ob.caption.size, color: t.inkMuted }}>English, French</Text> },
  ];

  return (
    <OnboardingPage
      background="hero"
      header={false}
      scroll={false}
      contentStyle={{ justifyContent: 'center' }}
      primary={{ label: 'Continue' }}
      footer={<TrialFooter onPress={() => goNext('/onboarding/all-set')} />}>
      <View style={{ alignSelf: 'center', width: size * 1.6, height: size * 1.25, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View entering={reduceMotion ? undefined : ZoomIn.springify().damping(12)}>
          <Mascot mood={mood} set="hero" size={size} />
        </Animated.View>
        <Sparkle size={ob.s(18)} color={t.icon} style={{ position: 'absolute', top: ob.s(6), right: ob.s(34) }} />
        <Sparkle size={ob.s(12)} color={t.icon} style={{ position: 'absolute', top: ob.s(30), left: ob.s(20) }} />
        <Sparkle size={ob.s(10)} color={t.icon} style={{ position: 'absolute', bottom: ob.s(20), right: ob.s(16) }} />
      </View>
      <Title hero style={{ marginTop: ob.space.sm }}>You’re all set!</Title>

      <GlassCard style={{ marginTop: ob.space.lg, paddingHorizontal: ob.card.padding, paddingVertical: ob.s(6) }}>
        {rows.map((r, i) => (
          <View key={r.label} style={{ height: ob.s(50), flexDirection: 'row', alignItems: 'center', gap: ob.s(12), borderTopWidth: i ? 1 : 0, borderTopColor: t.divider }}>
            <CheckBadge size={ob.s(22)} />
            <Text style={{ flex: 1, fontFamily: Fonts.bodySemi, fontSize: ob.s(15.5), color: t.ink }}>{r.label}</Text>
            {r.right}
          </View>
        ))}
      </GlassCard>

      <Text style={{ marginTop: ob.space.lg, fontFamily: Fonts.bodyBold, fontSize: ob.s(16), lineHeight: ob.s(22), color: t.ink, textAlign: 'center' }}>
        Your 7 free days are ready, with full access to every mood.
      </Text>
    </OnboardingPage>
  );
}
