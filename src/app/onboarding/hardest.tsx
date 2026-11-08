import * as Haptics from 'expo-haptics';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeOut, useReducedMotion } from 'react-native-reanimated';

import { receive } from '@/components/onboarding/ChatParts';
import { Mascot, mascotIn, mascotOut } from '@/components/onboarding/Mascot';
import { nextExpression } from '@/components/onboarding/mascotExpressions';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { CheckBadge } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { Fonts, useTheme, type MoodId } from '@/theme';

type Reaction = { mood: MoodId; line: string };

/** Each struggle: a sample of the text you'd really type, and who reacts when it's picked. */
const TILES: { id: string; label: string; sample: string; icon: SymbolViewProps['name']; reaction: Reaction }[] = [
  { id: 'start', label: 'Starting a convo', sample: '“hey… um”', icon: 'ellipsis.bubble', reaction: { mood: 'playful', line: 'blank screen? not anymore 😜' } },
  { id: 'flirt', label: 'Flirting', sample: '“you up? 👀”', icon: 'heart', reaction: { mood: 'sassy', line: 'leave this one to me 😏' } },
  { id: 'going', label: 'Keeping it going', sample: '“haha yeah”', icon: 'arrow.triangle.2.circlepath', reaction: { mood: 'chill', line: 'no more dead chats 😌' } },
  { id: 'confident', label: 'Sounding confident', sample: '“sorry if this is dumb”', icon: 'shield', reaction: { mood: 'confident', line: 'say less. I got you 😎' } },
  { id: 'no', label: 'Saying no', sample: '“I can’t… maybe?”', icon: 'hand.raised', reaction: { mood: 'sweet', line: 'we’ll say it nicely 🌸' } },
  { id: 'sorry', label: 'Apologizing', sample: '“my bad…?”', icon: 'heart.slash', reaction: { mood: 'sweet', line: 'we’ll make it right 💗' } },
];

const IDLE: Reaction = { mood: 'playful', line: 'be honest. we won’t tell 😜' };
const NAMES: Record<MoodId, string> = { sweet: 'Sweet', playful: 'Playful', sassy: 'Sassy', chill: 'Chill', confident: 'Confident' };

/** The latest pick still selected decides who's talking. */
const reactionFor = (picked: string[]) => TILES.find((x) => x.id === picked[picked.length - 1])?.reaction ?? IDLE;

/** Screen 11 — Hardest texts: tiles show the struggle, a mascot answers each tap. */
export default function Hardest() {
  const t = useTheme();
  const ob = useOB();
  const reduceMotion = useReducedMotion();
  const [picked, setPicked] = useState<string[]>([]);
  // Bumped on every tap, so the mascot and bubble re-animate with a new face.
  const [tap, setTap] = useState(0);
  const [face, setFace] = useState(() => nextExpression(IDLE.mood));

  const toggle = (id: string) => {
    const next = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
    setFace(nextExpression(reactionFor(next).mood));
    setPicked(next);
    setTap((n) => n + 1);
    Haptics.selectionAsync().catch(() => {});
  };

  const { mood, line } = reactionFor(picked);
  const animate = !reduceMotion && tap > 0;
  const size = ob.s(66);

  return (
    <OnboardingPage primary={{ label: picked.length ? 'Continue' : 'Pick at least one', locked: picked.length === 0, onPress: () => goNext('/onboarding/hardest') }}>
      <Title>Which texts are hardest?</Title>
      <Subtitle style={{ marginTop: ob.space.xs }}>Pick as many as you like.</Subtitle>

      {/* The mascot answering the last tap */}
      <View style={{ marginTop: ob.space.lg, height: size, flexDirection: 'row', alignItems: 'center', gap: ob.s(12) }}>
        <View style={{ width: size, height: size }}>
          <Animated.View key={tap} entering={animate ? mascotIn : undefined} exiting={reduceMotion ? undefined : mascotOut} style={{ position: 'absolute', left: 0, top: 0 }}>
            <Mascot mood={mood} expression={face} size={size} />
          </Animated.View>
        </View>
        <View style={{ flex: 1, height: size }}>
          <Animated.View
            key={tap}
            entering={animate ? receive : undefined}
            exiting={reduceMotion ? undefined : FadeOut.duration(90)}
            style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'center', alignItems: 'flex-start' }}>
            <View
              style={{
                paddingHorizontal: ob.s(14),
                paddingVertical: ob.s(10),
                borderRadius: ob.s(18),
                borderBottomLeftRadius: ob.s(5),
                backgroundColor: t.bubble,
                borderWidth: 1.2,
                borderColor: t.rowBorder,
                boxShadow: t.rowShadow,
              }}>
              <Text numberOfLines={2} style={{ fontFamily: Fonts.body, fontSize: ob.s(15), lineHeight: ob.s(20), color: t.ink }}>
                <Text style={{ fontFamily: Fonts.bodyBold }}>{NAMES[mood]}: </Text>
                {line}
              </Text>
            </View>
          </Animated.View>
        </View>
      </View>

      {/* Two tiles per row; they share the row's width, so it fits any phone */}
      <View style={{ marginTop: ob.space.lg, gap: ob.row.gap }}>
        {[0, 2, 4].map((start) => (
          <View key={start} style={{ flexDirection: 'row', gap: ob.row.gap }}>
            {TILES.slice(start, start + 2).map((tile) => {
          const on = picked.includes(tile.id);
          const ink = on ? t.onPrimary : t.ink;
          return (
            <Pressable
              key={tile.id}
              accessibilityRole="button"
              accessibilityLabel={tile.label}
              accessibilityState={{ selected: on }}
              onPress={() => toggle(tile.id)}
              style={({ pressed }) => ({
                flex: 1,
                height: ob.s(100),
                padding: ob.s(12),
                borderRadius: ob.row.radius,
                justifyContent: 'space-between',
                backgroundColor: on ? undefined : t.row,
                backgroundImage: on ? t.primaryGradient : undefined,
                borderWidth: 1.2,
                borderColor: on ? t.primaryBorder : t.rowBorder,
                boxShadow: on ? t.primaryShadow : t.rowShadow,
                transform: [{ scale: pressed ? 0.97 : 1 }],
              })}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <SymbolView name={tile.icon} size={ob.s(24)} tintColor={on ? t.onPrimary : t.icon} weight="regular" />
                {on && (
                  <Animated.View entering={reduceMotion ? undefined : mascotIn}>
                    <CheckBadge size={ob.s(20)} inverted />
                  </Animated.View>
                )}
              </View>
              <View>
                <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15.5), color: ink }}>
                  {tile.label}
                </Text>
                <Text numberOfLines={1} adjustsFontSizeToFit style={{ marginTop: 1, fontFamily: Fonts.body, fontSize: ob.s(12.5), color: on ? t.onPrimary : t.inkMuted, opacity: on ? 0.85 : 1 }}>
                  {tile.sample}
                </Text>
              </View>
            </Pressable>
          );
            })}
          </View>
        ))}
      </View>
    </OnboardingPage>
  );
}
