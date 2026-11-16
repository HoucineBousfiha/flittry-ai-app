import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, ScrollView, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { ChatHeader, IncomingBubble, OutgoingBubble, ReplyField, TypingDots, receive } from '@/components/onboarding/ChatParts';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { ReportLink } from '@/components/report/ReportSheet';
import { SlideKeyboard } from '@/components/onboarding/SlideKeyboard';
import { goNext } from '@/components/onboarding/steps';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import { Fonts, useTheme, type MoodId } from '@/theme';
import { Text } from '@/components/AppText';

/** Opening, same as screen 3: wait, Sam types, message lands (ms). */
const INTRO_WAIT = 400;
const INTRO_TYPING = 700;
/** After the message is sent: wait, then Sam types, then Sam answers (ms). */
const TYPING_AFTER = 500;
const TYPING_FOR = 1400;

/** Screen 5 — The Aha: hold space, slide to a mood, send the reply, Sam reacts. */
export default function Aha() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const chat = useRef<ComponentRef<typeof ScrollView>>(null);
  const [mood, setMood] = useState<MoodId | null>(null);
  const [holding, setHolding] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [samTyping, setSamTyping] = useState(false);
  const [answered, setAnswered] = useState(false);
  const [screenReader, setScreenReader] = useState(false);
  const [showIncoming, setShowIncoming] = useState(reduceMotion);

  // Hold-and-slide can't be done with VoiceOver, so the button must not lock those users out.
  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(setScreenReader);
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReader);
    return () => sub.remove();
  }, []);

  // Opening: Sam types, then the message arrives.
  useEffect(() => {
    if (reduceMotion) return;
    const typing = setTimeout(() => setSamTyping(true), INTRO_WAIT);
    const message = setTimeout(() => {
      setSamTyping(false);
      setShowIncoming(true);
    }, INTRO_WAIT + INTRO_TYPING);
    return () => {
      clearTimeout(typing);
      clearTimeout(message);
    };
  }, [reduceMotion]);

  // Sam's reaction, once the message is sent.
  useEffect(() => {
    if (!sent) return;
    const typing = setTimeout(() => setSamTyping(true), TYPING_AFTER);
    const answer = setTimeout(() => {
      setSamTyping(false);
      setAnswered(true);
    }, TYPING_AFTER + TYPING_FOR);
    return () => {
      clearTimeout(typing);
      clearTimeout(answer);
    };
  }, [sent]);

  // The reply field grows to two lines when needed; the chat above (flex: 1) gives up
  // that room, so the keyboard never moves.
  const fieldBase = ob.s(46);
  const fieldGrowth = ob.s(16);
  /** 0 = one-line reply, 1 = two lines. */
  const grow = useSharedValue(0);
  const onWrap = (wrapped: boolean) => {
    const to = wrapped ? 1 : 0;
    grow.value = reduceMotion ? to : withTiming(to, { duration: 150, easing: Easing.out(Easing.cubic) });
  };
  const fieldStyle = useAnimatedStyle(() => ({ height: fieldBase + fieldGrowth * grow.value }));

  const send = () => {
    if (mood) setSent(tr.aha.replies[mood]);
  };

  const unlocked = answered || screenReader;
  const label = unlocked
    ? tr.common.continue
    : sent
      ? tr.common.waitingSam
      : holding
        ? tr.aha.slide
        : mood
          ? tr.aha.tapSend
          : tr.aha.holdSpace;

  const enter = reduceMotion ? undefined : receive;
  const gap = ob.s(6);
  /** Between the user's purple message and Sam's answer (dots use it too, so nothing jumps). */
  const samGap = ob.s(12);

  return (
    <OnboardingPage
      header={false}
      scroll={false}
      // zIndex: the finger hint must draw above the button below it.
      contentStyle={{ paddingTop: ob.space.md, paddingBottom: ob.space.md, zIndex: 1 }}
      primary={{ label, locked: !unlocked, onPress: () => goNext('/onboarding/aha') }}>
      <Title>{tr.aha.title}</Title>
      <Subtitle style={{ marginTop: ob.space.sm }}>{tr.aha.subtitle}</Subtitle>

      {/* The same conversation as screen 3; it takes all the free height */}
      <GlassCard style={{ flex: 1, marginTop: ob.space.md, padding: ob.s(14) }}>
        <ChatHeader typing={samTyping} />
        {/* Messages start at the top; if they ever run out of room, it scrolls to the newest. */}
        <ScrollView
          ref={chat}
          style={{ flex: 1, marginVertical: ob.s(10) }}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => chat.current?.scrollToEnd({ animated: !reduceMotion })}>
          {/* The "Read" line arrives together with the message. */}
          {showIncoming && (
            <Animated.View entering={enter} style={{ alignSelf: 'flex-start', transformOrigin: 'left bottom' }}>
              <IncomingBubble />
              <Text style={{ marginTop: ob.s(4), marginLeft: ob.s(4), fontFamily: Fonts.bodySemi, fontSize: ob.s(11), color: t.inkMuted }}>{tr.chat.readFirst}</Text>
            </Animated.View>
          )}
          {sent && (
            <Animated.View entering={enter} style={{ alignSelf: 'flex-end', maxWidth: '88%', marginTop: gap, transformOrigin: 'right bottom' }}>
              <OutgoingBubble text={sent} />
            </Animated.View>
          )}
          {samTyping && (
            <Animated.View entering={enter} style={{ marginTop: samGap }}>
              <TypingDots />
            </Animated.View>
          )}
          {answered && (
            <Animated.View entering={enter} style={{ alignSelf: 'flex-start', marginTop: samGap, transformOrigin: 'left bottom' }}>
              <IncomingBubble text={tr.aha.samAnswer} />
              <Text style={{ marginTop: ob.s(4), marginLeft: ob.s(4), fontFamily: Fonts.bodySemi, fontSize: ob.s(11), color: t.inkMuted }}>{tr.chat.readSecond}</Text>
            </Animated.View>
          )}
        </ScrollView>
        <ReplyField text={mood && !sent ? tr.aha.replies[mood] : ''} onSend={send} onWrap={onWrap} style={fieldStyle} />
        {/* Report the reply Flittry wrote in the chosen mood */}
        <View style={{ height: ob.s(22), marginTop: ob.s(6), alignItems: 'flex-end', justifyContent: 'center' }}>
          {mood && <ReportLink target={{ kind: 'demo_reply', screen: 'onboarding/aha', mood, demo: true, content: tr.aha.replies[mood] }} />}
        </View>
      </GlassCard>

      <View style={{ marginTop: ob.space.md }}>
        <SlideKeyboard onPick={setMood} onHold={setHolding} disabled={!!sent} hint={showIncoming} />
      </View>
    </OnboardingPage>
  );
}
