import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { HandDrawnCircle } from '@/components/onboarding/HandDrawnCircle';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { StareChat } from '@/components/onboarding/StareChat';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';

/** When the chat comes in, after the question at the top. */
const CHAT_MS = 250;
/** When "We’ve all been here." comes in, once the chat has started; the button opens with it. */
const LINE_MS = 1300;

/**
 * Screen 3 — The Stare: an animated flashback of a chat you didn't know how to answer. No Flittry
 * logo: first the question ("Stuck on a reply?"), then the chat, then "We’ve all been here.", and
 * only then the button opens.
 */
export default function Stare() {
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const [ready, setReady] = useState(reduceMotion);
  const next = () => goNext('/onboarding/stare');

  useEffect(() => {
    if (reduceMotion) return;
    const timer = setTimeout(() => setReady(true), LINE_MS + 300);
    return () => clearTimeout(timer);
  }, [reduceMotion]);

  return (
    <OnboardingPage header={false} scroll={false} primary={{ label: tr.stare.cta, onPress: next, locked: !ready && !reduceMotion }} contentStyle={{ paddingTop: ob.space.md, paddingBottom: ob.space.xl, justifyContent: 'center' }}>
      <Title hero>{tr.stare.headline}</Title>
      <Subtitle style={{ marginTop: ob.space.xs }}>{tr.stare.headlineSub}</Subtitle>

      {/* The chat takes the free height, so spacing stays even on every phone size. */}
      <Animated.View entering={reduceMotion ? undefined : FadeIn.delay(CHAT_MS).duration(400)} style={{ flex: 1, maxHeight: ob.s(380), marginTop: ob.space.lg }}>
        <StareChat style={{ flex: 1 }} />
      </Animated.View>

      <Animated.View entering={reduceMotion ? undefined : FadeInDown.delay(LINE_MS).duration(400)}>
        {/* "We’ve all been here." with a marker circle drawn around "here." */}
        <View style={{ flexDirection: 'row', alignSelf: 'center', alignItems: 'flex-end', marginTop: ob.s(34) }}>
          <Title>{tr.stare.titleStart}</Title>
          <View style={{ marginLeft: ob.s(14) }}>
            <Title>{tr.stare.titleCircled}</Title>
            <HandDrawnCircle delay={reduceMotion ? 0 : LINE_MS + 350} style={{ top: -ob.s(9), bottom: -ob.s(7), left: -ob.s(10), right: -ob.s(10) }} />
          </View>
        </View>
        <Subtitle style={{ marginTop: ob.space.sm, alignSelf: 'center', maxWidth: ob.s(300) }}>{tr.stare.subtitle}</Subtitle>
      </Animated.View>
    </OnboardingPage>
  );
}
