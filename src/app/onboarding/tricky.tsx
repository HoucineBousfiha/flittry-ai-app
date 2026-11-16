import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { getAnswers, saveAnswers } from '@/components/onboarding/answers';
import { goNext } from '@/components/onboarding/steps';
import { OptionRow } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import { track } from '@/lib/analytics';

const OPTIONS = ['overthink', 'fast', 'ghost', 'glowup'] as const;

/** Screen 9 — Tricky texts. */
export default function Tricky() {
  const ob = useOB();
  const tr = useT();
  const [picked, setPicked] = useState<(typeof OPTIONS)[number] | null>(() => getAnswers().tricky);
  useEffect(() => {
    if (picked) saveAnswers({ tricky: picked });
  }, [picked]);
  // The next screen depends on this answer (`goNext`).
  const next = () => {
    if (picked) {
      track('onboarding_tricky_answered', { answer: picked });
      goNext('/onboarding/tricky');
    }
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
