import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { OutgoingBubble } from '@/components/onboarding/ChatParts';
import { Mascot } from '@/components/onboarding/Mascot';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { SAMPLE_ANSWERS, recapMood } from '@/components/onboarding/recap';
import { goNext } from '@/components/onboarding/steps';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Title } from '@/components/onboarding/Typography';
import { Fonts, MoodColors, useTheme } from '@/theme';

/** Screen 19 — Your Flittry is ready: a shareable card with the persona and a first reply. */
export default function Ready() {
  const t = useTheme();
  const ob = useOB();
  const reduceMotion = useReducedMotion();
  const answers = SAMPLE_ANSWERS;
  const mood = recapMood(answers);
  const color = MoodColors[mood];
  const chips = ['Crush', 'Situationship', 'Best friends'];
  const size = ob.s(96);

  return (
    <OnboardingPage header={false} scroll={false} contentStyle={{ justifyContent: 'center' }} primary={{ label: 'Continue', onPress: () => goNext('/onboarding/ready') }}>
      <Title>Your Flittry is ready</Title>

      <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(450)}>
        <GlassCard style={{ marginTop: ob.space.lg, padding: ob.card.padding, alignItems: 'center', overflow: 'hidden' }}>
          <View style={{ position: 'absolute', top: -ob.s(40), width: ob.s(260), height: ob.s(220), borderRadius: 999, backgroundImage: `radial-gradient(ellipse, ${color}40 0%, ${color}00 70%)` }} />
          <Mascot mood={mood} set="hero" size={size} />
          <Text style={{ marginTop: ob.space.md, fontFamily: Fonts.bodyBold, fontSize: ob.s(12), letterSpacing: 1, color: t.accent }}>
            {answers.name.toUpperCase()}’S TEXTING PERSONA
          </Text>
          <Text style={{ marginTop: ob.s(4), fontFamily: Fonts.displayBold, fontSize: ob.s(26), color: t.ink, textAlign: 'center' }}>The Mysterious Ghost</Text>

          <View style={{ marginTop: ob.space.md, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: ob.s(6) }}>
            {chips.map((c) => (
              <View key={c} style={{ paddingHorizontal: ob.s(10), height: ob.s(26), justifyContent: 'center', borderRadius: 999, backgroundColor: t.bubble, borderWidth: 1, borderColor: t.rowBorder }}>
                <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(12.5), color: t.ink }}>{c}</Text>
              </View>
            ))}
          </View>
          <Text style={{ marginTop: ob.space.sm, fontFamily: Fonts.body, fontSize: ob.caption.size + 0.5, color: t.inkMuted }}>
            Hardest part: <Text style={{ fontFamily: Fonts.bodyBold, color: t.ink }}>Flirting</Text>
          </Text>

          <View style={{ marginTop: ob.space.md, alignSelf: 'stretch', padding: ob.s(14), borderRadius: ob.s(18), backgroundColor: t.row, borderWidth: 1.2, borderColor: t.rowBorder }}>
            <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(12), color: t.inkMuted }}>Your first Flittry reply</Text>
            <View style={{ alignSelf: 'flex-end', marginTop: ob.s(8) }}>
              <OutgoingBubble text="only today? 😏" />
            </View>
          </View>
        </GlassCard>
      </Animated.View>

      <Pressable accessibilityRole="button" hitSlop={10} style={{ alignSelf: 'center', marginTop: ob.space.md, flexDirection: 'row', alignItems: 'center', gap: ob.s(6) }}>
        <SymbolView name="square.and.arrow.up" size={ob.s(15)} tintColor={t.accent} />
        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.link.size, color: t.accent }}>Share my card</Text>
      </Pressable>
    </OnboardingPage>
  );
}
