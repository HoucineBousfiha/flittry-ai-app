import { BlurView } from 'expo-blur';
import { GlassView, type GlassViewProps } from 'expo-glass-effect';
import * as Haptics from 'expo-haptics';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View, type GestureResponderEvent, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeOut,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { DIR, isRTL, useT } from '@/i18n';
import { Fonts, ONBOARDING_MOODS, useTheme, type MoodId } from '@/theme';

import { Mascot } from './Mascot';
import { GlassCard } from './Surfaces';
import { LIQUID_GLASS, useOB } from './tokens';
import { Text } from '@/components/AppText';

const AnimatedBlurView = Animated.createAnimatedComponent(BlurView);
const AnimatedGlassView = Animated.createAnimatedComponent(GlassView);

/** Sliding always starts on the center mascot (Sassy, brand rule). */
const CENTER = 2;

type KeyProps = { children?: ReactNode; w: number; h: number; dark?: boolean; style?: ViewStyle };

/** One key of the demo keyboard. */
function Key({ children, w, h, dark, style }: KeyProps) {
  const t = useTheme();
  const ob = useOB();
  return (
    <View
      style={[
        {
          width: w,
          height: h,
          borderRadius: ob.s(7),
          backgroundColor: dark ? t.keyDark : t.key,
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: t.scheme === 'dark' ? '0 1px 0 rgba(0,0,0,0.4)' : '0 1px 0 rgba(120,110,160,0.35)',
        },
        style,
      ]}>
      {children}
    </View>
  );
}

/**
 * Screen 5 keyboard. A finger shows where to press; holding the space bar lightly blurs
 * the other keys and shows the moods in a Liquid Glass bar. Slide to pick: the selected
 * mascot is in color, the others gray.
 */
export function SlideKeyboard({
  onPick,
  onHold,
  disabled,
  hint = true,
  demo,
}: {
  onPick: (mood: MoodId) => void;
  /** True while the finger is on the space bar. */
  onHold?: (holding: boolean) => void;
  disabled?: boolean;
  /** Whether the finger hint may show yet. */
  hint?: boolean;
  /**
   * Plays the gesture by itself (screen 4's story), touches off: a mood = a finger holds the space
   * bar and slides to it; `null` = at rest. Leave undefined for the real, touchable keyboard.
   */
  demo?: MoodId | null;
}) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const rows = tr.keyboard.rows;
  const [touched, setTouched] = useState(false);
  const [selected, setSelected] = useState(CENTER);
  const startX = useRef(0);
  const current = useRef(CENTER);

  /** 0 = at rest, 1 = holding the space bar. */
  const hold = useSharedValue(0);
  /** Selected index, animated so colors and sizes glide between mascots. */
  const sel = useSharedValue(CENTER);

  // Keyboard geometry: as many keys across as the widest row (1.5 pt card border on each side).
  const bleed = ob.s(8);
  const pad = ob.s(6);
  const padV = ob.s(10);
  const gap = ob.s(5.5);
  const rowGap = ob.s(9);
  const keyH = ob.s(40);
  const inner = ob.content + bleed * 2 - 3;
  // The third row also has shift and delete, about three keys wide together.
  const across = Math.max(Array.from(rows[0]).length, Array.from(rows[1]).length, Array.from(rows[2]).length + 3);
  const keyW = (inner - pad * 2 - gap * (across - 1)) / across;
  const widths = { num: keyW * 1.25, emoji: keyW * 1.2, ret: keyW * 1.9, mic: keyW * 0.9 };
  const spaceW = inner - pad * 2 - gap * 4 - widths.num - widths.emoji - widths.ret - widths.mic;
  const spaceLeft = pad + widths.num + gap + widths.emoji + gap;

  // Glass bar with the moods, above the mood name and the space bar.
  const barW = inner - pad * 2;
  const barH = ob.s(82);
  const barPad = ob.s(6);
  const barBottom = padV + keyH + ob.s(48);
  const slotW = (barW - barPad * 2) / ONBOARDING_MOODS.length;
  const size = ob.s(46);
  /** Finger travel (pt) needed to move to the next mood. */
  const step = ob.s(44);

  const animate = (to: number, ms: number) => (reduceMotion ? to : withTiming(to, { duration: ms, easing: Easing.out(Easing.cubic) }));

  // The story's own finger: press in the middle, then slide to the mood; let go when it's cleared.
  const auto = demo !== undefined;
  const demoIndex = demo ? ONBOARDING_MOODS.indexOf(demo) : -1;
  useEffect(() => {
    if (!auto) return;
    if (demoIndex < 0) {
      hold.set(animate(0, 220));
      return;
    }
    hold.set(animate(1, 200));
    sel.set(CENTER);
    sel.set(reduceMotion ? demoIndex : withDelay(330, withTiming(demoIndex, { duration: 320, easing: Easing.inOut(Easing.cubic) })));
    // `animate` only reads reduceMotion.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, demoIndex, hold, sel, reduceMotion]);
  const shown = demoIndex >= 0 ? demoIndex : selected;
  const demoFinger = useAnimatedStyle(() => ({
    opacity: hold.value,
    transform: [{ translateX: (sel.value - CENTER) * step * DIR }, { rotate: '-24deg' }, { scale: 1.08 - 0.16 * hold.value }],
  }));

  const pick = (i: number) => {
    current.current = i;
    setSelected(i);
    sel.set(animate(i, 140));
    onPick(ONBOARDING_MOODS[i]);
  };
  const onGrant = (e: GestureResponderEvent) => {
    startX.current = e.nativeEvent.pageX;
    setTouched(true);
    onHold?.(true);
    hold.set(animate(1, 200));
    pick(CENTER);
  };
  const onMove = (e: GestureResponderEvent) => {
    const i = Math.min(ONBOARDING_MOODS.length - 1, Math.max(0, CENTER + Math.round(((e.nativeEvent.pageX - startX.current) * DIR) / step)));
    if (i === current.current) return;
    pick(i);
    // A light tick on every switch between mascots (haptics are best-effort).
    Haptics.selectionAsync().catch(() => {});
  };
  const onRelease = () => {
    onHold?.(false);
    hold.set(animate(0, 220));
  };

  const blurProps = useAnimatedProps(() => ({ intensity: hold.value * 20 }));
  const activeStyle = useAnimatedStyle(() => ({ opacity: hold.value }));
  const barStyle = useAnimatedStyle(() => ({
    opacity: hold.value,
    transform: [{ translateY: 10 * (1 - hold.value) }, { scale: 0.94 + 0.06 * hold.value }],
  }));
  // Glass doesn't render at very low opacity: switch it off while the bar is hidden.
  const glassProps = useAnimatedProps<GlassViewProps>(() => ({ glassEffectStyle: hold.value > 0.02 ? 'regular' : 'none' }));
  const highlightStyle = useAnimatedStyle(() => ({ transform: [{ translateX: slotW * sel.value * DIR }] }));

  const letter = (c: string) => (
    <Key key={c} w={keyW} h={keyH}>
      <Text style={{ fontSize: ob.s(19), color: t.ink }}>{c}</Text>
    </Key>
  );
  const icon = (name: SymbolViewProps['name'], s = ob.s(16)) => <SymbolView name={name} size={s} tintColor={t.ink} />;
  const label = (s: string) => <Text style={{ fontSize: ob.s(14), color: t.ink }}>{s}</Text>;

  return (
    <GlassCard radius={ob.s(18)} style={{ marginHorizontal: -bleed, paddingHorizontal: pad, paddingVertical: padV, backgroundColor: t.keyboard }}>
      <View style={{ gap: rowGap }}>
        <View style={{ flexDirection: 'row', gap }}>{[...rows[0]].map(letter)}</View>
        <View style={{ flexDirection: 'row', gap, justifyContent: 'center' }}>{[...rows[1]].map(letter)}</View>
        <View style={{ flexDirection: 'row', gap, alignItems: 'center' }}>
          <Key h={keyH} w={keyW * 1.3} dark style={{ marginRight: keyW * 0.2 }}>
            {icon('shift')}
          </Key>
          {[...rows[2]].map(letter)}
          <Key h={keyH} w={keyW * 1.3} dark style={{ marginLeft: keyW * 0.2 }}>
            {icon(isRTL ? 'delete.right' : 'delete.left')}
          </Key>
        </View>
        <View style={{ flexDirection: 'row', gap, alignItems: 'center' }}>
          <Key h={keyH} w={widths.num} dark>
            {label(tr.keyboard.numbers)}
          </Key>
          <Key h={keyH} w={widths.emoji} dark>
            {icon('face.smiling', ob.s(19))}
          </Key>
          {/* The real space bar is drawn above the blur, below. */}
          <View style={{ width: spaceW, height: keyH }} />
          <Key h={keyH} w={widths.ret} dark>
            {label(tr.keyboard.return)}
          </Key>
          <Key h={keyH} w={widths.mic} dark>
            {icon('mic')}
          </Key>
        </View>
      </View>

      {/* Everything but the space bar blurs while holding. */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: ob.s(17), overflow: 'hidden' }]}>
        <AnimatedBlurView animatedProps={blurProps} tint={t.scheme === 'dark' ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
      </View>

      {/* Space bar: the only touch target */}
      <View
        accessibilityRole="adjustable"
        accessibilityLabel={tr.keyboard.spaceHint}
        onStartShouldSetResponder={() => !disabled && !auto}
        onMoveShouldSetResponder={() => !disabled && !auto}
        onResponderTerminationRequest={() => false}
        onResponderGrant={onGrant}
        onResponderMove={onMove}
        onResponderRelease={onRelease}
        onResponderTerminate={onRelease}
        style={{ position: 'absolute', left: spaceLeft, bottom: padV }}>
        <Key h={keyH} w={spaceW}>
          <View style={{ flexDirection: 'row', alignItems: 'center', width: '78%' }}>
            <SymbolView name="arrowtriangle.left.fill" size={ob.s(9)} tintColor={t.icon} />
            <View style={{ flex: 1, height: ob.s(2.5), borderRadius: 2, backgroundColor: t.icon, marginHorizontal: -ob.s(2) }} />
            <SymbolView name="arrowtriangle.right.fill" size={ob.s(9)} tintColor={t.icon} />
          </View>
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { borderRadius: ob.s(7), borderWidth: 1.5, borderColor: t.violet, boxShadow: '0 0 14px rgba(122,77,240,0.55)' }, activeStyle]}
          />
        </Key>
      </View>

      {/* Name of the selected mood, under the glass bar */}
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, bottom: padV + keyH + ob.s(12), alignItems: 'center' }, activeStyle]}>
        <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(20), color: t.ink }}>{tr.moods[ONBOARDING_MOODS[shown]]}</Text>
      </Animated.View>

      {/* The moods in one line, inside a Liquid Glass bar */}
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: pad, bottom: barBottom, width: barW, height: barH }, barStyle]}>
        {LIQUID_GLASS ? (
          <AnimatedGlassView animatedProps={glassProps} style={[StyleSheet.absoluteFill, { borderRadius: ob.s(26) }]} />
        ) : (
          <View style={[StyleSheet.absoluteFill, { borderRadius: ob.s(26), backgroundColor: t.glass, borderWidth: 1.5, borderColor: t.glassBorder, boxShadow: t.glassShadow }]} />
        )}
        {/* Rounded highlight that glides to the selected mood */}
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
          {ONBOARDING_MOODS.map((mood, i) => (
            <View key={mood} style={{ width: slotW, alignItems: 'center' }}>
              <BarMascot mood={mood} index={i} size={size} sel={sel} />
            </View>
          ))}
        </View>
      </Animated.View>

      {/* Hint: gone for good once the user touches the space bar */}
      {!auto && !touched && !disabled && hint && <Finger left={spaceLeft + spaceW / 2 - ob.s(16)} bottom={padV + keyH - ob.s(68)} />}
      {/* The story's finger: the same one, following the mood it slides to */}
      {auto && <FingerBody left={spaceLeft + spaceW / 2 - ob.s(16)} bottom={padV + keyH - ob.s(68)} style={demoFinger} />}
    </GlassCard>
  );
}

type BarMascotProps = { mood: MoodId; index: number; size: number; sel: SharedValue<number> };

/** One mood in the bar: gray, with its color version fading in (and growing) when selected. */
export function BarMascot({ mood, index, size, sel }: BarMascotProps) {
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.2 * Math.max(0, 1 - Math.abs(sel.value - index)) }] }));
  const color = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(sel.value - index)) }));
  return (
    <Animated.View style={[{ width: size, height: size }, grow]}>
      <Mascot mood={mood} set="hero" size={size} glow={false} gray />
      <Animated.View style={[StyleSheet.absoluteFill, color]}>
        <Mascot mood={mood} set="hero" size={size} glow={false} />
      </Animated.View>
    </Animated.View>
  );
}

/** The finger: darts to the space bar, presses, then nudges left and right. */
function Finger({ left, bottom }: { left: number; bottom: number }) {
  const ob = useOB();
  const reduceMotion = useReducedMotion();
  const fromX = ob.s(150);
  const fromY = ob.s(120);
  const nudge = ob.s(30);
  const x = useSharedValue(reduceMotion ? 0 : fromX * DIR);
  const y = useSharedValue(reduceMotion ? 0 : fromY);
  const opacity = useSharedValue(reduceMotion ? 1 : 0);
  const press = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;
    const start = 300;
    const dart = { duration: 380, easing: Easing.out(Easing.cubic) };
    const slide = { easing: Easing.inOut(Easing.sin) };
    opacity.value = withDelay(start, withTiming(1, { duration: 120 }));
    y.value = withDelay(start, withTiming(0, dart));
    x.value = withSequence(
      withDelay(start, withTiming(0, dart)),
      withDelay(
        260,
        withRepeat(
          withSequence(
            withTiming(-nudge, { duration: 480, ...slide }),
            withTiming(nudge, { duration: 900, ...slide }),
            withTiming(0, { duration: 480, ...slide }),
            withTiming(0, { duration: 500 }),
          ),
          -1,
        ),
      ),
    );
    press.value = withDelay(start + 380, withTiming(0.92, { duration: 110 }));
  }, [x, y, opacity, press, nudge, reduceMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: x.value }, { translateY: y.value }, { rotate: '-24deg' }, { scale: press.value }],
  }));

  return <FingerBody left={left} bottom={bottom} style={style} />;
}

/** The finger's look: a rounded fingertip with a lighter nail, glowing a little in Flittry's violet. */
function FingerBody({ left, bottom, style }: { left: number; bottom: number; style: ComponentProps<typeof Animated.View>['style'] }) {
  const ob = useOB();
  return (
    <Animated.View
      exiting={FadeOut.duration(120)}
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left,
          bottom,
          width: ob.s(32),
          height: ob.s(60),
          borderRadius: ob.s(16),
          backgroundImage: 'linear-gradient(180deg, #F7D2BF 0%, #EDB497 60%, #E3A486 100%)',
          boxShadow: `0 0 ${ob.s(12)}px rgba(122,77,240,0.55)`,
        },
        style,
      ]}>
      <View style={{ marginTop: ob.s(4), alignSelf: 'center', width: ob.s(20), height: ob.s(19), borderRadius: ob.s(10), backgroundColor: 'rgba(255,236,226,0.85)' }} />
    </Animated.View>
  );
}
