import { View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { AiDisclosure, AiPrivacyLink } from '@/components/aiConsent/AiConsent';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { getAnswers } from '@/components/onboarding/answers';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import { setAiConsent } from '@/lib/aiConsent';
import { requestRecap } from '@/lib/onboardingAi';
import { Fonts, useTheme } from '@/theme';
import { Text } from '@/components/AppText';

/**
 * Flittry writes with AI (App Store 5.1.1(i), 5.1.2(i)): right after the last question and before
 * "This is you, texting" (written with AI from the answers), what is sent,
 * to OpenAI, what never is, and how it's protected; then the user's choice. "I agree" allows it;
 * "Not now" is fine too: nothing goes to OpenAI, and the first AI action asks again (the app's
 * `AiConsentSheet`, the keyboard's consent card).
 */
export default function AiConsent() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const s = tr.aiConsent;
  const reduceMotion = useReducedMotion();
  const decide = (given: boolean) => {
    setAiConsent(given);
    // Every answer is in: the recap starts at once, so it's often ready on the next screen.
    if (given) requestRecap(getAnswers());
    goNext('/onboarding/ai-consent');
  };

  return (
    <OnboardingPage
      align="top"
      contentStyle={{ paddingTop: ob.space.md }}
      primary={{ label: s.agree, onPress: () => decide(true) }}
      secondary={{ label: s.notNow, onPress: () => decide(false) }}>
      <Title>{s.title}</Title>
      <Subtitle style={{ marginTop: ob.space.xs }}>{s.subtitle}</Subtitle>
      <Animated.View entering={reduceMotion ? undefined : FadeInDown.delay(120).duration(320)} style={{ marginTop: ob.space.lg }}>
        <AiDisclosure />
      </Animated.View>
      <View style={{ marginTop: ob.space.md, alignItems: 'center' }}>
        <Text style={{ fontFamily: Fonts.body, fontSize: ob.caption.size, lineHeight: ob.caption.line, color: t.inkMuted, textAlign: 'center' }}>{s.choice}</Text>
        <AiPrivacyLink />
      </View>
    </OnboardingPage>
  );
}
