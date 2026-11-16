import * as Haptics from 'expo-haptics';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeOut, useReducedMotion } from 'react-native-reanimated';

import { receive } from '@/components/onboarding/ChatParts';
import { Mascot, mascotIn, mascotOut } from '@/components/onboarding/Mascot';
import { nextExpression } from '@/components/onboarding/mascotExpressions';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { getAnswers, saveAnswers } from '@/components/onboarding/answers';
import { goNext } from '@/components/onboarding/steps';
import { CheckBadge } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import type { Strings } from '@/i18n/en';
import { Fonts, useTheme, type MoodId } from '@/theme';
import { Text } from '@/components/AppText';

type TileId = keyof Strings['hardest']['tiles'];

/** Each struggle and who reacts when it's picked. The text is in the translations. */
const TILES: { id: TileId; icon: SymbolViewProps['name']; mood: MoodId }[] = [
  { id: 'start', icon: 'ellipsis.bubble', mood: 'playful' },
  { id: 'flirt', icon: 'heart', mood: 'sassy' },
  { id: 'going', icon: 'arrow.triangle.2.circlepath', mood: 'chill' },
  { id: 'confident', icon: 'shield', mood: 'confident' },
  { id: 'no', icon: 'hand.raised', mood: 'sweet' },
  { id: 'sorry', icon: 'heart.slash', mood: 'sweet' },
];

const IDLE_MOOD: MoodId = 'playful';

/** The latest pick still selected decides who's talking. */
const tileFor = (picked: TileId[]) => TILES.find((x) => x.id === picked[picked.length - 1]);

/** Screen 11 — Hardest texts: tiles show the struggle, a mascot answers each tap. */
export default function Hardest() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const [picked, setPicked] = useState<TileId[]>(() => getAnswers().hardest);
  // Bumped on every tap, so the mascot and bubble re-animate with a new face.
  const [tap, setTap] = useState(0);
  const [face, setFace] = useState(() => nextExpression(IDLE_MOOD));

  useEffect(() => saveAnswers({ hardest: picked }), [picked]);

  const toggle = (id: TileId) => {
    const next = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
    setFace(nextExpression(tileFor(next)?.mood ?? IDLE_MOOD));
    setPicked(next);
    setTap((n) => n + 1);
    Haptics.selectionAsync().catch(() => {});
  };

  const lastTile = tileFor(picked);
  const mood = lastTile?.mood ?? IDLE_MOOD;
  const line = lastTile ? tr.hardest.tiles[lastTile.id].line : tr.hardest.idle;
  const animate = !reduceMotion && tap > 0;
  const size = ob.s(66);

  return (
    <OnboardingPage primary={{ label: picked.length ? tr.common.continue : tr.common.pickAtLeastOne, locked: picked.length === 0, onPress: () => goNext('/onboarding/hardest') }}>
      <Title>{tr.hardest.title}</Title>
      <Subtitle style={{ marginTop: ob.space.xs }}>{tr.hardest.subtitle}</Subtitle>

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
                <Text style={{ fontFamily: Fonts.bodyBold }}>{tr.moods[mood]}: </Text>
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
          const words = tr.hardest.tiles[tile.id];
          const ink = on ? t.onPrimary : t.ink;
          return (
            <Pressable
              key={tile.id}
              accessibilityRole="button"
              accessibilityLabel={words.label}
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
                  {words.label}
                </Text>
                <Text numberOfLines={1} adjustsFontSizeToFit style={{ marginTop: 1, fontFamily: Fonts.body, fontSize: ob.s(12.5), color: on ? t.onPrimary : t.inkMuted, opacity: on ? 0.85 : 1 }}>
                  {words.sample}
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
