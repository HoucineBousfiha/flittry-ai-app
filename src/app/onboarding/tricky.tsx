import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { saveAnswers } from '@/components/onboarding/answers';
import { goNext } from '@/components/onboarding/steps';
import { OptionRow } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';

const OPTIONS = ['overthink', 'fast', 'ghost', 'glowup'] as const;

/** Screen 9 — Tricky texts. */
export default function Tricky() {
  const ob = useOB();
  const tr = useT();
  const [picked, setPicked] = useState<(typeof OPTIONS)[number] | null>(null);
  // Screen 10 depends on this answer ("Leave them on read" is the default next step).
  const next = () => {
    if (picked) saveAnswers({ tricky: picked });
    if (picked === 'overthink') router.push('/onboarding/overthinking');
    else if (picked === 'fast') router.push('/onboarding/reply-too-fast');
    else if (picked === 'glowup') router.push('/onboarding/glow-up');
    else goNext('/onboarding/tricky');
  };

  return (
    <OnboardingPage
      primary={{ label: picked ? tr.common.continue : tr.common.pickOne, locked: !picked, onPress: next }}>
      <Title>{tr.tricky.title}</Title>

      <View style={{ marginTop: ob.space.lg, gap: ob.row.gap }}>
        {OPTIONS.map((id) => (
          <OptionRow key={id} label={tr.tricky.options[id]} control="none" tall selected={picked === id} onPress={() => setPicked(id)} />
        ))}
      </View>
    </OnboardingPage>
  );
}
