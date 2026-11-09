import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { getAnswers, saveAnswers } from '@/components/onboarding/answers';
import { screenAfterTricky } from '@/components/onboarding/steps';
import { OptionRow } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';

const OPTIONS = ['overthink', 'fast', 'ghost', 'glowup'] as const;

/** Screen 9 — Tricky texts. */
export default function Tricky() {
  const ob = useOB();
  const tr = useT();
  const [picked, setPicked] = useState<(typeof OPTIONS)[number] | null>(() => getAnswers().tricky);
  useEffect(() => {
    if (picked) saveAnswers({ tricky: picked });
  }, [picked]);
  // Screen 10 depends on this answer.
  const next = () => {
    if (picked) router.push(screenAfterTricky(picked));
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
