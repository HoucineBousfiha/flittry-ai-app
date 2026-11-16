import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useOB } from '@/components/onboarding/tokens';
import { isRTL, useT } from '@/i18n';
import { setTourDone } from '@/lib/tour';
import { Fonts, useTheme } from '@/theme';
import { Text } from '@/components/AppText';

/** The parts of Home the tips point at, in order. */
export const TOUR_STEPS = ['input', 'moods', 'plus', 'seeAll', 'profile'] as const;
export type TourId = (typeof TOUR_STEPS)[number];

/** An on-screen view the spotlight can measure. */
type Target = ComponentRef<typeof View>;
type Register = (id: TourId) => (view: Target | null) => void;
const TargetsContext = createContext<Register>(() => () => {});

/** Attach to the view a tip points at: `<View ref={useTourTarget('plus')} collapsable={false}>`. */
export const useTourTarget = (id: TourId) => useContext(TargetsContext)(id);

/** Wraps what a tip points at (a plain view the spotlight can measure). */
export function TourTarget({ id, style, children }: { id: TourId; style?: ViewStyle; children: ReactNode }) {
  return (
    <View ref={useTourTarget(id)} collapsable={false} style={style}>
      {children}
    </View>
  );
}

const AnimatedPath = Animated.createAnimatedComponent(Path);
const PAD = 8;
const MOVE = { duration: 340, easing: Easing.bezier(0.25, 0.8, 0.25, 1) };

/**
 * The Home tips, the first time Home opens after onboarding: the screen dims, a spotlight glides
 * from the message field to the moods, the +, See all and the profile, each with one short line.
 * Next (or a tap anywhere) moves on; Skip ends it. The last one offers the demo. Shown once.
 */
export function HomeTour({ active, children }: { active: boolean; children: ReactNode }) {
  const views = useRef<Partial<Record<TourId, Target | null>>>({});
  const register = useCallback<Register>(
    (id) => (view) => {
      views.current[id] = view;
    },
    [],
  );
  return (
    <TargetsContext.Provider value={register}>
      {children}
      {active && <Overlay views={views} />}
    </TargetsContext.Provider>
  );
}

type Rect = { x: number; y: number; w: number; h: number };

function Overlay({ views }: { views: React.RefObject<Partial<Record<TourId, Target | null>>> }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const { width: W, height: H } = useWindowDimensions();
  const [step, setStep] = useState(-1);
  const [rect, setRect] = useState<Rect | null>(null);
  const s = tr.tour;

  // The spotlight: where it is and how big, animated from one target to the next.
  const x = useSharedValue(W / 2);
  const y = useSharedValue(H / 2);
  const w = useSharedValue(0);
  const h = useSharedValue(0);
  const shown = useSharedValue(0);

  /** Measures a target on screen (skipping any that isn't there), then moves the spotlight to it. */
  function goTo(index: number, first = false) {
    if (index >= TOUR_STEPS.length) return;
    const view = views.current?.[TOUR_STEPS[index]];
    if (!view) return goTo(index + 1, first);
    view.measureInWindow((vx, vy, vw, vh) => {
      if (!vw || !vh) return goTo(index + 1, first);
      const r = { x: vx - PAD, y: vy - PAD, w: vw + PAD * 2, h: vh + PAD * 2 };
      // The first tip appears in place; the next ones glide there.
      const move = (sv: typeof x, v: number) => sv.set(reduceMotion || first ? v : withTiming(v, MOVE));
      move(x, r.x);
      move(y, r.y);
      move(w, r.w);
      move(h, r.h);
      setRect(r);
      setStep(index);
    });
  }

  // A short pause so Home has settled, then the first tip.
  useEffect(() => {
    const timer = setTimeout(() => {
      shown.set(withTiming(1, { duration: 260 }));
      goTo(0, true);
    }, 650);
    return () => clearTimeout(timer);
    // Once, when the tips open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = (thenDemo = false) => {
    Haptics.selectionAsync().catch(() => {});
    shown.set(withTiming(0, { duration: 200 }));
    setTimeout(() => {
      setTourDone();
      if (thenDemo) router.push('/demo');
    }, 200);
  };
  const next = () => {
    Haptics.selectionAsync().catch(() => {});
    if (step >= TOUR_STEPS.length - 1) return finish();
    goTo(step + 1);
  };

  // The dim layer with a rounded hole over the target (even-odd fill).
  const holeProps = useAnimatedProps(() => {
    const r = Math.min(22, h.get() / 2);
    const [X, Y, Wd, Ht] = [x.get(), y.get(), w.get(), h.get()];
    return {
      d:
        `M0 0H${W}V${H}H0Z ` +
        `M${X + r} ${Y}H${X + Wd - r}A${r} ${r} 0 0 1 ${X + Wd} ${Y + r}V${Y + Ht - r}A${r} ${r} 0 0 1 ${X + Wd - r} ${Y + Ht}` +
        `H${X + r}A${r} ${r} 0 0 1 ${X} ${Y + Ht - r}V${Y + r}A${r} ${r} 0 0 1 ${X + r} ${Y}Z`,
    };
  });
  const ringStyle = useAnimatedStyle(() => ({ left: x.get(), top: y.get(), width: w.get(), height: h.get(), borderRadius: Math.min(22, h.get() / 2) }));
  const fadeStyle = useAnimatedStyle(() => ({ opacity: shown.get() }));

  const id = TOUR_STEPS[Math.max(0, step)];
  const last = step === TOUR_STEPS.length - 1;
  // The tip goes under the target, or above it when the target is low on the screen.
  const below = rect ? rect.y + rect.h / 2 < H * 0.55 : true;
  const cardTop = rect && below ? rect.y + rect.h + ob.space.md : undefined;
  const cardBottom = rect && !below ? H - rect.y + ob.space.md : undefined;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => finish()}>
      {/* direction 'ltr': the spotlight is placed by screen coordinates, which Arabic would mirror. */}
      <Animated.View style={[StyleSheet.absoluteFill, { direction: 'ltr' }, fadeStyle]}>
        <Pressable accessibilityRole="button" accessibilityLabel={s.next} onPress={next} style={StyleSheet.absoluteFill}>
          <Svg width={W} height={H}>
            <AnimatedPath animatedProps={holeProps} fill={t.scrim} fillRule="evenodd" />
          </Svg>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', borderWidth: 2, borderColor: t.onPrimary, opacity: 0.9 }, ringStyle]} />
        </Pressable>

        {step >= 0 && rect && (
          <Animated.View
            key={step}
            entering={reduceMotion ? undefined : FadeIn.duration(220)}
            style={{ position: 'absolute', left: ob.gutter, right: ob.gutter, top: cardTop, bottom: cardBottom, direction: isRTL ? 'rtl' : 'ltr' }}>
            <View style={{ padding: ob.s(18), borderRadius: ob.s(24), borderCurve: 'continuous', backgroundColor: t.surfaceRaised, boxShadow: '0 12px 30px rgba(20,10,60,0.25)', gap: ob.space.sm }}>
              <Text accessibilityRole="header" style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(20), color: t.ink }}>
                {s.steps[id].title}
              </Text>
              <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(15.5), lineHeight: ob.s(21), color: t.inkMuted }}>{s.steps[id].body}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: ob.space.sm }}>
                {/* Where we are */}
                <View style={{ flexDirection: 'row', gap: ob.s(5), flex: 1 }}>
                  {TOUR_STEPS.map((sid, i) => (
                    <View key={sid} style={{ width: i === step ? ob.s(16) : ob.s(6), height: ob.s(6), borderRadius: 3, backgroundColor: i === step ? t.accent : t.divider }} />
                  ))}
                </View>
                {!last && (
                  <Pressable accessibilityRole="button" onPress={() => finish()} hitSlop={10} style={{ paddingHorizontal: ob.s(12), paddingVertical: ob.s(8) }}>
                    <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15), color: t.inkMuted }}>{s.skip}</Text>
                  </Pressable>
                )}
                <Pressable
                  accessibilityRole="button"
                  onPress={next}
                  style={({ pressed }) => ({ paddingHorizontal: ob.s(18), paddingVertical: ob.s(9), borderRadius: 999, backgroundImage: t.primaryGradient, backgroundColor: t.violetDeep, opacity: pressed ? 0.8 : 1 })}>
                  <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15), color: t.onPrimary }}>{last ? s.done : s.next}</Text>
                </Pressable>
              </View>
              {last && (
                <Pressable accessibilityRole="link" onPress={() => finish(true)} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(6), alignSelf: 'flex-start', marginTop: ob.space.xs }}>
                  <SymbolView name="play.circle.fill" size={ob.s(16)} tintColor={t.accent} />
                  <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(14.5), color: t.accent }}>{s.watchDemo}</Text>
                </Pressable>
              )}
            </View>
          </Animated.View>
        )}
      </Animated.View>
    </Modal>
  );
}
