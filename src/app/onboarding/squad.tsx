import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeInUp, useReducedMotion } from 'react-native-reanimated';

import { IncomingBubble, receive } from '@/components/onboarding/ChatParts';
import { Mascot } from '@/components/onboarding/Mascot';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { SAMPLE_ANSWERS } from '@/components/onboarding/recap';
import { goNext } from '@/components/onboarding/steps';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle } from '@/components/onboarding/Typography';
import { Fonts, ONBOARDING_MOODS, useTheme, type MoodId } from '@/theme';

/** Screen 20 — Flittry Squad invite: the mascots chat about you joining. */
export default function Squad() {
  const t = useTheme();
  const ob = useOB();
  const reduceMotion = useReducedMotion();
  const name = SAMPLE_ANSWERS.name;
  const chat: { mood: MoodId; text: string }[] = [
    { mood: 'playful', text: `is ${name} joining??` },
    { mood: 'sassy', text: 'they better 😏' },
    { mood: 'sweet', text: 'no pressure 🥺' },
    { mood: 'chill', text: 'whatever' },
    { mood: 'confident', text: 'We’ve got your back.' },
  ];
  const [shown, setShown] = useState(reduceMotion ? chat.length : 0);

  // Messages land one by one, like a group chat.
  useEffect(() => {
    if (shown >= chat.length) return;
    const timer = setTimeout(() => {
      setShown((n) => n + 1);
      Haptics.selectionAsync().catch(() => {});
    }, shown === 0 ? 1100 : 750);
    return () => clearTimeout(timer);
  }, [shown, chat.length]);

  const next = () => goNext('/onboarding/squad');
  const avatar = ob.s(30);

  return (
    <OnboardingPage header={false} scroll={false} contentStyle={{ justifyContent: 'center' }} primary={{ label: 'Accept', onPress: next }} secondary={{ label: 'Not now', onPress: next }}>
      {/* Notification banner */}
      <Animated.View entering={reduceMotion ? undefined : FadeInUp.delay(250).duration(420)}>
        <GlassCard radius={ob.s(20)} style={{ padding: ob.s(12), flexDirection: 'row', alignItems: 'center', gap: ob.s(10), backgroundColor: t.bubble }}>
          <View style={{ width: ob.s(38), height: ob.s(38), borderRadius: ob.s(10), alignItems: 'center', justifyContent: 'center', backgroundColor: t.row }}>
            <Mascot mood="sassy" set="hero" size={ob.s(30)} glow={false} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(14), color: t.ink }}>Flittry</Text>
              <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(12), color: t.inkMuted }}>now</Text>
            </View>
            <Text numberOfLines={1} style={{ fontFamily: Fonts.body, fontSize: ob.s(13.5), color: t.ink }}>Sassy invited you to join Flittry Squad 💬</Text>
          </View>
        </GlassCard>
      </Animated.View>

      <GlassCard style={{ marginTop: ob.space.md, padding: ob.card.padding, alignItems: 'center' }}>
        <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(24), color: t.ink }}>Flittry Squad</Text>
        <Subtitle style={{ marginTop: ob.s(2), fontSize: ob.caption.size + 0.5 }}>Sweet, Playful, Sassy, Chill and Confident</Subtitle>

        {/* Overlapping squad, Sassy in the middle and on top */}
        <View style={{ marginTop: ob.space.md, flexDirection: 'row', alignItems: 'center' }}>
          {ONBOARDING_MOODS.map((m, i) => (
            <View key={m} style={{ marginLeft: i ? -ob.s(12) : 0, zIndex: m === 'sassy' ? 2 : 1 }}>
              <Mascot mood={m} set="hero" size={m === 'sassy' ? ob.s(54) : ob.s(44)} glow={false} />
            </View>
          ))}
        </View>

        <View style={{ marginTop: ob.space.md, alignSelf: 'stretch', minHeight: ob.s(232), padding: ob.s(12), gap: ob.s(8), borderRadius: ob.s(20), backgroundColor: t.row, borderWidth: 1.2, borderColor: t.rowBorder }}>
          {chat.slice(0, shown).map((m) => (
            <Animated.View key={m.mood} entering={reduceMotion ? undefined : receive} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: ob.s(8), transformOrigin: 'left bottom' }}>
              <Mascot mood={m.mood} set="hero" size={avatar} glow={false} />
              <IncomingBubble text={m.text} />
            </Animated.View>
          ))}
        </View>
      </GlassCard>
    </OnboardingPage>
  );
}
