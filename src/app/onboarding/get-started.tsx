import { View } from 'react-native';

import { BrandHeader } from '@/components/onboarding/BrandHeader';
import { LanguagePicker } from '@/components/onboarding/LanguagePicker';
import { LivingBackdrop } from '@/components/onboarding/LivingBackdrop';
import { MascotCluster } from '@/components/onboarding/MascotCluster';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { useT } from '@/i18n';

/** Screen 1 — Get started. */
export default function GetStarted() {
  const ob = useOB();
  const tr = useT();

  return (
    <OnboardingPage
      background="hero"
      backdrop={<LivingBackdrop />}
      header={false}
      linkSlot={56}
      scroll={false}
      contentStyle={{ paddingTop: ob.space.md }}
      primary={{ label: tr.getStarted.start, onPress: () => goNext('/onboarding/get-started') }}
      secondary={{ prefix: tr.getStarted.haveAccount, label: tr.getStarted.logIn }}>
      <LanguagePicker />

      {/* Mascots fill the space between the language pill and the wordmark, scaled to fit. */}
      <View style={{ flex: 1, marginVertical: ob.space.md, marginHorizontal: -ob.gutter / 2 }}>
        <MascotCluster />
      </View>

      <BrandHeader size="hero" style={{ marginBottom: ob.space.xxl }} />
    </OnboardingPage>
  );
}
