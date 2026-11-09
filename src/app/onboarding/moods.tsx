import { SymbolView } from 'expo-symbols';
import { Text, View } from 'react-native';

import { Mascot } from '@/components/onboarding/Mascot';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { Sparkle } from '@/components/onboarding/Sparkle';
import { goNext } from '@/components/onboarding/steps';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import { Fonts, useTheme, type MoodId } from '@/theme';

/**
 * Sleeping pile (layout from onb-04): center x/y in the pile box and diameter, reference px.
 * Back row first; Sassy is front and center (brand rule), drawn last so it sits on top.
 */
const PILE: { mood: MoodId; x: number; y: number; d: number }[] = [
  { mood: 'playful', x: 383, y: 130, d: 235 },
  { mood: 'chill', x: 643, y: 150, d: 240 },
  { mood: 'sweet', x: 235, y: 262, d: 265 },
  { mood: 'confident', x: 800, y: 270, d: 265 },
  { mood: 'sassy', x: 505, y: 265, d: 270 },
];

/** "z z" marks around the pile: x, y, size (reference px). */
const ZZZ = [
  [395, -10, 34],
  [215, 50, 32],
  [70, 160, 28],
  [690, 5, 32],
  [880, 120, 32],
  [450, 345, 30],
];

/** Screen 4 — Meet the Moods. */
export default function Moods() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  // Pile drawn larger than the reference to fill the taller iPhone.
  const r = (n: number) => ob.r(n) * 1.08;

  return (
    <OnboardingPage
      background="hero"
      primary={{ label: tr.meetMoods.cta, onPress: () => goNext('/onboarding/moods') }}
      secondary={{ label: tr.meetMoods.learn }}>
      <Title hero>{tr.meetMoods.title}</Title>

      <GlassCard style={{ alignSelf: 'center', marginTop: ob.space.xl, width: ob.s(236), paddingVertical: ob.space.xl, alignItems: 'center' }}>
        <View style={{ width: ob.s(140), height: ob.s(124), alignItems: 'center', justifyContent: 'center' }}>
          <SymbolView
            name="iphone.gen3"
            size={ob.s(110)}
            weight="ultraLight"
            tintColor={t.icon}
            style={{ width: ob.s(110), height: ob.s(110), transform: [{ rotate: '12deg' }] }}
          />
          <Sparkle size={ob.s(18)} color={t.lavender} style={{ position: 'absolute' }} />
          <SymbolView name="wave.3.left" size={ob.s(22)} weight="light" tintColor={t.icon} style={{ position: 'absolute', left: -ob.s(2), top: ob.s(36) }} />
          <SymbolView name="wave.3.right" size={ob.s(22)} weight="light" tintColor={t.icon} style={{ position: 'absolute', right: -ob.s(4), top: ob.s(44) }} />
        </View>
        <Text
          style={{ marginTop: ob.space.md, fontFamily: Fonts.bodyBold, fontSize: ob.subtitle.size, lineHeight: ob.subtitle.line, color: t.ink, textAlign: 'center' }}>
          {tr.meetMoods.shake}
        </Text>
      </GlassCard>

      <View style={{ marginTop: ob.space.xxl, height: r(400), width: r(1024), alignSelf: 'center' }}>
        {PILE.map(({ mood, x, y, d }) => (
          <Mascot key={mood} mood={mood} size={r(d)} plain style={{ position: 'absolute', left: r(x - d / 2), top: r(y - d / 2) }} />
        ))}
        {ZZZ.map(([x, y, s], i) => (
          <Text
            key={i}
            style={{ position: 'absolute', left: r(x), top: r(y), fontFamily: Fonts.displayBold, fontSize: r(s), color: '#8F7BF0', transform: [{ rotate: '-14deg' }] }}>
            z<Text style={{ fontSize: r(s * 1.25) }}>z</Text>
          </Text>
        ))}
      </View>
    </OnboardingPage>
  );
}
