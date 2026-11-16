import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { getAnswers, saveAnswers } from '@/components/onboarding/answers';
import { Mascot } from '@/components/onboarding/Mascot';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { OptionRow } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import { Fonts, useTheme } from '@/theme';
import { Text } from '@/components/AppText';

/**
 * Screen 8 — Age: 18 or older? Its own screen, and a choice the user has to make (nothing picked
 * at first, unless they already said yes): Sassy, the spicy mood, is for adults only. Sassy turns
 * from gray to color on "Yes". Changeable later in Settings.
 */
export default function Age() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const s = tr.age;
  const [choice, setChoice] = useState<'yes' | 'no' | null>(() => (getAnswers().adult ? 'yes' : null));
  useEffect(() => {
    if (choice) saveAnswers({ adult: choice === 'yes' });
  }, [choice]);

  const color = useSharedValue(choice === 'yes' ? 1 : 0);
  useEffect(() => {
    const on = choice === 'yes' ? 1 : 0;
    color.set(reduceMotion ? on : withTiming(on, { duration: 260 }));
  }, [choice, color, reduceMotion]);
  const colorStyle = useAnimatedStyle(() => ({ opacity: color.get() }));
  const big = ob.s(120);

  return (
    <OnboardingPage primary={{ label: choice ? tr.common.continue : tr.common.pickOne, locked: !choice, onPress: () => goNext('/onboarding/age') }}>
      <Title>{s.title}</Title>
      <Subtitle style={{ marginTop: ob.space.sm }}>{s.subtitle(tr.moods.sassy)}</Subtitle>

      {/* Sassy: gray until "Yes", then in color */}
      <View style={{ alignItems: 'center', marginTop: ob.space.lg }}>
        <View style={{ width: big, height: big }}>
          <Mascot mood="sassy" size={big} glow={false} gray />
          <Animated.View style={[StyleSheet.absoluteFill, colorStyle]}>
            <Mascot mood="sassy" size={big} />
          </Animated.View>
        </View>
      </View>

      <View style={{ marginTop: ob.space.lg, gap: ob.row.gap }}>
        <OptionRow label={s.yes} tall selected={choice === 'yes'} onPress={() => setChoice('yes')}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.row.label, color: t.ink }}>{s.yes}</Text>
            <Text style={{ fontFamily: Fonts.body, fontSize: ob.caption.size, color: t.inkMuted }}>{tr.gender.unlocks(tr.moods.sassy)}</Text>
          </View>
        </OptionRow>
        <OptionRow label={s.no} tall selected={choice === 'no'} onPress={() => setChoice('no')}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.row.label, color: t.ink }}>{s.no}</Text>
            <Text style={{ fontFamily: Fonts.body, fontSize: ob.caption.size, color: t.inkMuted }}>{s.noSub(tr.moods.sassy)}</Text>
          </View>
        </OptionRow>
      </View>

      <Text style={{ marginTop: ob.space.md, fontFamily: Fonts.body, fontSize: ob.caption.size, lineHeight: ob.caption.line, color: t.inkMuted, textAlign: 'center' }}>{s.note}</Text>
    </OnboardingPage>
  );
}
