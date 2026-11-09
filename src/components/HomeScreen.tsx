import { View } from 'react-native';

import { useAnswers } from '@/components/onboarding/answers';
import { BrandHeader } from '@/components/onboarding/BrandHeader';
import { Mascot } from '@/components/onboarding/Mascot';
import { chosenMood } from '@/components/onboarding/recap';
import { Screen } from '@/components/onboarding/Screen';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';

/**
 * Home: simple for now, greets the user with their mascot. Mood, keyboard status and test area
 * come later. Also drawn under the paywall, so it is already there when the paywall slides away.
 */
export function HomeScreen() {
  const ob = useOB();
  const tr = useT();
  const answers = useAnswers();
  const mood = chosenMood(answers);

  return (
    <Screen gutterPt={ob.gutter}>
      <View style={{ alignItems: 'center', paddingTop: ob.space.md }}>
        <BrandHeader />
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Mascot mood={mood} set="hero" size={ob.s(170)} />
        <Title hero style={{ marginTop: ob.space.xl }}>{tr.home.hi(answers.name)}</Title>
        <Subtitle style={{ marginTop: ob.space.xs }}>{tr.home.ready(tr.moods[mood])}</Subtitle>
      </View>
    </Screen>
  );
}
