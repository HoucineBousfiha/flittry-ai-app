import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { OptionRow } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Title } from '@/components/onboarding/Typography';

const OPTIONS = [
  { id: 'overthink', label: 'Overthink it for ages 🌀' },
  { id: 'fast', label: 'Reply too fast and regret it 🏃' },
  { id: 'ghost', label: 'Leave them on read 💀' },
  { id: 'glowup', label: 'I’m fine, my texts just need a glow-up ✨' },
];

/** Screen 9 — Tricky texts. */
export default function Tricky() {
  const ob = useOB();
  const [picked, setPicked] = useState<string | null>(null);
  // Screen 10 depends on this answer ("Leave them on read" is the default next step).
  const next = () => {
    if (picked === 'overthink') router.push('/onboarding/overthinking');
    else if (picked === 'fast') router.push('/onboarding/reply-too-fast');
    else if (picked === 'glowup') router.push('/onboarding/glow-up');
    else goNext('/onboarding/tricky');
  };

  return (
    <OnboardingPage
      primary={{ label: picked ? 'Continue' : 'Pick one to continue', locked: !picked, onPress: next }}>
      <Title>When a tricky text{'\n'}arrives, you…</Title>

      <View style={{ marginTop: ob.space.lg, gap: ob.row.gap }}>
        {OPTIONS.map((o) => (
          <OptionRow key={o.id} label={o.label} control="none" tall selected={picked === o.id} onPress={() => setPicked(o.id)} />
        ))}
      </View>
    </OnboardingPage>
  );
}
