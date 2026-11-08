import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutUp,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

import { ChatHeader, IncomingBubble, TypingDots, receive } from '@/components/onboarding/ChatParts';
import { Mascot } from '@/components/onboarding/Mascot';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { Fonts, useTheme } from '@/theme';

type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';

/** The time-lapse: Read line, how long it lasts, the season on the card and the mascots' faces. */
const STAGES: { label: string; ms: number; season: SeasonId | null; faces: [number, number, number] }[] = [
  // A plain chat for the first days; the seasons only start once time really drags.
  { label: 'Sunday', ms: 1300, season: null, faces: [1, 3, 1] },
  { label: 'Monday', ms: 1100, season: null, faces: [1, 3, 1] },
  { label: 'Tuesday', ms: 1100, season: null, faces: [3, 3, 6] },
  { label: 'Last month', ms: 3000, season: 'spring', faces: [3, 1, 6] },
  { label: '3 months ago', ms: 3000, season: 'summer', faces: [3, 1, 6] },
  { label: '6 months ago', ms: 3000, season: 'autumn', faces: [4, 5, 2] },
  { label: '9 months ago', ms: 3000, season: 'winter', faces: [4, 4, 4] },
  { label: 'A year ago', ms: 3000, season: 'spring', faces: [4, 4, 5] },
];

/** Illustration colors (the art looks the same in both themes). */
const ART: Record<SeasonId, { sky: string; ground: string; piece?: { icon: SymbolViewProps['name']; color: string } }> = {
  spring: { sky: '248,160,196', ground: '#9BD98E', piece: { icon: 'camera.macro', color: '#F58DB8' } },
  summer: { sky: '255,204,102', ground: '#6CC36B' },
  autumn: { sky: '233,136,64', ground: '#D9A441', piece: { icon: 'leaf.fill', color: '#E0782C' } },
  winter: { sky: '130,190,245', ground: '#F4F8FE', piece: { icon: 'snowflake', color: '#FFFFFF' } },
};

/** Wind strength per season: tree sway (degrees) and how many gusts cross the card. */
const WIND: Record<SeasonId, { sway: number; gusts: number }> = {
  spring: { sway: 1.6, gusts: 2 },
  summer: { sway: 1, gusts: 1 },
  autumn: { sway: 4, gusts: 4 },
  winter: { sway: 3, gusts: 3 },
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Screen 10 (left on read version): a message left unanswered while a whole year goes by. */
export default function LeftOnRead() {
  const t = useTheme();
  const ob = useOB();
  const reduceMotion = useReducedMotion();
  const [typing, setTyping] = useState(false);
  const [shown, setShown] = useState(reduceMotion);
  const [stage, setStage] = useState(0);
  const sway = useSharedValue(0.5);

  useEffect(() => {
    if (reduceMotion) return;
    sway.value = withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.sin) }), -1, true);
    let alive = true;
    (async () => {
      await sleep(400);
      if (!alive) return;
      setTyping(true);
      await sleep(700);
      if (!alive) return;
      setTyping(false);
      setShown(true);
      await sleep(STAGES[0].ms);
      while (alive) {
        for (let i = 1; i < STAGES.length && alive; i++) {
          setStage(i);
          await sleep(STAGES[i].ms);
        }
        if (alive) setStage(0);
        await sleep(STAGES[0].ms);
      }
    })();
    return () => {
      alive = false;
    };
  }, [reduceMotion, sway]);

  const { label, season, faces } = STAGES[stage];
  const size = ob.s(58);
  const cardH = ob.s(250);

  return (
    <OnboardingPage primary={{ label: 'Phew, okay', onPress: () => goNext('/onboarding/left-on-read') }}>
      <GlassCard style={{ height: cardH, padding: ob.s(14), overflow: 'hidden' }}>
        {/* The scene: drawn first, so the chat stays on top */}
        {season && <Scene key={season} season={season} cardH={cardH} sway={sway} still={reduceMotion} />}

        <ChatHeader typing={typing} />
        <View style={{ marginTop: ob.s(12) }}>
          {typing && (
            <Animated.View entering={reduceMotion ? undefined : receive}>
              <TypingDots />
            </Animated.View>
          )}
          {shown && (
            <Animated.View entering={reduceMotion ? undefined : receive} style={{ alignSelf: 'flex-start', transformOrigin: 'left bottom' }}>
              <IncomingBubble text="so… do you like me or not? 👀" />
              {/* The label rolls upward as time passes */}
              <View style={{ height: ob.s(20), marginTop: ob.s(4), marginLeft: ob.s(4), overflow: 'hidden', justifyContent: 'center' }}>
                <Animated.Text
                  key={label}
                  entering={reduceMotion ? undefined : FadeInDown.duration(160)}
                  exiting={reduceMotion ? undefined : FadeOutUp.duration(120)}
                  style={{ position: 'absolute', fontFamily: Fonts.bodyBold, fontSize: ob.s(12), color: t.inkMuted, width: ob.s(200) }}>
                  Read · {label}
                </Animated.Text>
              </View>
            </Animated.View>
          )}
        </View>
      </GlassCard>

      <View style={{ marginTop: ob.space.lg, flexDirection: 'row', justifyContent: 'center', gap: ob.s(14) }}>
        <Mascot mood="sweet" expression={faces[0]} size={size} />
        <Mascot mood="playful" expression={faces[1]} size={size} />
        <Mascot mood="chill" expression={faces[2]} size={size} />
      </View>

      <Title style={{ marginTop: ob.space.lg }}>{'Oops. Left on read\nagain?'}</Title>
      <Subtitle style={{ marginTop: ob.space.sm }}>
        You’re not alone. Sometimes it’s just hard to find the words. Flittry gives you a reply in seconds, so no one gets ghosted by accident.
      </Subtitle>
    </OnboardingPage>
  );
}

const TREE_W = 128;
const TREE_H = 150;

/** One season: sky, ground, tree, things blowing around and wind. Crossfades into the next. */
function Scene({ season, cardH, sway, still }: { season: SeasonId; cardH: number; sway: SharedValue<number>; still: boolean }) {
  const ob = useOB();
  const art = ART[season];
  const w = ob.content;
  const tw = ob.s(TREE_W);
  const th = ob.s(TREE_H);
  const groundH = ob.s(46);
  // Where the crown sits in the card, for petals and leaves leaving the tree.
  const crownX = w - ob.s(10) - tw / 2;
  const crownY = cardH - ob.s(12) - th * 0.68;

  return (
    <Animated.View
      pointerEvents="none"
      entering={FadeIn.duration(800)}
      exiting={FadeOut.duration(800)}
      style={[StyleSheet.absoluteFill, { backgroundImage: `linear-gradient(180deg, rgba(${art.sky},0.38) 0%, rgba(${art.sky},0.08) 80%)` }]}>
      {season === 'summer' && <Sun size={ob.s(58)} still={still} />}

      {/* Ground */}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: groundH }}>
        <Svg width="100%" height="100%" viewBox="0 0 354 46" preserveAspectRatio="none">
          <Path d="M0 30 Q 120 6 210 18 T 354 12 V46 H0 Z" fill={art.ground} />
        </Svg>
      </View>

      <Tree season={season} width={tw} height={th} sway={sway} right={ob.s(10)} bottom={ob.s(12)} />

      {!still && art.piece && (
        <Blowing season={season} icon={art.piece.icon} color={art.piece.color} width={w} cardH={cardH} crownX={crownX} crownY={crownY} />
      )}
      {!still && Array.from({ length: WIND[season].gusts }, (_, i) => <Gust key={i} index={i} width={w} cardH={cardH} />)}
    </Animated.View>
  );
}

/** The tree, swaying from its base. The crown is what changes with the seasons. */
function Tree({ season, width, height, sway, right, bottom }: { season: SeasonId; width: number; height: number; sway: SharedValue<number>; right: number; bottom: number }) {
  const amount = WIND[season].sway;
  const style = useAnimatedStyle(() => ({ transformOrigin: 'bottom', transform: [{ rotate: `${(sway.value * 2 - 1) * amount}deg` }] }));
  return (
    <Animated.View style={[{ position: 'absolute', right, bottom, width, height }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 120 140">
        <Path d="M54 140 C56 110 55 95 50 82 L44 66 L50 64 L58 80 L60 60 L66 60 L66 82 L78 66 L84 70 L70 92 C66 106 66 122 70 140 Z" fill="#7A5236" />
        {season === 'spring' && <Crown fill="#8FD58B" spots="#F7A8C8" />}
        {season === 'summer' && <Crown fill="#47A95A" spots="#74C97D" />}
        {season === 'autumn' && <Crown fill="#E58A33" spots="#F5BE48" />}
        {season === 'winter' && (
          <>
            <Ellipse cx="46" cy="64" rx="7" ry="3.5" fill="#FFFFFF" />
            <Ellipse cx="63" cy="59" rx="7" ry="3.5" fill="#FFFFFF" />
            <Ellipse cx="81" cy="67" rx="7" ry="3.5" fill="#FFFFFF" />
          </>
        )}
      </Svg>
    </Animated.View>
  );
}

const CROWN: [number, number, number][] = [
  [60, 46, 34],
  [34, 60, 24],
  [86, 60, 24],
  [42, 32, 21],
  [78, 32, 21],
];
const SPOTS: [number, number][] = [
  [38, 40],
  [52, 26],
  [70, 24],
  [86, 42],
  [30, 62],
  [50, 56],
  [68, 50],
  [90, 66],
  [44, 74],
  [76, 72],
];

function Crown({ fill, spots }: { fill: string; spots: string }) {
  return (
    <>
      {CROWN.map(([cx, cy, r], i) => (
        <Circle key={i} cx={cx} cy={cy} r={r} fill={fill} />
      ))}
      {SPOTS.map(([cx, cy], i) => (
        <Circle key={i} cx={cx} cy={cy} r={4.5} fill={spots} />
      ))}
    </>
  );
}

/** Size (pt), delay and duration (ms) of each flying piece. */
const FLYERS: [number, number, number][] = [
  [15, 0, 2300],
  [12, 500, 2700],
  [17, 1000, 2100],
  [13, 300, 2900],
  [15, 1500, 2500],
  [11, 800, 3100],
  [14, 1800, 2400],
];

/** Petals and leaves blow off the tree to the left; snow falls across the whole card. */
function Blowing({ season, icon, color, width, cardH, crownX, crownY }: { season: SeasonId; icon: SymbolViewProps['name']; color: string; width: number; cardH: number; crownX: number; crownY: number }) {
  const ob = useOB();
  const snow = season === 'winter';
  return FLYERS.slice(0, season === 'spring' ? 5 : 7).map(([size, delay, ms], i) => {
    const share = i / 7;
    const startX = snow ? width * (0.1 + share * 1.1) : crownX + ob.s(i % 2 ? 24 : -24);
    const startY = snow ? -ob.s(24) : crownY + ob.s((i % 3) * 14);
    const endX = snow ? startX - ob.s(70) : -ob.s(30) + width * share * 0.4;
    const endY = snow ? cardH + ob.s(20) : cardH - ob.s(16);
    return <Flyer key={i} icon={icon} color={color} size={ob.s(size)} delay={delay} ms={ms} from={[startX, startY]} to={[endX, endY]} />;
  });
}

function Flyer({ icon, color, size, delay, ms, from, to }: { icon: SymbolViewProps['name']; color: string; size: number; delay: number; ms: number; from: [number, number]; to: [number, number] }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(delay, withRepeat(withTiming(1, { duration: ms, easing: Easing.linear }), -1, false));
  }, [p, delay, ms]);
  const style = useAnimatedStyle(() => ({
    opacity: p.value === 0 ? 0 : 1 - p.value * p.value,
    transform: [
      { translateX: from[0] + (to[0] - from[0]) * p.value },
      { translateY: from[1] + (to[1] - from[1]) * p.value + Math.sin(p.value * 12) * 6 },
      { rotate: `${p.value * 420}deg` },
    ],
  }));
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, style]}>
      <SymbolView name={icon} size={size} tintColor={color} />
    </Animated.View>
  );
}

/** A curl of wind crossing the card from right to left. */
function Gust({ index, width, cardH }: { index: number; width: number; cardH: number }) {
  const ob = useOB();
  const p = useSharedValue(0);
  const w = ob.s(80);
  const y = cardH * (0.42 + index * 0.13);
  useEffect(() => {
    p.value = withDelay(index * 650, withRepeat(withTiming(1, { duration: 1500 + index * 150, easing: Easing.inOut(Easing.quad) }), -1, false));
  }, [p, index]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.sin(p.value * Math.PI) * 0.85,
    transform: [{ translateX: width + w - p.value * (width + w * 2) }],
  }));
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: y, width: w, height: ob.s(18) }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 80 18" fill="none">
        <Path d="M2 10 C 18 2 34 16 52 9 C 62 5 74 6 72 13 C 71 17 64 16 65 11" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" />
      </Svg>
    </Animated.View>
  );
}

function Sun({ size, still }: { size: number; still: boolean }) {
  const r = useSharedValue(0);
  useEffect(() => {
    if (!still) r.value = withRepeat(withTiming(360, { duration: 9000, easing: Easing.linear }), -1, false);
  }, [r, still]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return (
    <Animated.View style={[{ position: 'absolute', right: size * 0.25, top: size * 0.2 }, style]}>
      <SymbolView name="sun.max.fill" size={size} tintColor="#FFB938" />
    </Animated.View>
  );
}
