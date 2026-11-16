import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { MoodFace } from '@/components/moods/MoodFace';
import { Mascot } from '@/components/onboarding/Mascot';
import { useT } from '@/i18n';
import { SPACE_BAR_MAX, type SpaceBarItem } from '@/lib/spaceBarMoods';
import { Fonts, useTheme } from '@/theme';
import { Text } from '@/components/AppText';

/**
 * The Flittry keyboard while the space bar is held, drawn like the real one
 * (targets/keyboard: KeyboardView, MoodBar, KeyboardTheme): the keys blurred behind, the glass bar
 * of moods (the one under the finger in color in a white highlight, the others gray), its name,
 * and the space bar outlined in the accent with a finger sliding on it. Light and dark follow the
 * keyboard's own colors. Not mirrored in Arabic, like the keyboard (slide right, go right).
 *
 * The moods can be edited right in the bar: hold one and drag it to move it (the others make
 * room), tap it to take it off. The slide plays by itself, paused while dragging and with Reduce
 * Motion.
 */
export function KeyboardHoldPreview({ items, onReorder, onRemove }: { items: SpaceBarItem[]; onReorder: (keys: string[]) => void; onRemove: (key: string) => void }) {
  const t = useTheme();
  const tr = useT();
  const [width, setWidth] = useState(0);
  // The real keyboard's points (an iPhone 393 pt wide), scaled to this width.
  const S = width / 393;
  const keyH = 42 * S;
  const rowGap = 12 * S;
  const gap = 6 * S;
  const side = 3 * S;
  const top = (48 + 8) * S;
  const inner = width - side * 2;
  const kw = (inner - gap * 9) / 10;
  const rowY = (r: number) => top + r * (keyH + rowGap);
  const height = rowY(3) + keyH + 6 * S;
  // Bottom row: 123, 🌐, 😊, space, return.
  const fnW = kw * 1.2;
  const returnW = kw * 2.1;
  const spaceX = side + (fnW + gap) * 3;
  const spaceW = inner - (fnW + gap) * 3 - gap - returnW;
  const spaceY = rowY(3);
  const barH = Math.min(82 * S, spaceY - 40 * S);
  const barY = spaceY - 34 * S - barH;
  const barX = side + 3 * S;
  const barW = inner - 6 * S;

  const keys = items.map((i) => i.key);
  const count = keys.length;
  const order = useSharedValue(keys);
  const keysJoined = keys.join();
  useEffect(() => {
    order.set(keysJoined ? keysJoined.split(',') : []);
  }, [keysJoined, order]);
  const active = useSharedValue(false);
  const [dragging, setDragging] = useState(false);

  // The slide on its own: the next mood every second, right then back.
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (reduceMotion || dragging || count < 2) return;
    const timer = setInterval(() => setStep((n) => n + 1), 1100);
    return () => clearInterval(timer);
  }, [reduceMotion, dragging, count]);
  const cycle = Math.max(1, (count - 1) * 2);
  const phase = step % cycle;
  const lit = count < 2 ? 0 : phase < count ? phase : cycle - phase;
  const litItem = items[Math.min(lit, count - 1)];

  // Slots in the bar, as MoodBarView: five fill it, fewer keep their width and are centered.
  const slotW = (barW - 12 * S) / Math.max(count, SPACE_BAR_MAX);
  const firstX = barW / 2 - (slotW * count) / 2;
  const highlightX = firstX + slotW * lit;
  const highlight = useAnimatedStyle(() => ({ transform: [{ translateX: withTiming(highlightX, { duration: 140 }) }], opacity: withTiming(dragging ? 0 : 1, { duration: 120 }) }), [highlightX, dragging]);
  const fingerX = count < 2 ? spaceW / 2 : 18 * S + (spaceW - 52 * S) * (lit / (count - 1));
  const finger = useAnimatedStyle(() => ({ transform: [{ translateX: withTiming(fingerX, { duration: 140 }) }], opacity: withTiming(dragging ? 0 : 1, { duration: 120 }) }), [fingerX, dragging]);

  const dark = t.scheme === 'dark';
  const keyStyle = (x: number, y: number, w: number, fn = false) =>
    ({
      position: 'absolute',
      left: x,
      top: y,
      width: w,
      height: keyH,
      borderRadius: Math.min(11 * S, keyH * 0.26),
      backgroundImage: `linear-gradient(to bottom, ${fn ? t.kbFn : t.kbKey}, ${fn ? t.kbFnBottom : t.kbKeyBottom})`,
      backgroundColor: fn ? t.kbFn : t.kbKey,
      boxShadow: `0 ${1.5 * S}px ${3 * S}px ${t.kbShadow}`,
      alignItems: 'center',
      justifyContent: 'center',
    }) as const;
  const letter = { fontFamily: Fonts.bodySemi, fontSize: 22 * S, color: t.kbInk } as const;
  const row = (r: number, letters: string, x0: number) =>
    letters.split('').map((l, i) => (
      <View key={`${r}-${l}`} style={keyStyle(x0 + i * (kw + gap), rowY(r), kw)}>
        <Text style={letter}>{l}</Text>
      </View>
    ));

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessibilityLabel={tr.spaceBarOrder.holdSlide}
      style={{ height: width ? height : 1, borderRadius: 22 * S, overflow: 'hidden', backgroundImage: `linear-gradient(to bottom, ${t.keyboardTop}, ${t.keyboardBottom})`, backgroundColor: t.keyboardBottom }}>
      {width > 0 && (
        <>
          {/* The keyboard under the blur: the paste field and the keys. */}
          <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', inset: 0 }}>
            <View style={{ position: 'absolute', left: side + 5 * S, right: side + 5 * S, top: 4 * S, height: 40 * S, borderRadius: 20 * S, backgroundColor: t.kbKey, opacity: 0.85 }} />
            {row(0, 'QWERTYUIOP', side)}
            {row(1, 'ASDFGHJKL', side + (kw + gap) / 2)}
            <View style={keyStyle(side, rowY(2), kw * 1.35, true)}>
              <SymbolView name="shift" size={18 * S} weight="semibold" tintColor={t.kbInk} />
            </View>
            {row(2, 'ZXCVBNM', side + kw * 1.35 + gap * 1.6)}
            <View style={keyStyle(width - side - kw * 1.35, rowY(2), kw * 1.35, true)}>
              <SymbolView name="delete.left" size={18 * S} weight="semibold" tintColor={t.kbInk} />
            </View>
            <View style={keyStyle(side, spaceY, fnW, true)}>
              <Text style={{ fontFamily: Fonts.bodySemi, fontSize: 16 * S, color: t.kbInk }}>123</Text>
            </View>
            <View style={keyStyle(side + fnW + gap, spaceY, fnW, true)}>
              <SymbolView name="globe" size={18 * S} weight="semibold" tintColor={t.kbInk} />
            </View>
            <View style={keyStyle(side + (fnW + gap) * 2, spaceY, fnW, true)}>
              <SymbolView name="face.smiling" size={18 * S} weight="semibold" tintColor={t.kbInk} />
            </View>
            <View style={[keyStyle(width - side - returnW, spaceY, returnW), { backgroundImage: `linear-gradient(to bottom, ${t.kbPrimaryTop}, ${t.kbPrimaryBottom})`, backgroundColor: t.kbPrimaryTop }]}>
              <SymbolView name="paperplane.fill" size={18 * S} weight="semibold" tintColor="#FFFFFF" />
            </View>
          </View>
          {/* A light blur, as in the keyboard: the keys stay faintly visible. */}
          <BlurView pointerEvents="none" intensity={dark ? 22 : 18} tint={dark ? 'dark' : 'light'} style={{ position: 'absolute', inset: 0 }} />

          {/* The space bar, held: outlined and glowing, the mood's name in quiet gray in its middle, the finger. */}
          <View
            pointerEvents="none"
            style={[keyStyle(spaceX, spaceY, spaceW), { overflow: 'hidden', borderWidth: 1.5, borderColor: t.kbAccent, boxShadow: `0 0 ${7 * S}px ${t.kbAccent}` }]}>
            {litItem && (
              <Text numberOfLines={1} style={{ position: 'absolute', left: 30 * S, right: 30 * S, textAlign: 'center', fontFamily: Fonts.bodyBold, fontSize: 15 * S, color: t.kbInk, opacity: t.kbSpaceMood }}>
                {itemName(litItem, tr)}
              </Text>
            )}
            <SymbolView name="chevron.left" size={9 * S} weight="bold" tintColor={t.kbInk} style={{ position: 'absolute', left: 12 * S, opacity: 0.3 }} />
            <SymbolView name="chevron.right" size={9 * S} weight="bold" tintColor={t.kbInk} style={{ position: 'absolute', right: 12 * S, opacity: 0.3 }} />
            <Animated.View style={[{ position: 'absolute', left: 0, top: keyH * 0.32 }, finger]}>
              <SymbolView name="hand.point.up.left.fill" size={26 * S} tintColor={t.kbInk} />
            </Animated.View>
          </View>

          {/* The mood's name, between the bar and the space bar. */}
          <Text numberOfLines={1} style={{ position: 'absolute', left: 0, right: 0, top: spaceY - 31 * S, height: 26 * S, textAlign: 'center', fontFamily: Fonts.bodyBold, fontSize: 20 * S, color: t.kbInk, opacity: dragging ? 0 : 1 }}>
            {litItem ? itemName(litItem, tr) : ''}
          </Text>

          {/* The glass bar of moods. */}
          <View style={{ position: 'absolute', left: barX, top: barY, width: barW, height: barH, borderRadius: 26 * S, overflow: 'hidden', backgroundColor: dark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.62)', borderWidth: 1.5, borderColor: dark ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.95)', boxShadow: `0 ${6 * S}px ${16 * S}px ${t.kbShadow}` }}>
            <Animated.View
              pointerEvents="none"
              style={[{ position: 'absolute', left: 0, top: 6 * S, width: slotW, height: barH - 12 * S, borderRadius: 20 * S, backgroundColor: dark ? 'rgba(58,61,71,0.85)' : 'rgba(255,255,255,0.85)', borderWidth: 1.5, borderColor: t.kbAccent, boxShadow: `0 ${4 * S}px ${7 * S}px rgba(79,70,229,0.28)` }, highlight]}
            />
            {items.map((item, i) => (
              <BarSlot
                key={item.key}
                item={item}
                firstX={firstX}
                slotW={slotW}
                height={barH}
                ball={Math.min(56 * S, barH * 0.68)}
                order={order}
                active={active}
                lit={!dragging && i === lit}
                onLift={() => setDragging(true)}
                onDrop={(next) => {
                  onReorder(next);
                  setTimeout(() => {
                    active.set(false);
                    setDragging(false);
                  }, 220);
                }}
                onRemove={onRemove}
              />
            ))}
          </View>
        </>
      )}
    </View>
  );
}

function itemName(item: SpaceBarItem, tr: ReturnType<typeof useT>) {
  return item.kind === 'flittry' ? tr.moods[item.mood] : item.mood.name;
}

function ItemArt({ item, size, gray }: { item: SpaceBarItem; size: number; gray?: boolean }) {
  return item.kind === 'flittry' ? <Mascot mood={item.mood} size={size} glow={false} gray={gray} /> : <MoodFace face={item.mood.face} mood={item.mood.mascot} size={size} gray={gray} instant />;
}

/**
 * One mood in the bar: gray, or in color and a little bigger under the finger. Hold and drag it
 * to move it, tap it to take it off (a small ✕ says so).
 */
function BarSlot({
  item,
  firstX,
  slotW,
  height,
  ball,
  order,
  active,
  lit,
  onLift,
  onDrop,
  onRemove,
}: {
  item: SpaceBarItem;
  firstX: number;
  slotW: number;
  height: number;
  ball: number;
  order: SharedValue<string[]>;
  active: SharedValue<boolean>;
  lit: boolean;
  onLift: () => void;
  onDrop: (keys: string[]) => void;
  onRemove: (key: string) => void;
}) {
  const t = useTheme();
  const tr = useT();
  const s = tr.spaceBarOrder;
  const key = item.key;
  const name = itemName(item, tr);
  const placeX = (i: number) => {
    'worklet';
    return firstX + i * slotW;
  };
  const lifted = useSharedValue(false);
  const dragX = useSharedValue(0);
  const startX = useSharedValue(0);

  const tick = () => Haptics.selectionAsync().catch(() => {});
  const lift = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    onLift();
  };
  const pan = usePanGesture({
    activateAfterLongPress: 220,
    onActivate: () => {
      'worklet';
      const x = placeX(order.get().indexOf(key));
      startX.set(x);
      dragX.set(x);
      active.set(true);
      lifted.set(true);
      scheduleOnRN(lift);
    },
    onUpdate: (e) => {
      'worklet';
      const n = order.get().length;
      const x = Math.min(Math.max(startX.get() + e.translationX, placeX(0)), placeX(n - 1));
      dragX.set(x);
      const target = Math.min(n - 1, Math.max(0, Math.round((x - firstX) / slotW)));
      const list = order.get();
      const from = list.indexOf(key);
      if (from !== target && from >= 0) {
        const next = list.filter((k) => k !== key);
        next.splice(target, 0, key);
        order.set(next);
        scheduleOnRN(tick);
      }
    },
    onFinalize: () => {
      'worklet';
      if (!lifted.get()) return;
      lifted.set(false);
      scheduleOnRN(onDrop, order.get());
    },
  });
  const tap = useTapGesture({
    maxDistance: 10,
    onDeactivate: (e) => {
      'worklet';
      if (!e.canceled) scheduleOnRN(onRemove, key);
    },
  });
  const gesture = useCompetingGestures(pan, tap);

  // In place without animation; gliding only while a mood is dragged (and just after the drop).
  const style = useAnimatedStyle(() => {
    const x = placeX(order.get().indexOf(key));
    const up = lifted.get();
    return {
      zIndex: up ? 10 : 1,
      transform: [{ translateX: up ? dragX.get() : active.get() ? withTiming(x, { duration: 180 }) : x }, { scale: withTiming(up ? 1.15 : 1, { duration: 120 }) }],
    };
  });
  // As MoodSlot: the color one fades in and grows a little under the finger.
  const color = useAnimatedStyle(() => ({ opacity: withTiming(lit ? 1 : 0, { duration: 140 }), transform: [{ scale: withTiming(lit ? 1.12 : 1, { duration: 140 }) }] }), [lit]);
  const grayLook = useAnimatedStyle(() => ({ transform: [{ scale: withTiming(lit ? 1.12 : 1, { duration: 140 }) }] }), [lit]);

  const move = (step: number) => {
    const list = order.get();
    const from = list.indexOf(key);
    const to = Math.min(Math.max(from + step, 0), list.length - 1);
    if (to === from) return;
    const next = list.filter((k) => k !== key);
    next.splice(to, 0, key);
    onDrop(next);
  };

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        accessible
        accessibilityRole="button"
        accessibilityLabel={name}
        accessibilityHint={s.slotHint}
        accessibilityActions={[
          { name: 'activate' },
          { name: 'earlier', label: s.moveEarlier },
          { name: 'later', label: s.moveLater },
        ]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'activate') onRemove(key);
          else move(e.nativeEvent.actionName === 'earlier' ? -1 : 1);
        }}
        style={[{ position: 'absolute', left: 0, top: 0, width: slotW, height, alignItems: 'center', justifyContent: 'center' }, style]}>
        <Animated.View style={grayLook}>
          <ItemArt item={item} size={ball} gray />
        </Animated.View>
        <Animated.View style={[{ position: 'absolute' }, color]}>
          <ItemArt item={item} size={ball} />
        </Animated.View>
        {/* Remove: red, the app's color for deleting. */}
        <View style={{ position: 'absolute', top: height * 0.08, right: slotW * 0.04, width: 18, height: 18, borderRadius: 999, backgroundColor: t.danger, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: t.kbKey, boxShadow: '0 1px 3px rgba(0,0,0,0.25)' }}>
          <SymbolView name="xmark" size={7.5} weight="heavy" tintColor="#FFFFFF" />
        </View>
      </Animated.View>
    </GestureDetector>
  );
}
