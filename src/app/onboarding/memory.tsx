import * as Haptics from 'expo-haptics';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, ZoomIn, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { ChatHeader, IncomingBubble, OutgoingBubble, receive } from '@/components/onboarding/ChatParts';
import { Mascot } from '@/components/onboarding/Mascot';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { Sparkle } from '@/components/onboarding/Sparkle';
import { goNext } from '@/components/onboarding/steps';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Title, emphasize } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import { setChatMemory } from '@/lib/chatMemory';
import { Fonts, MoodColors, useTheme } from '@/theme';
import { Text } from '@/components/AppText';

/** When each part of the scene arrives (ms): the old messages, the remembered detail, the new message, the two replies. */
const AT = { earlier: 0, remembered: 700, incoming: 1300, without: 1900, with: 2400 };

/**
 * Chat Memory (Flittry Plus), right after the user tried the keyboard: what it gives, shown rather
 * than told. Sam's chat from screens 3 and 5: an earlier joke (pineapple pizza 🍍), Flittry keeps it
 * ("Remembered"), Sam's new message, then the reply without memory (flat, crossed out) next to the
 * one with it (the callback). Three short facts (on the iPhone, gone after 48 h, Plus), then Turn it
 * on / Not now. Turning it on here is the user's yes (the screen says what it remembers and where);
 * it works once Plus is on, and can be changed in Settings or the keyboard.
 */
export default function Memory() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const m = tr.chatMemoryOnboarding;
  const next = () => goNext('/onboarding/memory');
  const turnOn = () => {
    setChatMemory(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    next();
  };

  return (
    <OnboardingPage
      contentStyle={{ justifyContent: 'space-evenly', paddingVertical: ob.space.sm, gap: ob.space.md }}
      primary={{ label: m.turnOn, onPress: turnOn }}
      secondary={{ label: m.notNow, onPress: next }}>
      <View>
        <Title>{emphasize(m.title, { color: t.accent })}</Title>
        <Text style={{ marginTop: ob.s(8), fontFamily: Fonts.bodySemi, fontSize: ob.s(18), lineHeight: ob.s(24), color: t.ink, textAlign: 'center' }}>{m.subtitle}</Text>
      </View>

      {/* The chat: earlier messages, the detail Flittry keeps, Sam's new message. */}
      <GlassCard radius={ob.s(22)} style={{ paddingVertical: ob.s(12), paddingHorizontal: ob.s(14), gap: ob.s(8) }}>
        <ChatHeader status={m.status} />
        <Animated.View entering={FadeIn.delay(AT.earlier).duration(260)} style={{ gap: ob.s(6), opacity: 0.55 }}>
          <View style={{ alignSelf: 'flex-start', maxWidth: '80%' }}>
            <IncomingBubble text={m.earlierThem} />
          </View>
          <View style={{ alignSelf: 'flex-end', maxWidth: '80%' }}>
            <OutgoingBubble text={m.earlierMe} />
          </View>
        </Animated.View>
        <RememberedChip label={m.remembered} />
        <Animated.View entering={receive.delay(AT.incoming)} style={{ alignSelf: 'flex-start', maxWidth: '80%' }}>
          <IncomingBubble text={m.newThem} />
        </Animated.View>
      </GlassCard>

      {/* The two replies: without memory (flat) and with it (the callback). */}
      <View style={{ gap: ob.s(8) }}>
        <Animated.View entering={FadeInDown.delay(AT.without).duration(280)}>
          <ReplyCard label={m.without} text={m.withoutReply} />
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(AT.with).duration(320).easing(Easing.out(Easing.back(1.6)))}>
          <ReplyCard label={m.with} text={m.withReply} smart />
        </Animated.View>
      </View>

      {/* Three short facts. */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: ob.s(8) }}>
        <Fact icon="lock.iphone" label={m.facts.device} />
        <Fact icon="clock.arrow.circlepath" label={m.facts.forget} />
        <Fact icon="crown.fill" label={m.facts.plus} tint={MoodColors.confident} />
      </View>
      <Text style={{ fontFamily: Fonts.body, fontSize: ob.caption.size, lineHeight: ob.caption.line, color: t.inkMuted, textAlign: 'center' }}>{m.note}</Text>
    </OnboardingPage>
  );
}

/** The detail Flittry keeps from earlier: pops in, then breathes. */
function RememberedChip({ label }: { label: string }) {
  const t = useTheme();
  const ob = useOB();
  const reduce = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (reduce) return;
    pulse.value = withDelay(AT.remembered + 400, withRepeat(withSequence(withTiming(1.06, { duration: 700 }), withTiming(1, { duration: 700 })), -1));
  }, [reduce, pulse]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  return (
    <Animated.View entering={ZoomIn.delay(AT.remembered).duration(300)} style={[{ alignSelf: 'center' }, style]}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: ob.s(6),
          paddingVertical: ob.s(5),
          paddingHorizontal: ob.s(12),
          borderRadius: 999,
          backgroundColor: `${t.accent}1F`,
          borderWidth: 1,
          borderColor: `${t.accent}55`,
          boxShadow: `0 0 18px ${t.accent}40`,
        }}>
        <SymbolView name="brain.head.profile" size={ob.s(14)} tintColor={t.accent} weight="semibold" />
        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(13), color: t.accent }}>{label}</Text>
        <Text style={{ fontSize: ob.s(14) }}>🍍</Text>
      </View>
    </Animated.View>
  );
}

/** A reply Flittry could write. `smart`: the one with Chat Memory (glowing, a mascot cheering it). */
function ReplyCard({ label, text, smart }: { label: string; text: string; smart?: boolean }) {
  const t = useTheme();
  const ob = useOB();
  const mascot = ob.s(44);
  return (
    <View
      style={{
        borderRadius: ob.s(18),
        paddingVertical: ob.s(10),
        paddingStart: ob.s(14),
        paddingEnd: smart ? mascot + ob.s(10) : ob.s(14),
        backgroundColor: smart ? t.surfaceRaised : 'transparent',
        borderWidth: smart ? 1.5 : 1,
        borderColor: smart ? t.accent : t.divider,
        borderStyle: smart ? 'solid' : 'dashed',
        boxShadow: smart ? `0 6px 20px ${t.accent}33` : undefined,
        opacity: smart ? 1 : 0.6,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(5) }}>
        {smart ? <Sparkle size={ob.s(12)} color={t.accent} /> : <SymbolView name="xmark" size={ob.s(10)} tintColor={t.inkMuted} weight="bold" />}
        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(12), color: smart ? t.accent : t.inkMuted }}>{label}</Text>
      </View>
      <Text
        style={{
          marginTop: ob.s(3),
          fontFamily: smart ? Fonts.bodyBold : Fonts.body,
          fontSize: ob.s(16),
          lineHeight: ob.s(22),
          color: smart ? t.ink : t.inkMuted,
          textDecorationLine: smart ? 'none' : 'line-through',
        }}>
        {text}
      </Text>
      {smart && (
        <View style={{ position: 'absolute', end: ob.s(6), bottom: -ob.s(6) }}>
          <Mascot mood="playful" set="hero" size={mascot} glow={false} />
        </View>
      )}
    </View>
  );
}

function Fact({ icon, label, tint }: { icon: SFSymbol; label: string; tint?: string }) {
  const t = useTheme();
  const ob = useOB();
  const color = tint ?? t.accent;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(6), paddingVertical: ob.s(6), paddingHorizontal: ob.s(10), borderRadius: 999, backgroundColor: `${color}14` }}>
      <SymbolView name={icon} size={ob.s(13)} tintColor={color} weight="semibold" />
      <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(13), color: t.ink }}>{label}</Text>
    </View>
  );
}
