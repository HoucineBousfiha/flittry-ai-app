import * as Haptics from 'expo-haptics';
import { GlassView } from 'expo-glass-effect';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Mascot } from '@/components/onboarding/Mascot';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { CheckBadge, Radio } from '@/components/onboarding/Surfaces';
import { LIQUID_GLASS, useOB } from '@/components/onboarding/tokens';
import { Title } from '@/components/onboarding/Typography';
import { Fonts, useTheme, type MoodId } from '@/theme';

const FEATURES = ['All 5 moods and unlimited replies', 'Sassy (18+)', 'Rewrite and translate', 'Create your own Flittry'];

/** Mascot arc: x offset from center and drop (share of the arc height), size. Sassy center and highest. */
const ARC: { mood: MoodId; x: number; drop: number; size: number }[] = [
  { mood: 'sweet', x: -1, drop: 0.75, size: 52 },
  { mood: 'playful', x: -0.55, drop: 0.3, size: 60 },
  { mood: 'chill', x: 0.55, drop: 0.3, size: 58 },
  { mood: 'confident', x: 1, drop: 0.75, size: 52 },
  { mood: 'sassy', x: 0, drop: 0, size: 78 },
];

type Plan = 'yearly' | 'weekly';

/**
 * Screen 24 — Paywall. Static for now: purchases, restore and closing to the app come with
 * RevenueCat (M8).
 */
export default function Paywall() {
  const t = useTheme();
  const ob = useOB();
  const [plan, setPlan] = useState<Plan>('yearly');
  const Surface = LIQUID_GLASS ? GlassView : View;

  const choose = (p: Plan) => {
    if (p !== plan) Haptics.selectionAsync().catch(() => {});
    setPlan(p);
  };

  const arcW = ob.s(270);
  const arcH = ob.s(70);

  const card = (p: Plan, title: string, sub: string, price: string, per: string) => {
    const on = plan === p;
    return (
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        onPress={() => choose(p)}
        style={{
          height: ob.s(70),
          paddingHorizontal: ob.s(16),
          flexDirection: 'row',
          alignItems: 'center',
          gap: ob.s(12),
          borderRadius: ob.s(20),
          backgroundColor: t.row,
          borderWidth: on ? 2 : 1.2,
          borderColor: on ? t.rowSelectedBorder : t.rowBorder,
          boxShadow: on ? '0 6px 18px rgba(122,77,240,0.22)' : t.rowShadow,
        }}>
        {on ? <CheckBadge size={ob.s(22)} /> : <Radio size={ob.s(22)} />}
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(17), color: t.ink }}>{title}</Text>
          <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(12.5), color: on && p === 'yearly' ? t.accent : t.inkMuted }}>{sub}</Text>
        </View>
        <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(18), color: t.ink }}>
          {price}
          <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(12), color: t.inkMuted }}> {per}</Text>
        </Text>
        {p === 'yearly' && (
          <View style={{ position: 'absolute', right: ob.s(14), top: -ob.s(11), height: ob.s(22), paddingHorizontal: ob.s(10), justifyContent: 'center', borderRadius: 999, backgroundImage: t.primaryGradient }}>
            <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(10.5), letterSpacing: 0.6, color: '#FFFFFF' }}>BEST VALUE</Text>
          </View>
        )}
      </Pressable>
    );
  };

  return (
    <OnboardingPage
      background="hero"
      header={false}
      scroll={false}
      contentStyle={{ justifyContent: 'center' }}
      primary={{ label: plan === 'yearly' ? 'Start my free 7 days' : 'Continue' }}
      secondary={{ label: 'Restore purchases' }}>
      {/* Close (top left, glass like the back button) */}
      <Surface
        {...(LIQUID_GLASS ? { isInteractive: true } : {})}
        style={[
          { position: 'absolute', top: ob.space.xs, left: 0, width: ob.s(38), height: ob.s(38), borderRadius: ob.s(19) },
          LIQUID_GLASS ? null : { backgroundColor: t.glass, borderWidth: 1.5, borderColor: t.glassBorder },
        ]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <SymbolView name="xmark" size={ob.s(15)} weight="semibold" tintColor={t.ink} />
        </Pressable>
      </Surface>

      <View style={{ alignSelf: 'center', width: arcW, height: arcH + ob.s(78) }}>
        {ARC.map((m) => {
          const s = ob.s(m.size);
          return (
            <View key={m.mood} style={{ position: 'absolute', left: arcW / 2 + (m.x * (arcW - s)) / 2 - s / 2, top: m.drop * arcH }}>
              <Mascot mood={m.mood} set="hero" size={s} glow={false} />
            </View>
          );
        })}
      </View>
      <Title hero style={{ marginTop: ob.space.sm }}>Unlock every mood</Title>

      <View style={{ alignSelf: 'center', marginTop: ob.space.md, gap: ob.s(10) }}>
        {FEATURES.map((f) => (
          <View key={f} style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(10) }}>
            <CheckBadge size={ob.s(20)} />
            <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(16), color: t.ink }}>{f}</Text>
          </View>
        ))}
      </View>

      <View style={{ marginTop: ob.space.xl, gap: ob.space.md }}>
        {card('yearly', 'Yearly', '7 days free', '$29.99', '/year')}
        {card('weekly', 'Weekly', 'No trial', '$1.99', '/week')}
      </View>
    </OnboardingPage>
  );
}
