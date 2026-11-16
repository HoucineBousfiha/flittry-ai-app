import { GlassView } from 'expo-glass-effect';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { getAnswers } from '@/components/onboarding/answers';
import { OutgoingBubble, receive } from '@/components/onboarding/ChatParts';
import { Mascot, mascotIn, mascotOut } from '@/components/onboarding/Mascot';
import { nextExpression } from '@/components/onboarding/mascotExpressions';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { ReportLink } from '@/components/report/ReportSheet';
import { createShuffleBag } from '@/components/onboarding/shuffleBag';
import { BarMascot } from '@/components/onboarding/SlideKeyboard';
import { Sparkle } from '@/components/onboarding/Sparkle';
import { goNext } from '@/components/onboarding/steps';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { LIQUID_GLASS, useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { DIR, isRTL, useT } from '@/i18n';
import { requestGlowUp, type MoodRewrites } from '@/lib/onboardingAi';
import { Fonts, MoodColors, ONBOARDING_MOODS, tracking, useTheme } from '@/theme';
import { Text } from '@/components/AppText';

const nextText = createShuffleBag();

const TYPE_MS = 22;
/**
 * Until the first touch, the screen plays through the moods by itself. Each mood stays until
 * its rewrite has finished typing, then long enough to read it comfortably.
 */
const READ_MS = 2600;
const READ_MS_PER_CHAR = 35;

/**
 * Screen 10 (glow-up version): pick a mood and watch the same text get rewritten. AI consent comes
 * later in onboarding, so on a first run these are the screen's own rewrites; when AI is already
 * allowed (onboarding done again), the rewrites are written by the AI for this user (language, grammar, 18+); they take over at the
 * next mood change once they arrive, and the screen's own rewrites cover the wait or a failure.
 */
export default function GlowUp() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const texts = tr.glowUp.texts;
  const [textIndex, setTextIndex] = useState(() => nextText(texts.length));
  const item = texts[textIndex];
  const [index, setIndex] = useState(0);
  const [face, setFace] = useState(() => nextExpression(ONBOARDING_MOODS[0]));
  const [typed, setTyped] = useState(reduceMotion ? Infinity : 0);
  const [burst, setBurst] = useState(0);
  const [touched, setTouched] = useState(false);
  const current = useRef(0);
  // The AI's rewrites once they arrive (`ready`), and whether they're in use yet (`on`).
  const [ai, setAi] = useState<{ ready: MoodRewrites[] | null; on: boolean }>({ ready: null, on: false });
  const touch = useRef({ x: 0, page: 0 });
  const sel = useSharedValue(0);
  const spark = useSharedValue(0);

  const mood = ONBOARDING_MOODS[index];
  const aiRewrite = ai.on ? ai.ready?.[textIndex]?.[mood] : undefined;
  const rewrite = aiRewrite ?? item.rewrites[mood];

  useEffect(() => {
    requestGlowUp(
      texts.map((x) => x.text),
      getAnswers(),
    ).then((rewrites) => {
      if (rewrites) setAi((state) => ({ ...state, ready: rewrites }));
    });
  }, [texts]);
  const chars = Array.from(rewrite);

  const select = (i: number) => {
    if (i === current.current) return;
    current.current = i;
    setIndex(i);
    // Switch to the AI's rewrites only between moods, never halfway through one being typed.
    setAi((state) => (state.ready && !state.on ? { ...state, on: true } : state));
    setFace(nextExpression(ONBOARDING_MOODS[i]));
    setTyped(reduceMotion ? Infinity : 0);
    setBurst((n) => n + 1);
    sel.value = reduceMotion ? i : withTiming(i, { duration: 180, easing: Easing.out(Easing.cubic) });
    if (!reduceMotion) spark.value = withSequence(withTiming(1, { duration: 220 }), withTiming(0, { duration: 260 }));
  };

  /** A choice made by the user: stops the auto-play and ticks when the mood changes. */
  const choose = (i: number) => {
    setTouched(true);
    if (i !== current.current) Haptics.selectionAsync().catch(() => {});
    select(i);
  };

  // Types the rewrite out each time the mood changes.
  useEffect(() => {
    if (reduceMotion) return;
    const total = Array.from(rewrite).length;
    let count = 0;
    const timer = setInterval(() => {
      count += 1;
      setTyped(count);
      if (count >= total) clearInterval(timer);
    }, TYPE_MS);
    return () => clearInterval(timer);
  }, [rewrite, reduceMotion]);

  // Auto-play until the user takes over; a new text comes in after each full round of moods.
  useEffect(() => {
    if (touched || reduceMotion) return;
    const timer = setTimeout(() => {
      const next = (index + 1) % ONBOARDING_MOODS.length;
      if (next === 0) setTextIndex(nextText(texts.length));
      select(next);
    }, chars.length * TYPE_MS + READ_MS + chars.length * READ_MS_PER_CHAR);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, touched, reduceMotion]);

  const sparkStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + spark.value * 0.7 }, { rotate: `${spark.value * 140}deg` }] }));

  // Mood bar geometry (same look as the bar on "Now you try").
  const barW = ob.content;
  const barH = ob.s(80);
  const barPad = ob.s(6);
  const slotW = (barW - barPad * 2) / ONBOARDING_MOODS.length;
  const highlightStyle = useAnimatedStyle(() => ({ transform: [{ translateX: slotW * sel.value * DIR }] }));
  const slotAt = (x: number) => {
    const last = ONBOARDING_MOODS.length - 1;
    const slot = Math.min(last, Math.max(0, Math.floor((x - barPad) / slotW)));
    return isRTL ? last - slot : slot; // the moods run right to left in RTL
  };
  const onGrant = (e: GestureResponderEvent) => {
    touch.current = { x: e.nativeEvent.locationX, page: e.nativeEvent.pageX };
    choose(slotAt(touch.current.x));
  };
  const onMove = (e: GestureResponderEvent) => choose(slotAt(touch.current.x + e.nativeEvent.pageX - touch.current.page));

  const label = { fontFamily: Fonts.bodyBold, fontSize: ob.s(12), letterSpacing: tracking(0.8), color: t.inkMuted };
  const line = { flex: 1, height: 1, backgroundColor: t.radio, opacity: 0.4 };
  const size = ob.s(96);
  const color = MoodColors[mood];
  const Surface = LIQUID_GLASS ? GlassView : View;

  return (
    <OnboardingPage scroll={false} contentStyle={{ paddingTop: ob.space.sm, paddingBottom: ob.space.md }} primary={{ label: tr.glowUp.cta, onPress: () => goNext('/onboarding/glow-up') }}>
      <Title>{tr.glowUp.title}</Title>
      <Subtitle style={{ marginTop: ob.space.xs }}>{tr.glowUp.subtitle}</Subtitle>

      <GlassCard style={{ flex: 1, maxHeight: ob.s(330), marginTop: ob.space.md, padding: ob.s(16), overflow: 'hidden', justifyContent: 'space-between' }}>
        {/* The card takes on the mood's color */}
        <Animated.View
          key={`tint-${mood}`}
          pointerEvents="none"
          entering={reduceMotion ? undefined : FadeIn.duration(280)}
          exiting={reduceMotion ? undefined : FadeOut.duration(280)}
          style={[StyleSheet.absoluteFill, { backgroundImage: `linear-gradient(200deg, ${color}00 40%, ${color}22 100%)` }]}
        />

        <View>
          <Text style={label}>{tr.glowUp.yourText}</Text>
          <Animated.View
            key={item.text}
            entering={reduceMotion || burst === 0 ? undefined : receive}
            style={{
              alignSelf: 'flex-end',
              maxWidth: '88%',
              marginTop: ob.s(4),
              paddingHorizontal: ob.s(14),
              paddingVertical: ob.s(9),
              borderRadius: ob.s(18),
              borderBottomRightRadius: ob.s(5),
              backgroundColor: t.bubbleGrey,
            }}>
            <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(16), color: t.ink }}>{item.text}</Text>
          </Animated.View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(8) }}>
          <View style={line} />
          <Animated.View style={sparkStyle}>
            <Sparkle size={ob.s(14)} color={t.icon} />
          </Animated.View>
          <Text style={label}>{tr.glowUp.withMood(tr.moods[mood])}</Text>
          <View style={line} />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(10), minHeight: size }}>
          <View style={{ width: size, height: size }}>
            {burst > 0 && !reduceMotion && <Burst key={burst} color={color} size={size} />}
            <Animated.View
              key={`${mood}-${face}`}
              entering={reduceMotion || burst === 0 ? undefined : mascotIn}
              exiting={reduceMotion ? undefined : mascotOut}
              style={{ position: 'absolute', left: 0, top: 0 }}>
              <Mascot mood={mood} expression={face} size={size} />
            </Animated.View>
          </View>
          <View style={{ flex: 1, alignItems: 'flex-end' }}>
            <Animated.View
              key={rewrite}
              entering={reduceMotion ? undefined : receive}
              style={{ borderRadius: ob.s(18), boxShadow: `0 4px 10px ${color}40`, transformOrigin: 'right bottom' }}>
              <OutgoingBubble text={chars.slice(0, typed).join('') || ' '} />
            </Animated.View>
          </View>
        </View>
        <ReportLink style={{ alignSelf: 'flex-end', marginTop: ob.space.xs }} target={{ kind: 'rewrite', screen: 'onboarding/glow-up', mood, demo: !aiRewrite, content: `${item.text} → ${rewrite}` }} />
      </GlassCard>

      {/* Mood bar: tap or slide */}
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={tr.glowUp.moodA11y}
        accessibilityValue={{ text: tr.moods[mood] }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => choose(Math.min(ONBOARDING_MOODS.length - 1, Math.max(0, index + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={onGrant}
        onResponderMove={onMove}
        style={{ marginTop: ob.space.md, height: barH }}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Surface
            style={[
              StyleSheet.absoluteFill,
              { borderRadius: ob.s(26) },
              LIQUID_GLASS ? null : { backgroundColor: t.glass, borderWidth: 1.5, borderColor: t.glassBorder, boxShadow: t.glassShadow },
            ]}
          />
          <Animated.View
            style={[
              {
                position: 'absolute',
                left: barPad,
                top: barPad,
                width: slotW,
                height: barH - barPad * 2,
                borderRadius: ob.s(20),
                backgroundColor: t.row,
                borderWidth: 1.5,
                borderColor: t.rowSelectedBorder,
                boxShadow: '0 4px 14px rgba(122,77,240,0.28)',
              },
              highlightStyle,
            ]}
          />
          <View style={{ flex: 1, flexDirection: 'row', paddingHorizontal: barPad, alignItems: 'center' }}>
            {ONBOARDING_MOODS.map((m, i) => (
              <View key={m} style={{ width: slotW, alignItems: 'center' }}>
                <BarMascot mood={m} index={i} size={ob.s(46)} sel={sel} />
              </View>
            ))}
          </View>
        </View>
      </View>
    </OnboardingPage>
  );
}

const DOTS = [0, 1, 2, 3, 4, 5, 6, 7];

/** A small burst of the mood's color behind the mascot when it changes. */
function Burst({ color, size }: { color: string; size: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: size / 2, top: size / 2 }}>
      {DOTS.map((i) => (
        <BurstDot key={i} angle={(i / DOTS.length) * Math.PI * 2 + 0.3} color={color} distance={size * (i % 2 ? 0.74 : 0.62)} dot={size * (i % 2 ? 0.07 : 0.1)} />
      ))}
    </View>
  );
}

function BurstDot({ angle, color, distance, dot }: { angle: number; color: string; distance: number; dot: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(1, { duration: 560, easing: Easing.out(Easing.cubic) });
  }, [p]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - p.value,
    transform: [{ translateX: Math.cos(angle) * distance * p.value }, { translateY: Math.sin(angle) * distance * p.value }, { scale: 1 - 0.5 * p.value }],
  }));
  return <Animated.View style={[{ position: 'absolute', left: -dot / 2, top: -dot / 2, width: dot, height: dot, borderRadius: dot / 2, backgroundColor: color }, style]} />;
}
