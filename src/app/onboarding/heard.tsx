import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';

import { TypingDots, receive } from '@/components/onboarding/ChatParts';
import { mascotIn } from '@/components/onboarding/Mascot';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { ReportLink } from '@/components/report/ReportSheet';
import { useAnswers } from '@/components/onboarding/answers';
import { personaFor, recapLines } from '@/components/onboarding/recap';
import { goNext } from '@/components/onboarding/steps';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Title, emphasize } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import { emojiUri } from '@/lib/imagekit';
import { fillName, useRecap } from '@/lib/onboardingAi';
import { Fonts, useTheme } from '@/theme';
import { MAX_FONT_SCALE, Text } from '@/components/AppText';

const ROW_MS = 550;

/**
 * Screen 13 — Here's what we heard: reads the answers, then shows the recap. With AI consent the
 * recap is written by the AI from the answers (`useRecap`, up to 5 s, covered by the reading
 * animation); otherwise, or when it fails or is late, the on-device text.
 */
export default function Heard() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  // Shorter phones get a tighter layout, so the screen never needs to scroll.
  const compact = useWindowDimensions().height < 780;
  const answers = useAnswers();
  const { mood } = personaFor(answers);
  const { waiting, recap } = useRecap(answers);
  const local = recapLines(answers, tr);
  const lines = recap ? (['chats', 'hardest', 'tricky', 'style'] as const).map((topic, i) => ({ emoji: local[i].emoji, text: recap.lines[topic] })) : local;
  const headline = recap ? fillName(recap.headline, answers.name) : tr.heard.headlines[mood];
  const [revealed, setRevealed] = useState(0);
  // After waiting for the AI, the first line comes sooner: the user has already watched the dots.
  const [waitedForAi] = useState(waiting);
  // With Reduce Motion, everything at once as soon as the text is known.
  const shown = reduceMotion && !waiting ? lines.length : revealed;
  const done = shown >= lines.length;

  // Lines come in one by one (once the AI has written them), then the mascot is revealed.
  useEffect(() => {
    if (done || waiting || reduceMotion) return;
    const timer = setTimeout(() => {
      setRevealed((n) => n + 1);
      if (shown + 1 >= lines.length) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      else Haptics.selectionAsync().catch(() => {});
    }, shown === 0 ? (waitedForAi ? 250 : 700) : ROW_MS);
    return () => clearTimeout(timer);
  }, [shown, done, waiting, reduceMotion, waitedForAi, lines.length]);

  return (
    <OnboardingPage scroll={false} contentStyle={{ justifyContent: 'center' }} primary={{ label: done ? tr.common.continue : tr.heard.readingCta, locked: !done, onPress: () => goNext('/onboarding/heard') }}>
      <View style={{ height: (compact ? ob.title.line : ob.titleHero.line) * 2 }}>
        <Animated.View key={done ? 'done' : 'reading'} entering={reduceMotion ? undefined : FadeIn.duration(300)} exiting={reduceMotion ? undefined : FadeOut.duration(150)}>
          <Title hero={!compact}>{done ? tr.heard.done : tr.heard.reading}</Title>
        </Animated.View>
      </View>

      <GlassCard style={{ marginTop: ob.space.lg, marginHorizontal: ob.s(10), paddingHorizontal: ob.s(14), paddingTop: compact ? ob.space.md : ob.space.lg, paddingBottom: compact ? ob.space.md : ob.card.padding }}>
        {/* Who they matched with */}
        <View
          style={{
            minHeight: ob.s(compact ? 64 : 76),
            paddingHorizontal: ob.s(14),
            paddingVertical: ob.s(12),
            borderRadius: ob.s(26),
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: t.row,
            borderWidth: 1.5,
            borderColor: t.glassBorder,
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.9), 0 6px 16px rgba(122,77,240,0.10)',
          }}>
          {done ? (
            <Animated.View entering={reduceMotion ? undefined : receive}>
              <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(16), lineHeight: ob.s(22), color: t.ink, textAlign: 'center' }}>
                {emphasize(headline, { fontFamily: Fonts.bodyBold })}
              </Text>
            </Animated.View>
          ) : (
            <TypingDots />
          )}
        </View>

        {/* What we picked up from the answers */}
        <View style={{ marginTop: ob.space.md, marginHorizontal: ob.s(10), gap: compact ? ob.space.xs + 2 : ob.space.sm }}>
          {lines.map((line, i) => {
            const on = i < shown;
            return (
              <View
                key={line.emoji}
                style={{
                  height: ob.s(compact ? 44 : 50),
                  paddingLeft: ob.s(7),
                  paddingRight: ob.s(14),
                  borderRadius: 999,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: ob.s(12),
                  backgroundColor: t.row,
                  borderWidth: 1.5,
                  borderColor: t.glassBorder,
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.9), 0 4px 12px rgba(122,77,240,0.08)',
                  opacity: on ? 1 : 0.55,
                }}>
                <View style={{ width: ob.s(36), height: ob.s(36), borderRadius: ob.s(18), alignItems: 'center', justifyContent: 'center', backgroundColor: t.bubble, boxShadow: '0 2px 6px rgba(122,77,240,0.15)' }}>
                  {on ? (
                    <Animated.View entering={reduceMotion ? undefined : mascotIn}>
                      <Image source={{ uri: emojiUri(line.emoji) }} style={{ width: ob.s(26), height: ob.s(26) }} contentFit="contain" cachePolicy="memory-disk" />
                    </Animated.View>
                  ) : i === shown ? (
                    <ActivityIndicator size="small" color={t.icon} />
                  ) : null}
                </View>
                {on ? (
                  <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} entering={reduceMotion ? undefined : FadeIn.duration(250)} numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, fontFamily: Fonts.bodySemi, fontSize: ob.s(15), color: t.ink }}>
                    {line.text}
                  </Animated.Text>
                ) : (
                  <View style={{ flex: 1, height: ob.s(10), borderRadius: 5, backgroundColor: t.divider, marginRight: ob.s(40) }} />
                )}
              </View>
            );
          })}
        </View>
      </GlassCard>

      {/* Report what Flittry concluded (kept in place while reading, so nothing jumps) */}
      <View style={{ height: ob.s(26), marginTop: ob.space.xs, alignItems: 'center', justifyContent: 'center' }}>
        {done && <ReportLink target={{ kind: 'recap', screen: 'onboarding/heard', mood, demo: !recap, content: [headline, ...lines.map((l) => l.text)].join(' / ') }} />}
      </View>
    </OnboardingPage>
  );
}
