import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, Text, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { MoodFace } from '@/components/moods/MoodFace';
import { goBack, RoundButton } from '@/components/NotificationsScreen';
import { useAnswers } from '@/components/onboarding/answers';
import { SecondaryButton } from '@/components/onboarding/Buttons';
import { Mascot } from '@/components/onboarding/Mascot';
import { Screen } from '@/components/onboarding/Screen';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Card, Section } from '@/components/settings/SettingsScreen';
import { isRTL, useT } from '@/i18n';
import { useCustomMoods } from '@/lib/customMoods';
import {
  customId,
  DEFAULT_SPACE_BAR,
  resolveSpaceBar,
  restoreSpaceBar,
  setSpaceBarIds,
  SPACE_BAR_MAX,
  useSpaceBarMoods,
  type SpaceBarItem,
} from '@/lib/spaceBarMoods';
import { Fonts, ONBOARDING_MOODS, useTheme } from '@/theme';

/**
 * Your moods → Order mascots: the moods the keyboard's space bar slides through (up to 5), in
 * order. Hold one on the bar and drag it to move it, tap it to take it off; tap a mood below to add
 * it. Restore goes back to the five Flittry moods (Sassy in the center). Saved at once
 * (`src/lib/spaceBarMoods.ts`), shared with the keyboard, which can change it too.
 */
export function SpaceBarOrderScreen() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const s = tr.spaceBarOrder;
  const answers = useAnswers();
  const custom = useCustomMoods();
  const saved = useSpaceBarMoods();

  const onBar = useMemo(() => resolveSpaceBar(saved?.ids, custom, answers.adult), [saved, custom, answers.adult]);
  const defaults = useMemo(() => resolveSpaceBar(DEFAULT_SPACE_BAR, custom, answers.adult), [custom, answers.adult]);
  const isDefault = onBar.map((i) => i.key).join() === defaults.map((i) => i.key).join();
  // Everything that can go on the bar and isn't on it yet: the five, then the user's own.
  const toAdd = useMemo(() => {
    const keys = new Set(onBar.map((i) => i.key));
    return resolveSpaceBar(
      [...ONBOARDING_MOODS, ...custom.map((m) => customId(m.id))],
      custom,
      answers.adult,
    ).filter((i) => !keys.has(i.key));
  }, [onBar, custom, answers.adult]);

  const save = (keys: string[]) => setSpaceBarIds(keys);
  /** Why something couldn't be done (full, last one), under the bar for a moment. */
  const [hint, setHint] = useState<string | null>(null);
  const note = (text: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    AccessibilityInfo.announceForAccessibility(text);
    setHint(text);
  };
  useEffect(() => {
    if (!hint) return;
    const timer = setTimeout(() => setHint(null), 2600);
    return () => clearTimeout(timer);
  }, [hint]);

  const add = (item: SpaceBarItem) => {
    if (onBar.length >= SPACE_BAR_MAX) return note(s.full);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    save([...onBar.map((i) => i.key), item.key]);
  };
  const remove = (key: string) => {
    if (onBar.length <= 1) return note(s.keepOne);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    save(onBar.map((i) => i.key).filter((k) => k !== key));
  };
  const restore = () => {
    if (isDefault) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    restoreSpaceBar();
    AccessibilityInfo.announceForAccessibility(s.restored);
  };

  return (
    <Screen gutterPt={ob.gutter}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: ob.space.sm }}>
        <RoundButton icon={isRTL ? 'chevron.right' : 'chevron.left'} label={tr.common.back} onPress={goBack} />
        <Text accessibilityRole="header" numberOfLines={1} style={{ flex: 1, textAlign: 'center', fontFamily: Fonts.displayBold, fontSize: ob.s(24), color: t.ink }}>
          {s.title}
        </Text>
        <View style={{ width: ob.s(42) }} />
      </View>

      <ScrollView style={{ flex: 1, marginHorizontal: -ob.gutter }} contentContainerStyle={{ paddingHorizontal: ob.gutter, paddingBottom: ob.space.xl }} showsVerticalScrollIndicator={false}>
        <Text style={{ marginTop: ob.space.md, marginHorizontal: ob.s(4), fontFamily: Fonts.body, fontSize: ob.s(15), lineHeight: ob.s(21), color: t.inkMuted, textAlign: isRTL ? 'right' : 'left' }}>
          {s.body}
        </Text>

        <Section title={s.onBar}>
          <GlassCard radius={ob.s(24)} style={{ paddingVertical: ob.s(14), paddingHorizontal: ob.s(8) }}>
            <SortableBar items={onBar} onReorder={save} onRemove={remove} />
          </GlassCard>
          {hint && (
            <Text accessibilityLiveRegion="polite" style={{ marginTop: ob.space.sm, marginHorizontal: ob.s(4), fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.danger, textAlign: isRTL ? 'right' : 'left' }}>
              {hint}
            </Text>
          )}
        </Section>

        <Section title={s.add}>
          {toAdd.length === 0 ? (
            <Text style={{ marginHorizontal: ob.s(4), fontFamily: Fonts.body, fontSize: ob.caption.size, color: t.inkMuted, textAlign: isRTL ? 'right' : 'left' }}>{s.allOn}</Text>
          ) : (
            <Card>
              {toAdd.map((item, i) => (
                <AddRow key={item.key} item={item} divider={i > 0} full={onBar.length >= SPACE_BAR_MAX} onPress={() => add(item)} />
              ))}
            </Card>
          )}
        </Section>
      </ScrollView>

      <View style={{ paddingTop: ob.space.sm, paddingBottom: ob.space.sm, opacity: isDefault ? 0.5 : 1 }}>
        <SecondaryButton label={s.restore} onPress={restore} />
      </View>
    </Screen>
  );
}

function itemName(item: SpaceBarItem, tr: ReturnType<typeof useT>) {
  return item.kind === 'flittry' ? tr.moods[item.mood] : item.mood.name;
}

function ItemArt({ item, size }: { item: SpaceBarItem; size: number }) {
  return item.kind === 'flittry' ? <Mascot mood={item.mood} size={size} glow={false} /> : <MoodFace face={item.mood.face} mood={item.mood.mascot} size={size} />;
}

/**
 * The bar: five places, the moods in order, empty places as soft outlines. Hold a mood and drag it
 * along (the others make room); tap it to take it off.
 */
function SortableBar({ items, onReorder, onRemove }: { items: SpaceBarItem[]; onReorder: (keys: string[]) => void; onRemove: (key: string) => void }) {
  const t = useTheme();
  const ob = useOB();
  const [width, setWidth] = useState(0);
  const slot = width / SPACE_BAR_MAX;
  const keys = items.map((i) => i.key);
  // The order while dragging (on the UI thread); reset whenever the saved order changes.
  const order = useSharedValue(keys);
  const keysJoined = keys.join();
  useEffect(() => {
    order.set(keysJoined ? keysJoined.split(',') : []);
  }, [keysJoined, order]);

  const height = ob.s(84);
  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={{ height }}>
      {width > 0 &&
        Array.from({ length: SPACE_BAR_MAX }, (_, i) => (
          <View
            key={`place-${i}`}
            style={{
              position: 'absolute',
              top: ob.s(4),
              left: (isRTL ? SPACE_BAR_MAX - 1 - i : i) * slot + ob.s(4),
              width: slot - ob.s(8),
              height: height - ob.s(8),
              borderRadius: ob.s(16),
              borderWidth: 1.5,
              borderStyle: 'dashed',
              borderColor: t.divider,
            }}
          />
        ))}
      {width > 0 &&
        items.map((item) => (
          <SortableSlot key={item.key} item={item} slot={slot} height={height} order={order} onDrop={onReorder} onRemove={onRemove} />
        ))}
    </View>
  );
}

function SortableSlot({
  item,
  slot,
  height,
  order,
  onDrop,
  onRemove,
}: {
  item: SpaceBarItem;
  slot: number;
  height: number;
  order: SharedValue<string[]>;
  onDrop: (keys: string[]) => void;
  onRemove: (key: string) => void;
}) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const s = tr.spaceBarOrder;
  const key = item.key;
  const name = itemName(item, tr);
  /** Where place `i` is, from the left (the first place is on the right in Arabic). */
  const placeX = (i: number) => {
    'worklet';
    return (isRTL ? SPACE_BAR_MAX - 1 - i : i) * slot;
  };
  const dragging = useSharedValue(false);
  const dragX = useSharedValue(0);
  const startX = useSharedValue(0);

  const tick = () => Haptics.selectionAsync().catch(() => {});
  const lift = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  const pan = usePanGesture({
    activateAfterLongPress: 220,
    onActivate: () => {
      'worklet';
      const x = placeX(order.get().indexOf(key));
      startX.set(x);
      dragX.set(x);
      dragging.set(true);
      scheduleOnRN(lift);
    },
    onUpdate: (e) => {
      'worklet';
      const count = order.get().length;
      const x = Math.min(Math.max(startX.get() + e.translationX, Math.min(placeX(0), placeX(count - 1))), Math.max(placeX(0), placeX(count - 1)));
      dragX.set(x);
      // The place under it: the others make room.
      let target = 0;
      let best = Infinity;
      for (let i = 0; i < count; i++) {
        const d = Math.abs(placeX(i) - x);
        if (d < best) {
          best = d;
          target = i;
        }
      }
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
      if (!dragging.get()) return;
      dragging.set(false);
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

  const style = useAnimatedStyle(() => {
    const index = order.get().indexOf(key);
    const lifted = dragging.get();
    return {
      zIndex: lifted ? 10 : 1,
      transform: [
        { translateX: lifted ? dragX.get() : withSpring(placeX(index), { damping: 18, stiffness: 220 }) },
        { scale: withSpring(lifted ? 1.12 : 1, { damping: 14, stiffness: 260 }) },
      ],
    };
  });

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
        style={[{ position: 'absolute', left: 0, top: 0, width: slot, height, alignItems: 'center', justifyContent: 'center', gap: ob.s(4) }, style]}>
        <View>
          <ItemArt item={item} size={ob.s(46)} />
          <View style={{ position: 'absolute', top: -ob.s(2), [isRTL ? 'left' : 'right']: -ob.s(6), width: ob.s(20), height: ob.s(20), borderRadius: 999, backgroundColor: t.surfaceRaised, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: t.divider }}>
            <SymbolView name="xmark" size={ob.s(8)} weight="heavy" tintColor={t.inkMuted} />
          </View>
        </View>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ maxWidth: slot - ob.s(6), fontFamily: Fonts.bodyBold, fontSize: ob.s(12), color: t.ink }}>
          {name}
        </Text>
      </Animated.View>
    </GestureDetector>
  );
}

/** A mood that isn't on the bar: tap to add it. */
function AddRow({ item, divider, full, onPress }: { item: SpaceBarItem; divider: boolean; full: boolean; onPress: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const name = itemName(item, tr);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tr.spaceBarOrder.addA11y(name)}
      accessibilityHint={full ? tr.spaceBarOrder.full : undefined}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: ob.s(62), paddingVertical: ob.s(8), flexDirection: 'row', alignItems: 'center', gap: ob.space.md, borderTopWidth: divider ? 1 : 0, borderTopColor: t.divider, opacity: pressed ? 0.6 : 1 })}>
      <ItemArt item={item} size={ob.s(40)} />
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: Fonts.bodyBold, fontSize: ob.s(16), color: t.ink, textAlign: isRTL ? 'right' : 'left' }}>
        {name}
      </Text>
      <View style={{ width: ob.s(30), height: ob.s(30), borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: full ? t.divider : t.accent }}>
        <SymbolView name="plus" size={ob.s(13)} weight="bold" tintColor={full ? t.inkSoft : t.onPrimary} />
      </View>
    </Pressable>
  );
}
