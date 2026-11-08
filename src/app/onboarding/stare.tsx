import { View } from 'react-native';

import { HandDrawnCircle } from '@/components/onboarding/HandDrawnCircle';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { StareChat } from '@/components/onboarding/StareChat';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';

/** Screen 3 — The Stare: an animated flashback of a chat you didn't know how to answer. */
export default function Stare() {
  const ob = useOB();
  const next = () => goNext('/onboarding/stare');

  return (
    <OnboardingPage scroll={false} primary={{ label: 'Ugh, too real', onPress: next }} contentStyle={{ paddingTop: ob.space.xl, paddingBottom: ob.space.xl, justifyContent: 'center' }}>
      {/* The chat takes the free height, so spacing stays even on every phone size. */}
      <StareChat style={{ flex: 1, maxHeight: ob.s(380) }} />

      {/* "We’ve all been here." with a marker circle drawn around "here." */}
      <View style={{ flexDirection: 'row', alignSelf: 'center', alignItems: 'flex-end', marginTop: ob.s(38) }}>
        <Title>We’ve all been</Title>
        <View style={{ marginLeft: ob.s(14) }}>
          <Title>here.</Title>
          <HandDrawnCircle style={{ top: -ob.s(9), bottom: -ob.s(7), left: -ob.s(10), right: -ob.s(10) }} />
        </View>
      </View>
      <Subtitle style={{ marginTop: ob.space.sm, alignSelf: 'center', maxWidth: ob.s(300) }}>
        Typing, deleting, typing again… and still no idea what to say.
      </Subtitle>
    </OnboardingPage>
  );
}
