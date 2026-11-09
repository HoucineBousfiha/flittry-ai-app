import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, {
  FadeOut,
  SensorType,
  useAnimatedSensor,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useT } from '@/i18n';
import { Fonts, type MoodId } from '@/theme';

import { Mascot } from './Mascot';
import { nextExpression } from './mascotExpressions';
import { useOB } from './tokens';

/**
 * Sleeping pile (layout from onb-04): center x/y in the pile box and diameter, reference px.
 * Back row first; Sassy is front and center (brand rule), drawn last so it sits on top.
 */
const PILE: { mood: MoodId; x: number; y: number; d: number }[] = [
  { mood: 'playful', x: 383, y: 130, d: 235 },
  { mood: 'chill', x: 643, y: 150, d: 240 },
  { mood: 'sweet', x: 235, y: 262, d: 265 },
  { mood: 'confident', x: 800, y: 270, d: 265 },
  { mood: 'sassy', x: 505, y: 265, d: 270 },
];
const PILE_W = 1024;
const PILE_H = 400;

/** Each mascot's character (product recap, screen 4). `throw` scales what a shake does to it. */
const PHYSICS: Record<MoodId, { gravity: number; bounce: number; drag: number; mass: number; throw: number }> = {
  sweet: { gravity: 0.4, bounce: 0.55, drag: 1.5, mass: 0.8, throw: 0.8 }, // floats slowly
  playful: { gravity: 1, bounce: 0.88, drag: 0.15, mass: 0.7, throw: 1.25 }, // the bounciest
  sassy: { gravity: 1.2, bounce: 0.3, drag: 0.4, mass: 2.2, throw: 0.8 }, // heavy and smooth
  chill: { gravity: 0.9, bounce: 0.2, drag: 1, mass: 1.2, throw: 0.45 }, // barely reacts
  confident: { gravity: 1.3, bounce: 0.12, drag: 0.6, mass: 2, throw: 0.55 }, // stays grounded
};

const EARTH = 9.81;
/** Points per second² at full gravity. */
const GRAVITY_PT = 1500;
/** Sudden movement, in g, that counts as a shake. */
const SHAKE_G = 0.85;
const SHAKE_COOLDOWN_MS = 420;
/** A little pull towards the bottom, so they still settle with the phone flat on a table. */
const FLAT_PULL = 0.3;
const WAKE_STAGGER_MS = 120;
const BUMP_COOLDOWN_MS = 800;
const BUMP_SPEED = 240;

type Body = { x: number; y: number; vx: number; vy: number; rot: number; awake: boolean; wakeAt: number; held: boolean; lastBump: number; breath: number };

type Props = {
  /** The first mascot just woke up. */
  onFirstWake: () => void;
  /** A mascot awake was tapped: it says hello. */
  onGreet: (mood: MoodId) => void;
};

/** Screen 4: the moods sleep in a pile until a shake (or a tap); then they follow the phone. */
export function MoodsPlayground({ onFirstWake, onGreet }: Props) {
  const ob = useOB();
  const [height, setHeight] = useState(0);
  return (
    <View
      style={[StyleSheet.absoluteFill, { marginHorizontal: -ob.gutter }]}
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {height > 0 && <World height={height} onFirstWake={onFirstWake} onGreet={onGreet} />}
    </View>
  );
}

function World({ height, onFirstWake, onGreet }: Props & { height: number }) {
  const ob = useOB();
  const { width } = useWindowDimensions();
  const calm = useReducedMotion();
  const scale = (n: number) => ob.r(n) * 1.08;
  const radii = PILE.map((p) => scale(p.d) / 2);
  const left = (width - scale(PILE_W)) / 2;
  const top = height - scale(PILE_H);

  const bodies = useSharedValue<Body[]>(
    PILE.map((p) => ({ x: left + scale(p.x), y: top + scale(p.y), vx: 0, vy: 0, rot: 0, awake: false, wakeAt: 0, held: false, lastBump: -9999, breath: 0 })),
  );
  const pendingShake = useSharedValue(false);
  const shakes = useSharedValue(0);
  const lastShake = useSharedValue(-9999);
  const filtered = useSharedValue({ x: 0, y: 1, z: 0 });
  const sensor = useAnimatedSensor(SensorType.ACCELEROMETER, { interval: 16 });

  const [faces, setFaces] = useState<Partial<Record<MoodId, number>>>({});
  const [anyAwake, setAnyAwake] = useState(false);

  const showFace = (i: number) => {
    const mood = PILE[i].mood;
    setFaces((f) => ({ ...f, [mood]: nextExpression(mood) }));
  };
  const woke = (i: number) => {
    showFace(i);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (!anyAwake) {
      setAnyAwake(true);
      onFirstWake();
    }
  };
  const bumped = (i: number) => {
    showFace(i);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };
  const greet = (i: number) => {
    showFace(i);
    Haptics.selectionAsync().catch(() => {});
    onGreet(PILE[i].mood);
  };

  const frame = useFrameCallback((info) => {
    const dt = Math.min((info.timeSincePreviousFrame ?? 16) / 1000, 1 / 30);
    const now = info.timeSinceFirstFrame;
    const force = calm ? 0.35 : 1;

    // Slow part of the sensor = which way is down; sudden part = a shake.
    const { x: rawX, y: rawY, z: rawZ } = sensor.sensor.value;
    const hasSensor = rawX !== 0 || rawY !== 0 || rawZ !== 0;
    let shaken = pendingShake.value;
    pendingShake.value = false;
    let downX = 0;
    let downY = 1;
    if (hasSensor) {
      const ax = rawX / EARTH;
      const ay = -rawY / EARTH;
      const az = rawZ / EARTH;
      const g = filtered.value;
      const next = { x: g.x + (ax - g.x) * 0.12, y: g.y + (ay - g.y) * 0.12, z: g.z + (az - g.z) * 0.12 };
      filtered.value = next;
      if (Math.hypot(ax - next.x, ay - next.y, az - next.z) > SHAKE_G) shaken = true;
      if (!calm) {
        downX = next.x;
        downY = next.y + FLAT_PULL;
      }
    }
    if (shaken && now - lastShake.value < SHAKE_COOLDOWN_MS) shaken = false;

    bodies.modify((list) => {
      'worklet';
      if (shaken) {
        lastShake.value = now;
        shakes.value += 1;
        let order = 0;
        list.forEach((b, i) => {
          const p = PHYSICS[PILE[i].mood];
          if (b.awake) {
            // Every shake throws them around again.
            b.vx += (Math.random() - 0.5) * 900 * p.throw * force;
            b.vy -= (300 + Math.random() * 500) * p.throw * force;
          } else if (!b.wakeAt && (PILE[i].mood !== 'chill' || shakes.value >= 2)) {
            // Chill only wakes on the second shake.
            b.wakeAt = now + order * WAKE_STAGGER_MS;
            order += 1;
          }
        });
      }

      list.forEach((b, i) => {
        const p = PHYSICS[PILE[i].mood];
        const r = radii[i];
        if (!b.awake) {
          if (!calm) b.breath = Math.sin(now / 650 + i);
          if (b.wakeAt && now >= b.wakeAt) {
            b.awake = true;
            b.breath = 0;
            b.vy = -(620 + Math.random() * 260) * Math.max(p.throw, 0.7) * force;
            b.vx = (Math.random() - 0.5) * 260 * force;
            scheduleOnRN(woke, i);
          }
          return;
        }
        if (b.held) return;

        b.vx += downX * GRAVITY_PT * p.gravity * dt;
        b.vy += downY * GRAVITY_PT * p.gravity * dt;
        const keep = Math.max(0, 1 - p.drag * dt);
        b.vx *= keep;
        b.vy *= keep;
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        if (b.x < r) {
          b.x = r;
          b.vx = Math.abs(b.vx) * p.bounce;
        } else if (b.x > width - r) {
          b.x = width - r;
          b.vx = -Math.abs(b.vx) * p.bounce;
        }
        if (b.y < r) {
          b.y = r;
          b.vy = Math.abs(b.vy) * p.bounce;
        } else if (b.y > height - r) {
          b.y = height - r;
          b.vy = -Math.abs(b.vy) * p.bounce;
          b.vx *= 0.985; // floor friction
          if (Math.abs(b.vy) < 18) b.vy = 0;
        }
        b.rot += ((b.vx * dt) / r) * (180 / Math.PI);
      });

      // Bumps. Sleeping and held mascots don't move: they count as infinitely heavy.
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i];
          const b = list[j];
          const invA = a.awake && !a.held ? 1 / PHYSICS[PILE[i].mood].mass : 0;
          const invB = b.awake && !b.held ? 1 / PHYSICS[PILE[j].mood].mass : 0;
          if (invA + invB === 0) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const reach = radii[i] + radii[j];
          const dist = Math.hypot(dx, dy) || 1;
          if (dist >= reach) continue;
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (reach - dist) / (invA + invB);
          a.x -= nx * overlap * invA;
          a.y -= ny * overlap * invA;
          b.x += nx * overlap * invB;
          b.y += ny * overlap * invB;
          const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (closing >= 0) continue;
          const e = Math.min(PHYSICS[PILE[i].mood].bounce, PHYSICS[PILE[j].mood].bounce);
          const impulse = (-(1 + e) * closing) / (invA + invB);
          a.vx -= impulse * invA * nx;
          a.vy -= impulse * invA * ny;
          b.vx += impulse * invB * nx;
          b.vy += impulse * invB * ny;
          if (-closing > BUMP_SPEED) {
            [i, j].forEach((k) => {
              if (list[k].awake && now - list[k].lastBump > BUMP_COOLDOWN_MS) {
                list[k].lastBump = now;
                scheduleOnRN(bumped, k);
              }
            });
          }
        }
      }
      return list;
    });
  }, false);

  // Runs only while this screen is showing.
  useFocusEffect(
    useCallback(() => {
      frame.setActive(true);
      return () => frame.setActive(false);
    }, [frame]),
  );

  return PILE.map((p, i) => (
    <MascotBody
      key={p.mood}
      index={i}
      mood={p.mood}
      radius={radii[i]}
      width={width}
      bodies={bodies}
      pendingShake={pendingShake}
      face={faces[p.mood]}
      onGreet={greet}
    />
  ));
}

type BodyProps = {
  index: number;
  mood: MoodId;
  radius: number;
  width: number;
  bodies: SharedValue<Body[]>;
  pendingShake: SharedValue<boolean>;
  /** The expression once awake; undefined while asleep. */
  face?: number;
  onGreet: (index: number) => void;
};

/** One mascot: positioned from the simulation, tap to wake or greet, drag and flick when awake. */
function MascotBody({ index, mood, radius, width, bodies, pendingShake, face, onGreet }: BodyProps) {
  const ob = useOB();
  const tr = useT();
  const awake = face !== undefined;
  const size = radius * 2;
  const grab = useSharedValue({ x: 0, y: 0 });
  const fling = useSharedValue({ x: 0, y: 0 });
  const tapping = useSharedValue(false);

  const style = useAnimatedStyle(() => {
    const b = bodies.value[index];
    return {
      // Anchored on the middle of the screen, so the position is the same in left-to-right and RTL.
      transform: [{ translateX: b.x - width / 2 }, { translateY: b.y - radius }, { rotate: `${b.rot}deg` }, { scale: 1 + b.breath * 0.025 }],
    };
  });

  const pan = usePanGesture({
    enabled: awake,
    activeOffsetX: [-5, 5],
    activeOffsetY: [-5, 5],
    onBegin: () => {
      'worklet';
      tapping.set(false);
      const b = bodies.value[index];
      grab.set({ x: b.x, y: b.y });
      fling.set({ x: 0, y: 0 });
    },
    onUpdate: (e) => {
      'worklet';
      if (tapping.get()) return;
      const from = grab.get();
      fling.set({ x: e.velocityX, y: e.velocityY });
      bodies.modify((list) => {
        'worklet';
        const b = list[index];
        b.held = true;
        b.x = from.x + e.translationX;
        b.y = from.y + e.translationY;
        return list;
      });
    },
    onFinalize: () => {
      'worklet';
      const v = fling.get();
      bodies.modify((list) => {
        'worklet';
        const b = list[index];
        if (b.held) {
          b.held = false;
          b.vx = Math.max(-1800, Math.min(1800, v.x));
          b.vy = Math.max(-1800, Math.min(1800, v.y));
        }
        return list;
      });
    },
  });

  const tap = useTapGesture({
    maxDistance: 10,
    onActivate: () => {
      'worklet';
      tapping.set(true);
    },
    onDeactivate: (e) => {
      'worklet';
      if (e.canceled) return;
      if (!bodies.value[index].awake) {
        // The fallback for people who can't shake.
        pendingShake.set(true);
        return;
      }
      bodies.modify((list) => {
        'worklet';
        list[index].vy -= 340;
        return list;
      });
      scheduleOnRN(onGreet, index);
    },
  });
  const gesture = useCompetingGestures(pan, tap);

  const activate = () => {
    if (awake) onGreet(index);
    else pendingShake.set(true);
  };

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        accessible
        accessibilityRole="button"
        accessibilityLabel={tr.moods[mood]}
        onAccessibilityTap={activate}
        style={[{ position: 'absolute', top: 0, left: width / 2 - radius, width: size, height: size }, style]}>
        <Mascot mood={mood} size={size} expression={face} plain={!awake} glow={false} />
        {!awake && (
          <Animated.View exiting={FadeOut.duration(200)} pointerEvents="none" style={{ position: 'absolute', top: -radius * 0.2, alignSelf: 'center' }}>
            <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(16), color: '#8F7BF0', transform: [{ rotate: '-14deg' }] }}>
              z<Text style={{ fontSize: ob.s(21) }}>z</Text>
            </Text>
          </Animated.View>
        )}
      </Animated.View>
    </GestureDetector>
  );
}
