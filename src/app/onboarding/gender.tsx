import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { getAnswers, saveAnswers } from '@/components/onboarding/answers';
import { goNext } from '@/components/onboarding/steps';
import { OptionRow } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { Text } from '@/components/AppText';

/** ︎ forces the text (not emoji) style of the symbol. */
const OPTIONS = [
  { id: 'woman', glyph: '♀︎', color: '#9B5CF0' },
  { id: 'man', glyph: '♂︎', color: '#3C7BE8' },
  { id: 'nonbinary', glyph: '⚧︎', color: '#9B5CF0' },
  { id: 'none', glyph: '?', color: '#8A80AE' },
] as const;

/** Screen 7 — Gender (18+ is its own screen next: `age`). */
export default function Gender() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  // Nothing is pre-picked: gender is the user's choice.
  const [picked, setPicked] = useState<(typeof OPTIONS)[number]['id'] | null>(() => getAnswers().gender);
  useEffect(() => saveAnswers({ gender: picked }), [picked]);
  const icon = ob.s(34);

  return (
    <OnboardingPage primary={{ label: picked ? tr.common.continue : tr.common.pickOne, locked: !picked, onPress: () => goNext('/onboarding/gender') }}>
      <Title>{tr.gender.title}</Title>
      <Subtitle style={{ marginTop: ob.space.sm }}>{tr.gender.subtitle}</Subtitle>

      <View style={{ marginTop: ob.space.lg, gap: ob.row.gap }}>
        {OPTIONS.map((o) => (
          <OptionRow
            key={o.id}
            label={tr.gender.options[o.id]}
            selected={picked === o.id}
            onPress={() => setPicked(o.id)}
            left={
              <View
                style={{
                  width: icon,
                  height: icon,
                  borderRadius: icon / 2,
                  backgroundColor: t.scheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.9)',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 2px 6px rgba(122,77,240,0.15)',
                }}>
                <Text style={{ fontSize: ob.s(20), lineHeight: ob.s(24), color: o.color, fontWeight: '700' }}>{o.glyph}</Text>
              </View>
            }
          />
        ))}

      </View>
    </OnboardingPage>
  );
}
