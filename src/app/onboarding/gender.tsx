import { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { Mascot } from '@/components/onboarding/Mascot';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { getAnswers, saveAnswers } from '@/components/onboarding/answers';
import { goNext } from '@/components/onboarding/steps';
import { OptionRow } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import { Fonts, useTheme } from '@/theme';

/** ︎ forces the text (not emoji) style of the symbol. */
const OPTIONS = [
  { id: 'woman', glyph: '♀︎', color: '#9B5CF0' },
  { id: 'man', glyph: '♂︎', color: '#3C7BE8' },
  { id: 'nonbinary', glyph: '⚧︎', color: '#9B5CF0' },
  { id: 'none', glyph: '?', color: '#8A80AE' },
] as const;

/** Screen 7 — Gender + 18+. */
export default function Gender() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  // Nothing is pre-picked: gender is the user's choice, and 18+ must be confirmed on purpose.
  const [picked, setPicked] = useState<(typeof OPTIONS)[number]['id'] | null>(() => getAnswers().gender);
  const [adult, setAdult] = useState(() => getAnswers().adult);
  useEffect(() => saveAnswers({ gender: picked, adult }), [picked, adult]);
  const icon = ob.s(34);
  const unlocked = useSharedValue(adult ? 1 : 0);
  useEffect(() => {
    unlocked.value = reduceMotion ? (adult ? 1 : 0) : withTiming(adult ? 1 : 0, { duration: 220 });
  }, [adult, unlocked, reduceMotion]);
  const sassyColor = useAnimatedStyle(() => ({ opacity: unlocked.value }));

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

        {/* Second section: reads "And I'm" → "18 or older" */}
        <View style={{ marginTop: ob.space.md, flexDirection: 'row', alignItems: 'center', gap: ob.space.md }}>
          <View style={{ flex: 1, height: 1, backgroundColor: t.radio, opacity: 0.45 }} />
          <Text style={{ fontFamily: Fonts.display, fontSize: ob.s(18), color: t.ink }}>{tr.gender.andIm}</Text>
          <View style={{ flex: 1, height: 1, backgroundColor: t.radio, opacity: 0.45 }} />
        </View>
        <OptionRow
          label=""
          tall
          control="none"
          onPress={() => setAdult((a) => !a)}
          left={
            // Gray while 18+ is off; the color version fades in on top when it's on.
            <View style={{ width: ob.s(38), height: ob.s(38) }}>
              <Mascot mood="sassy" size={ob.s(38)} glow={false} gray />
              <Animated.View style={[StyleSheet.absoluteFill, sassyColor]}>
                <Mascot mood="sassy" size={ob.s(38)} glow={false} />
              </Animated.View>
            </View>
          }
          right={
            // Native switch (Liquid Glass on iOS 26+), in a box that centers it in the row.
            <View style={{ height: ob.row.height, justifyContent: 'center', alignItems: 'flex-end' }}>
              <Switch value={adult} onValueChange={setAdult} trackColor={{ true: t.violetDeep }} accessibilityLabel={tr.gender.adultA11y} />
            </View>
          }>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.row.label, color: t.ink }}>{tr.gender.adult}</Text>
            <Text style={{ fontFamily: Fonts.body, fontSize: ob.caption.size, color: t.inkMuted }}>{tr.gender.unlocks(tr.moods.sassy)}</Text>
          </View>
        </OptionRow>
      </View>
    </OnboardingPage>
  );
}
