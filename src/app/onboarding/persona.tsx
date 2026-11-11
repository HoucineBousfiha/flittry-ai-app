import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { memo, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  FadeIn,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { PrimaryButton, SecondaryButton } from '@/components/onboarding/Buttons';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { ReportLink } from '@/components/report/ReportSheet';
import { PersonaCard, type CardData } from '@/components/onboarding/PersonaCard';
import { ShareCardSheet } from '@/components/onboarding/ShareCardSheet';
import { saveAnswers, useAnswers } from '@/components/onboarding/answers';
import { chosenMood, personaFor, type Answers } from '@/components/onboarding/recap';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { wordmarkUri } from '@/lib/imagekit';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import type { Strings } from '@/i18n/en';
import { Fonts, MoodColors, ONBOARDING_MOODS, useTheme, type MoodId } from '@/theme';

const TURNS = 2;
const SPIN_MS = 2600;
/** Card size on the ring (of the full card), and how much bigger the front card gets. */
const RING = 0.62;
const FRONT_BOOST = 0.12;
/** Cards on the ring (each mascot three times); only the front half shows. */
const CARDS = 15;
/** Perspective distance for the 3D ring, in points. */
const PERSPECTIVE = 1000;

function cardFor(a: Answers, m: MoodId, tr: Strings): CardData {
  const c = tr.card;
  return {
    name: a.name,
    mood: m,
    persona: c.personas[personaFor(a).persona],
    mascotName: tr.moods[m],
    number: `#${String(Math.max(a.name.length, 1) * 137).padStart(3, '0')}`,
    texts: c.list(a.style.vibe === 'chaotic' ? c.bold : c.sweet, a.style.length === 'short' ? c.short : c.long, a.style.emojis ? c.emojiHeavy : c.noEmojis),
    hardest: a.hardest[0] ? tr.hardest.tiles[a.hardest[0]].label : '—',
    stats: [
      { label: c.flirt, value: a.hardest.includes('flirt') ? 38 : 88, icon: 'sparkle' },
      { label: c.chaos, value: a.style.vibe === 'chaotic' ? 84 : 38, icon: 'bolt.fill' },
      { label: c.emoji, value: a.style.emojis ? 81 : 20, icon: 'face.smiling' },
      { label: c.replySpeed, value: a.tricky === 'ghost' ? 22 : a.tricky === 'fast' ? 98 : 60, icon: 'wifi' },
    ],
  };
}

/** An angle in degrees brought into -180…180. */
function wrapAngle(deg: number) {
  'worklet';
  let a = deg % 360;
  if (a > 180) a -= 360;
  if (a < -180) a += 360;
  return a;
}

/** Index of the card at the front for a given ring rotation. */
function frontIndex(turn: number, step: number, count: number) {
  'worklet';
  const i = Math.round(-turn / step) % count;
  return i < 0 ? i + count : i;
}

/**
 * Screen 14 — Texting persona + your Flittry card (merged).
 * A 3D ring of Flittry cards (one per mascot, twice round) spins in and stops on the mascot that
 * fits the answers. Then the user turns the ring (swipe, or tap a side card) to pick another
 * mascot; tapping the front card shows it full size. The front card is shared and saved as the default mood.
 */
export default function Persona() {
  const ob = useOB();
  const t = useTheme();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const a = useAnswers();

  // Sassy is only offered to 18+.
  const moods = useMemo(() => (a.adult ? ONBOARDING_MOODS : ONBOARDING_MOODS.filter((m) => m !== 'sassy')), [a.adult]);
  const wheel = useMemo(() => Array.from({ length: CARDS }, (_, i) => moods[i % moods.length]), [moods]);
  // One card per mascot, built once per answers (keeps the ring from redrawing cards).
  const cards = useMemo(() => Object.fromEntries(ONBOARDING_MOODS.map((m) => [m, cardFor(a, m, tr)])) as Record<MoodId, CardData>, [a, tr]);
  const count = wheel.length;
  const step = 360 / count;

  const winner = Math.max(0, wheel.indexOf(chosenMood(a)));
  const target = -(winner * step) - 360 * TURNS;

  const [landed, setLanded] = useState(reduceMotion);
  const [front, setFront] = useState(winner);
  const [preview, setPreview] = useState(false);
  const [sharePicker, setSharePicker] = useState(false);
  const mood = wheel[front];

  /** Ring rotation in degrees: card i sits at angle i·step + turn (0 = front). */
  const turn = useSharedValue(reduceMotion ? target : 0);
  const dragFrom = useSharedValue(0);
  /** True while a tap is being handled (the tap, not the pan, then decides where the ring goes). */
  const tapping = useSharedValue(false);
  /** Last swipe speed (px/s), for the throw when the finger lifts. */
  const speed = useSharedValue(0);
  /** 1 while the ring rests on a card (side cards blurred, the pick drawn sharp in the middle), 0 while it moves. */
  const rest = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) return;
    // Fast spin that slows down and stops on the matching mascot.
    turn.set(withDelay(300, withTiming(target, { duration: SPIN_MS, easing: Easing.bezier(0.15, 0.75, 0.25, 1) })));
    const timer = setTimeout(() => {
      setLanded(true);
      // Make sure the ring rests exactly on the card.
      turn.set(withTiming(target, { duration: 120 }, (done) => {
        'worklet';
        if (done) rest.set(withTiming(1, { duration: 180 }));
      }));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }, 300 + SPIN_MS);
    return () => clearTimeout(timer);
  }, [turn, rest, target, reduceMotion]);

  // A tick each time a card passes the front. The pick itself only changes once the ring settles:
  // re-rendering the screen for every passing card would make the scroll stutter.
  const tick = () => {
    Haptics.selectionAsync().catch(() => {});
  };
  useAnimatedReaction(
    () => frontIndex(turn.value, step, count),
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(tick);
    },
  );

  // Gestures run on the UI thread: the ring follows the finger, then springs to the nearest card.
  const W = ob.s(262);
  const degPerPx = step / ob.s(175);
  const cx = ob.content / 2;
  const frontHalf = (W * RING * (1 + FRONT_BOOST)) / 2;
  const snap = { damping: 20, stiffness: 150, mass: 0.8 };
  /** Springs the ring onto a card, then brings the blur and the sharp pick back. */
  const settleTo = (to: number) => {
    'worklet';
    turn.set(
      withSpring(to, snap, (done) => {
        'worklet';
        if (!done) return;
        turn.set(to);
        scheduleOnRN(setFront, frontIndex(to, step, count));
        // A short delay so the sharp card has already changed when it fades in.
        rest.set(withDelay(70, withTiming(1, { duration: 180 })));
      }),
    );
  };
  const openPreview = () => {
    setPreview(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };
  const pan = usePanGesture({
    enabled: landed,
    activeOffsetX: [-8, 8],
    failOffsetY: [-24, 24],
    onBegin: () => {
      'worklet';
      cancelAnimation(turn);
      dragFrom.set(turn.get());
      speed.set(0);
      tapping.set(false);
      rest.set(withTiming(0, { duration: 120 }));
    },
    onUpdate: (e) => {
      'worklet';
      turn.set(dragFrom.get() + e.translationX * degPerPx);
      speed.set(e.velocityX);
    },
    // Runs however the touch ends (swipe, tap, or cancelled), so the ring never stops between cards.
    onFinalize: () => {
      'worklet';
      if (tapping.get()) return; // the tap gesture picks the card
      // Carry on with the swipe's speed, then settle on a card.
      const to = Math.round((turn.get() + speed.get() * 0.22 * degPerPx) / step) * step;
      settleTo(to);
    },
  });
  const tap = useTapGesture({
    enabled: landed,
    maxDistance: 10,
    onActivate: () => {
      'worklet';
      tapping.set(true);
    },
    onDeactivate: (e) => {
      'worklet';
      const nearest = Math.round(turn.get() / step) * step;
      const x = e.x - cx;
      if (e.canceled || Math.abs(x) <= frontHalf) {
        settleTo(nearest);
        if (!e.canceled) scheduleOnRN(openPreview);
        return;
      }
      // A side card comes to the front.
      settleTo(nearest + (x > 0 ? -step : step));
    },
  });
  const gesture = useCompetingGestures(pan, tap);

  const next = () => {
    saveAnswers({ mood });
    goNext('/onboarding/persona');
  };

  const pad = ob.s(10); // room around the card so its shadow is in the shared image
  const boxW = W + pad * 2;
  const boxH = W * 1.52 + pad * 2;
  const areaH = boxH * RING * (1 + FRONT_BOOST) + ob.s(24);
  const radius = ob.s(445);
  const blurProps = useAnimatedProps(() => ({ intensity: rest.value * 4 }));
  const pickStyle = useAnimatedStyle(() => ({ opacity: rest.value }));
  const geo = useMemo<Geo>(() => ({ boxW, boxH, step, radius, cx, cy: areaH / 2 }), [boxW, boxH, step, radius, cx, areaH]);

  return (
    <OnboardingPage
      background="hero"
      scroll={false}
      contentStyle={{ justifyContent: 'center' }}
      primary={{ label: tr.persona.letsGo(tr.moods[mood]) }}
      footer={
        <View style={{ flexDirection: 'row', gap: ob.space.md }}>
          <View pointerEvents={landed ? 'auto' : 'none'} style={{ opacity: landed ? 1 : 0.45 }}>
            <SecondaryButton label={tr.persona.share} onPress={() => setSharePicker(true)} style={{ width: ob.s(110) }} />
          </View>
          <PrimaryButton label={landed ? tr.persona.letsGo(tr.moods[mood]) : tr.persona.spinning} locked={!landed} onPress={next} style={{ flex: 1 }} />
        </View>
      }>
      <View style={{ height: ob.title.line + ob.space.xs + ob.subtitle.line }}>
        <Animated.View key={landed ? 'a' : 'b'} entering={reduceMotion ? undefined : FadeIn.duration(250)}>
          <Title>{landed ? tr.persona.cardTitle : tr.persona.spinTitle}</Title>
          <Subtitle style={{ marginTop: ob.space.xs }}>{landed ? tr.persona.cardSubtitle : tr.persona.spinSubtitle}</Subtitle>
        </Animated.View>
      </View>

      <GestureDetector gesture={gesture}>
        {/* Full width so the ring runs off both edges of the screen */}
        <View style={{ marginTop: ob.space.lg, width: ob.content, height: areaH, alignSelf: 'center' }}>
          <Ring wheel={wheel} cards={cards} turn={turn} geo={geo} pad={pad} width={W} />
          {/* At rest: side cards blurred, the pick drawn sharp and exactly in the middle */}
          <AnimatedBlur pointerEvents="none" tint={t.scheme === 'dark' ? 'dark' : 'light'} animatedProps={blurProps} style={styles.blur} />
          <Animated.View
            pointerEvents="none"
            style={[{ position: 'absolute', left: cx - boxW / 2, top: areaH / 2 - boxH / 2, width: boxW, height: boxH, transform: [{ scale: RING * (1 + FRONT_BOOST) }] }, pickStyle]}>
            <View style={{ padding: pad }}>
              <PersonaCard data={cards[mood]} width={W} />
            </View>
          </Animated.View>
        </View>
      </GestureDetector>

      {/* Hint (keeps its room while spinning, so nothing jumps), and Report for the persona Flittry wrote */}
      <View style={{ marginTop: ob.space.sm, height: ob.s(22), alignItems: 'center', justifyContent: 'center' }}>
        {landed && (
          <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(200)}>
            <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.inkMuted }}>{tr.persona.hint}</Text>
          </Animated.View>
        )}
      </View>
      {landed && (
        <ReportLink
          style={{ alignSelf: 'center', marginTop: ob.space.xs }}
          target={{ kind: 'persona', screen: 'onboarding/persona', mood, demo: true, content: `${cards[mood].persona} · ${cards[mood].texts}` }}
        />
      )}

      {/* Share: pick one of the four card styles */}
      <ShareCardSheet data={cards[mood]} visible={sharePicker} onClose={() => setSharePicker(false)} />

      {/* Full-size view of the front card */}
      <Modal visible={preview} transparent animationType="fade" onRequestClose={() => setPreview(false)}>
        <Pressable accessibilityRole="button" accessibilityLabel={tr.common.close} onPress={() => setPreview(false)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(10,6,30,0.72)' }}>
          <SpinReveal data={cards[mood]} width={ob.s(300)} reduceMotion={reduceMotion} />
          <Text style={{ marginTop: ob.space.lg, fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: 'rgba(255,255,255,0.7)' }}>{tr.persona.tapClose}</Text>
        </Pressable>
      </Modal>
    </OnboardingPage>
  );
}

type Geo = { boxW: number; boxH: number; step: number; radius: number; cx: number; cy: number };
type RingProps = {
  wheel: MoodId[];
  cards: Record<MoodId, CardData>;
  turn: SharedValue<number>;
  geo: Geo;
  pad: number;
  width: number;
};

/**
 * The cards on the ring. Only the half facing the user shows: like a solid 3D ring, the cards
 * behind are hidden. Neighbours never overlap, so draw order does not matter. Each card's data is memoized, so
 * turning the ring only moves cards, it never redraws them.
 */
const Ring = memo(function Ring({ wheel, cards, turn, geo, pad, width }: RingProps) {
  return wheel.map((m, i) => (
    <RingCard key={i} index={i} turn={turn} geo={geo}>
      <View shouldRasterizeIOS style={{ padding: pad }}>
        <PersonaCard data={cards[m]} width={width} shadow={false} />
      </View>
    </RingCard>
  ));
});

type RingCardProps = { index: number; turn: SharedValue<number>; geo: Geo; children: React.ReactNode };

/**
 * One card on the 3D ring: cards stand around a vertical axis, the front one faces the user
 * (a little bigger) and the side ones turn away, then fade out before they go round the back.
 * Two layers: the outer one moves and scales the card flat (2D), the inner one turns it in 3D.
 * Keeping the 3D turn inside its own layer stops iOS from slicing cards where they cross each other.
 */
const RingCard = memo(function RingCard({ index, turn, geo, children }: RingCardProps) {
  // Each style reads turn.value itself: Reanimated only re-runs a style for the shared values
  // it reads directly (reading it through a helper left the ring frozen between renders).
  const place = useAnimatedStyle(() => {
    const a = wrapAngle(index * geo.step + turn.value);
    const rad = (a * Math.PI) / 180;
    const cos = Math.cos(rad);
    const depth = PERSPECTIVE / (PERSPECTIVE - geo.radius * (cos - 1));
    const boost = 1 + FRONT_BOOST * Math.max(0, 1 - Math.abs(a) / geo.step);
    return {
      // Fades out as it turns to the side; hidden behind.
      opacity: Math.min(Math.max((cos - 0.08) / 0.3, 0), 1),
      transform: [{ translateX: geo.radius * Math.sin(rad) }, { scale: RING * depth * boost }],
    };
  });
  const turnStyle = useAnimatedStyle(() => ({ transform: [{ perspective: PERSPECTIVE }, { rotateY: `${wrapAngle(index * geo.step + turn.value)}deg` }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', left: geo.cx - geo.boxW / 2, top: geo.cy - geo.boxH / 2, width: geo.boxW, height: geo.boxH }, place]}>
      <Animated.View style={[styles.fill, turnStyle]}>
        {children}
      </Animated.View>
    </Animated.View>
  );
});

/**
 * The full-size view of a card: it spins all the way round in 3D (its back shows halfway)
 * while growing, then stays facing the user.
 */
function SpinReveal({ data, width, reduceMotion }: { data: CardData; width: number; reduceMotion: boolean }) {
  const spin = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (!reduceMotion) spin.set(withTiming(1, { duration: 800, easing: Easing.out(Easing.cubic) }));
  }, [spin, reduceMotion]);
  const holder = useAnimatedStyle(() => ({
    transform: [{ perspective: 1200 }, { rotateY: `${spin.value * 360}deg` }, { scale: 0.62 + 0.38 * spin.value }],
  }));
  const face = useAnimatedStyle(() => ({ opacity: Math.cos(spin.value * 2 * Math.PI) >= 0 ? 1 : 0 }));
  const back = useAnimatedStyle(() => ({ opacity: Math.cos(spin.value * 2 * Math.PI) < 0 ? 1 : 0 }));
  return (
    <Animated.View style={holder}>
      <Animated.View style={face}>
        <PersonaCard data={data} width={width} />
      </Animated.View>
      {/* Mirrored so the back reads the right way round */}
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scaleX: -1 }] }, back]}>
        <CardBack mood={data.mood} width={width} />
      </Animated.View>
    </Animated.View>
  );
}

/** The back of a card: the mascot's color with the wordmark. */
function CardBack({ mood, width }: { mood: MoodId; width: number }) {
  const logo = width * 0.62;
  return (
    <View
      style={{
        flex: 1,
        borderRadius: width * 0.107,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundImage: `linear-gradient(160deg, ${MoodColors[mood]} 0%, #1A0F45 110%)`,
        borderWidth: 2,
        borderColor: 'rgba(255,255,255,0.35)',
      }}>
      <Image source={{ uri: wordmarkUri('dark') }} style={{ width: logo, height: logo / (1886 / 575) }} contentFit="contain" cachePolicy="memory-disk" />
    </View>
  );
}

const AnimatedBlur = Animated.createAnimatedComponent(BlurView);

const styles = StyleSheet.create({
  // Runs off both screen edges so the blur has no side edges.
  blur: { position: 'absolute', top: 0, bottom: 0, left: -60, right: -60 },
  fill: { flex: 1 },
});
