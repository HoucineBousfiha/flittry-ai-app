import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';

import { ChatHeader, IncomingBubble, OutgoingBubble, TypingDots, receive } from '@/components/onboarding/ChatParts';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import { Fonts, useTheme } from '@/theme';
import { MAX_FONT_SCALE } from '@/components/AppText';

/** How far the replay has got: 0 nothing, 1 Sam typing, 2 question, 3 "no lol", 4 regret, 5 read. */
const TIMELINE: [ms: number, stage: number][] = [
  [400, 1],
  [1100, 2],
  [1550, 3],
  [2750, 4],
  [3350, 5],
];

/** Screen 10 (reply too fast version): replays a reply sent a little too quickly. */
export default function ReplyTooFast() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const [stage, setStage] = useState(reduceMotion ? 5 : 0);

  useEffect(() => {
    if (reduceMotion) return;
    const timers = TIMELINE.map(([ms, next]) => setTimeout(() => setStage(next), ms));
    return () => timers.forEach(clearTimeout);
  }, [reduceMotion]);

  const enter = reduceMotion ? undefined : receive;
  const gap = ob.s(6);

  return (
    <OnboardingPage primary={{ label: tr.common.phew, onPress: () => goNext('/onboarding/reply-too-fast') }}>
      <GlassCard style={{ padding: ob.s(14) }}>
        <ChatHeader typing={stage === 1} status={stage >= 3 ? tr.chat.online : undefined} />
        <View style={{ height: ob.s(158), marginTop: ob.s(10) }}>
          {stage === 1 && (
            <Animated.View entering={enter}>
              <TypingDots />
            </Animated.View>
          )}
          {stage >= 2 && (
            <Animated.View entering={enter} style={{ alignSelf: 'flex-start', transformOrigin: 'left bottom' }}>
              <IncomingBubble text={tr.tooFast.question} />
            </Animated.View>
          )}
          {stage >= 3 && (
            <Animated.View entering={enter} style={{ alignSelf: 'flex-end', marginTop: gap, transformOrigin: 'right bottom' }}>
              <OutgoingBubble text={tr.tooFast.reply} />
            </Animated.View>
          )}
          {stage >= 4 && (
            <Animated.View entering={enter} style={{ alignSelf: 'flex-end', marginTop: gap, transformOrigin: 'right bottom' }}>
              <OutgoingBubble text={tr.tooFast.regret} />
            </Animated.View>
          )}
          {stage >= 5 && (
            <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE}
              entering={reduceMotion ? undefined : FadeIn.duration(200)}
              style={{ alignSelf: 'flex-end', marginTop: ob.s(4), marginRight: ob.s(4), fontFamily: Fonts.bodySemi, fontSize: ob.s(11), color: t.inkMuted }}>
              {tr.chat.read}
            </Animated.Text>
          )}
        </View>
      </GlassCard>

      <Title style={{ marginTop: ob.space.xl }}>{tr.tooFast.title}</Title>
      <Subtitle style={{ marginTop: ob.space.sm }}>
        {tr.tooFast.subtitle}
      </Subtitle>
    </OnboardingPage>
  );
}
