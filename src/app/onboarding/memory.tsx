import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';

import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { Sparkle } from '@/components/onboarding/Sparkle';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { Title, emphasize } from '@/components/onboarding/Typography';
import { isRTL, useT } from '@/i18n';
import { setChatMemory } from '@/lib/chatMemory';
import { Fonts, useTheme } from '@/theme';
import { Text } from '@/components/AppText';

/**
 * Chat Memory (Flittry Plus), right after the user tried the keyboard. A 5-second motion loop
 * explains it without words: three chat messages land, each sends a glowing dot into Flittry's
 * memory (a brain that fills three slots); a new message arrives, the memory lights up and a reply
 * pops out of it, with a sparkle and a ✓. Then it fades and plays again. One title, one line, a
 * gray sentence under the film saying what it remembers, one privacy note. Turning it on here is the user's yes; it works once Plus is on.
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
    <OnboardingPage header={false} contentStyle={{ justifyContent: 'center', gap: ob.space.lg }} primary={{ label: m.turnOn, onPress: turnOn }} secondary={{ label: m.notNow, onPress: next }}>
      <View>
        <Title>{emphasize(m.title, { color: t.accent })}</Title>
        <Text style={{ marginTop: ob.s(8), fontFamily: Fonts.bodySemi, fontSize: ob.s(18), lineHeight: ob.s(24), color: t.inkMuted, textAlign: 'center' }}>{m.subtitle}</Text>
      </View>
      <MemoryFilm />
      <View style={{ gap: ob.s(10) }}>
        {/* What it does, in one gray sentence, under the film. */}
        <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(15), lineHeight: ob.s(21), color: t.inkMuted, textAlign: 'center', paddingHorizontal: ob.s(8) }}>{m.about}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: ob.s(6) }}>
          <SymbolView name="lock.fill" size={ob.s(12)} tintColor={t.inkMuted} />
          <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.inkMuted }}>{m.private}</Text>
        </View>
      </View>
    </OnboardingPage>
  );
}

// --- The motion film -----------------------------------------------------------------------------

/** One loop (ms), and when each beat happens in it. */
const LOOP = 5200;
const BEAT = {
  messages: [200, 900, 1600],
  /** Each message's dot flies to the memory, starting this long after the message. */
  dotAfter: 300,
  dotFor: 400,
  question: 2600,
  glow: 2950,
  reply: 3300,
  fadeOut: 4650,
};

/** The stage, in design points (scaled with the screen). React Native mirrors `left` in Arabic; the dots' movement is mirrored by hand. */
const STAGE = { w: 310, h: 250 };
const BUBBLE_H = 30;
const MESSAGES = [
  { x: 0, y: 6, w: 132, mine: false, bars: [70, 40] },
  { x: 62, y: 46, w: 110, mine: true, bars: [56] },
  { x: 0, y: 86, w: 156, mine: false, bars: [84, 34] },
];
const QUESTION = { x: 0, y: 140, w: 120 };
const REPLY = { x: 128, y: 200, w: 182, h: 38 };
const CORE = { cx: 254, cy: 82, r: 32 };

/** 0 → 1 between `start` and `start + duration` (ms in the loop), 1 until the fade, then 0. */
function progress(clock: number, start: number, duration: number) {
  'worklet';
  const p = interpolate(clock, [start, start + duration], [0, 1], 'clamp');
  const fade = interpolate(clock, [BEAT.fadeOut, BEAT.fadeOut + 350], [1, 0], 'clamp');
  return p * fade;
}

function MemoryFilm() {
  const ob = useOB();
  const reduce = useReducedMotion();
  const clock = useSharedValue(reduce ? 4200 : 0);
  useEffect(() => {
    if (reduce) return;
    clock.value = withRepeat(withTiming(LOOP, { duration: LOOP, easing: Easing.linear }), -1, false);
  }, [reduce, clock]);
  const k = ob.s(1);
  return (
    <View accessible accessibilityRole="image" style={{ alignSelf: 'center', width: STAGE.w * k, height: STAGE.h * k }}>
      {MESSAGES.map((msg, i) => (
        <Bubble key={i} clock={clock} at={BEAT.messages[i]} x={msg.x} y={msg.y} w={msg.w} mine={msg.mine} bars={msg.bars} />
      ))}
      {MESSAGES.map((msg, i) => (
        <Dot key={`dot-${i}`} clock={clock} at={BEAT.messages[i] + BEAT.dotAfter} fromX={msg.x + msg.w} fromY={msg.y + BUBBLE_H / 2} />
      ))}
      <Bubble clock={clock} at={BEAT.question} x={QUESTION.x} y={QUESTION.y} w={QUESTION.w} mine={false} bars={[46]} question />
      <Beam clock={clock} />
      <Core clock={clock} />
      <Reply clock={clock} />
    </View>
  );
}

/** A chat message, drawn as a shape with text lines inside. `question`: the new message, with a "?". */
function Bubble({ clock, at, x, y, w, mine, bars, question }: { clock: SharedValue<number>; at: number; x: number; y: number; w: number; mine: boolean; bars: number[]; question?: boolean }) {
  const t = useTheme();
  const ob = useOB();
  const k = ob.s(1);
  const style = useAnimatedStyle(() => {
    const p = progress(clock.value, at, 260);
    return { opacity: p, transform: [{ translateY: (1 - p) * 10 * k }, { scale: 0.9 + p * 0.1 }] };
  });
  const tail = mine ? { borderBottomEndRadius: 5 * k } : { borderBottomStartRadius: 5 * k };
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: x * k,
          top: y * k,
          width: w * k,
          height: BUBBLE_H * k,
          borderRadius: 15 * k,
          ...tail,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 12 * k,
          gap: 6 * k,
          backgroundColor: mine ? t.violetDeep : t.surfaceRaised,
          backgroundImage: mine ? t.primaryGradient : undefined,
          borderWidth: mine ? 0 : 1,
          borderColor: question ? t.accent : t.divider,
          boxShadow: question ? `0 4px 16px ${t.accent}40` : '0 3px 10px rgba(91,57,227,0.10)',
        },
        style,
      ]}>
      {bars.map((b, i) => (
        <View key={i} style={{ width: b * k * (bars.length > 1 ? 0.6 : 1), height: 7 * k, borderRadius: 999, backgroundColor: mine ? t.onPrimary : t.inkSoft, opacity: mine ? 0.85 : 0.45 }} />
      ))}
      {question && <Text style={{ fontFamily: Fonts.bodyBold, fontSize: 15 * k, color: t.accent }}>?</Text>}
    </Animated.View>
  );
}

/** A glowing dot flying from a message into the memory. */
function Dot({ clock, at, fromX, fromY }: { clock: SharedValue<number>; at: number; fromX: number; fromY: number }) {
  const t = useTheme();
  const ob = useOB();
  const k = ob.s(1);
  const size = 10;
  const style = useAnimatedStyle(() => {
    const p = interpolate(clock.value, [at, at + BEAT.dotFor], [0, 1], 'clamp');
    const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    const x = fromX + (CORE.cx - fromX) * eased;
    // A small arc on the way.
    const y = fromY + (CORE.cy - fromY) * eased - Math.sin(eased * Math.PI) * 18;
    const visible = p > 0 && p < 1 ? 1 : 0;
    return { opacity: visible, transform: [{ translateX: (isRTL ? STAGE.w - x : x) * k - (size * k) / 2 }, { translateY: y * k - (size * k) / 2 }, { scale: 1 - eased * 0.4 }] };
  });
  return <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: size * k, height: size * k, borderRadius: 999, backgroundColor: t.accent, boxShadow: `0 0 10px ${t.accent}` }, style]} />;
}

/** Flittry's memory: a brain on a glowing core, three slots that fill as messages arrive, a flash before the reply. */
function Core({ clock }: { clock: SharedValue<number> }) {
  const t = useTheme();
  const ob = useOB();
  const k = ob.s(1);
  const size = CORE.r * 2;
  const arrivals = BEAT.messages.map((m) => m + BEAT.dotAfter + BEAT.dotFor);
  const coreStyle = useAnimatedStyle(() => {
    const c = clock.value;
    // A small bump at each arrival, a bigger one when it lights up for the reply.
    const bump = arrivals.reduce((s, a) => s + interpolate(c, [a - 20, a + 90, a + 260], [0, 0.12, 0], 'clamp'), 0);
    const flash = interpolate(c, [BEAT.glow, BEAT.glow + 150, BEAT.glow + 450], [0, 0.22, 0], 'clamp');
    return { transform: [{ scale: 1 + bump + flash }] };
  });
  const haloStyle = useAnimatedStyle(() => {
    const c = clock.value;
    const p = interpolate(c, [BEAT.glow, BEAT.glow + 600], [0, 1], 'clamp');
    return { opacity: p > 0 && p < 1 ? 0.6 * (1 - p) : 0, transform: [{ scale: 1 + p * 0.9 }] };
  });
  return (
    <View style={{ position: 'absolute', left: (CORE.cx - CORE.r) * k, top: (CORE.cy - CORE.r) * k, width: size * k, alignItems: 'center' }}>
      <View style={{ width: size * k, height: size * k, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[{ position: 'absolute', width: size * k, height: size * k, borderRadius: 999, borderWidth: 3 * k, borderColor: t.accent }, haloStyle]} />
        <Animated.View
          style={[
            { width: size * k, height: size * k, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundImage: t.primaryGradient, backgroundColor: t.violetDeep, boxShadow: `0 0 22px ${t.accent}77` },
            coreStyle,
          ]}>
          <SymbolView name="brain.head.profile" size={28 * k} tintColor={t.onPrimary} weight="semibold" />
        </Animated.View>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 * k, marginTop: 10 * k }}>
        {arrivals.map((a, i) => (
          <Slot key={i} clock={clock} at={a} />
        ))}
      </View>
    </View>
  );
}

/** One of the memory's three slots: lights up when its message arrives. */
function Slot({ clock, at }: { clock: SharedValue<number>; at: number }) {
  const t = useTheme();
  const ob = useOB();
  const k = ob.s(1);
  const style = useAnimatedStyle(() => ({ opacity: 0.25 + 0.75 * progress(clock.value, at - 40, 160) }));
  return <Animated.View style={[{ width: 14 * k, height: 6 * k, borderRadius: 999, backgroundColor: t.accent }, style]} />;
}

/** The line from the memory down to the reply, drawn as it lights up. */
function Beam({ clock }: { clock: SharedValue<number> }) {
  const t = useTheme();
  const ob = useOB();
  const k = ob.s(1);
  const top = CORE.cy + CORE.r + 22;
  const height = REPLY.y - top;
  const style = useAnimatedStyle(() => {
    const p = progress(clock.value, BEAT.glow + 100, 300);
    return { opacity: p > 0 ? 1 : 0, transform: [{ scaleY: p }] };
  });
  return (
    <Animated.View
      style={[
        { position: 'absolute', left: (CORE.cx - 1.5) * k, top: top * k, width: 3 * k, height: height * k, borderRadius: 999, backgroundImage: `linear-gradient(180deg, ${t.accent} 0%, ${t.accent}22 100%)`, transformOrigin: 'top' },
        style,
      ]}
    />
  );
}

/** The reply that fits: pops out under the memory, with a sparkle and a ✓. */
function Reply({ clock }: { clock: SharedValue<number> }) {
  const t = useTheme();
  const ob = useOB();
  const k = ob.s(1);
  const bubbleStyle = useAnimatedStyle(() => {
    const p = progress(clock.value, BEAT.reply, 320);
    const pop = interpolate(p, [0, 0.7, 1], [0.6, 1.08, 1]);
    return { opacity: p, transform: [{ scale: pop }] };
  });
  const sparkStyle = useAnimatedStyle(() => {
    const p = progress(clock.value, BEAT.reply + 220, 300);
    return { opacity: p, transform: [{ scale: 0.4 + p * 0.6 }, { rotate: `${(1 - p) * 90}deg` }] };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: REPLY.x * k, top: REPLY.y * k, width: REPLY.w * k, height: REPLY.h * k }, bubbleStyle]}>
      <View
        style={{
          flex: 1,
          borderRadius: 18 * k,
          borderBottomEndRadius: 5 * k,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 12 * k,
          gap: 8 * k,
          backgroundImage: t.primaryGradient,
          backgroundColor: t.violetDeep,
          boxShadow: `0 8px 22px ${t.accent}55`,
        }}>
        <View style={{ flex: 1, gap: 5 * k }}>
          <View style={{ width: '85%', height: 7 * k, borderRadius: 999, backgroundColor: t.onPrimary, opacity: 0.9 }} />
          <View style={{ width: '50%', height: 7 * k, borderRadius: 999, backgroundColor: t.onPrimary, opacity: 0.6 }} />
        </View>
        <View style={{ width: 22 * k, height: 22 * k, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: t.success }}>
          <SymbolView name="checkmark" size={11 * k} tintColor="#FFFFFF" weight="bold" />
        </View>
      </View>
      <Animated.View style={[{ position: 'absolute', top: -12 * k, start: -10 * k }, sparkStyle]}>
        <Sparkle size={20 * k} color={t.accent} />
      </Animated.View>
    </Animated.View>
  );
}
