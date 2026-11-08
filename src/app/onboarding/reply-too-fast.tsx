import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';

import { ChatHeader, IncomingBubble, OutgoingBubble, TypingDots, receive } from '@/components/onboarding/ChatParts';
import { Mascot } from '@/components/onboarding/Mascot';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { Fonts, useTheme, type MoodId } from '@/theme';

/** The three mascots: relaxed first, then their "oh no" expression once the regret hits. */
const FACES: { mood: MoodId; calm: number; regret: number }[] = [
  { mood: 'sweet', calm: 1, regret: 4 },
  { mood: 'playful', calm: 3, regret: 4 },
  { mood: 'chill', calm: 1, regret: 5 },
];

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
  const reduceMotion = useReducedMotion();
  const [stage, setStage] = useState(reduceMotion ? 5 : 0);

  useEffect(() => {
    if (reduceMotion) return;
    const timers = TIMELINE.map(([ms, next]) => setTimeout(() => setStage(next), ms));
    return () => timers.forEach(clearTimeout);
  }, [reduceMotion]);

  const enter = reduceMotion ? undefined : receive;
  const gap = ob.s(6);
  const size = ob.s(58);

  return (
    <OnboardingPage primary={{ label: 'Phew, okay', onPress: () => goNext('/onboarding/reply-too-fast') }}>
      <GlassCard style={{ padding: ob.s(14) }}>
        <ChatHeader typing={stage === 1} status={stage >= 3 ? 'online' : undefined} />
        <View style={{ height: ob.s(158), marginTop: ob.s(10) }}>
          {stage === 1 && (
            <Animated.View entering={enter}>
              <TypingDots />
            </Animated.View>
          )}
          {stage >= 2 && (
            <Animated.View entering={enter} style={{ alignSelf: 'flex-start', transformOrigin: 'left bottom' }}>
              <IncomingBubble text="are you free tonight?" />
            </Animated.View>
          )}
          {stage >= 3 && (
            <Animated.View entering={enter} style={{ alignSelf: 'flex-end', marginTop: gap, transformOrigin: 'right bottom' }}>
              <OutgoingBubble text="no lol" />
            </Animated.View>
          )}
          {stage >= 4 && (
            <Animated.View entering={enter} style={{ alignSelf: 'flex-end', marginTop: gap, transformOrigin: 'right bottom' }}>
              <OutgoingBubble text="wait I meant yes" />
            </Animated.View>
          )}
          {stage >= 5 && (
            <Animated.Text
              entering={reduceMotion ? undefined : FadeIn.duration(200)}
              style={{ alignSelf: 'flex-end', marginTop: ob.s(4), marginRight: ob.s(4), fontFamily: Fonts.bodySemi, fontSize: ob.s(11), color: t.inkMuted }}>
              Read
            </Animated.Text>
          )}
        </View>
      </GlassCard>

      <View style={{ marginTop: ob.space.lg, flexDirection: 'row', justifyContent: 'center', gap: ob.s(14) }}>
        {FACES.map(({ mood, calm, regret }) => (
          <Mascot key={mood} mood={mood} expression={stage >= 4 ? regret : calm} size={size} overlay={stage >= 4 ? 'sweat' : 'none'} />
        ))}
      </View>

      <Title style={{ marginTop: ob.space.lg }}>{'Oops. We’ve all hit\nsend too fast.'}</Title>
      <Subtitle style={{ marginTop: ob.space.sm }}>
        Don’t worry, you’re not alone. With Flittry you get a better reply in seconds, so fast never means sorry again.
      </Subtitle>
    </OnboardingPage>
  );
}
