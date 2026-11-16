import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, View } from 'react-native';

import { KeyboardHoldPreview } from '@/components/keyboard/KeyboardHoldPreview';
import { MoodFace } from '@/components/moods/MoodFace';
import { goBack, RoundButton } from '@/components/NotificationsScreen';
import { useAnswers } from '@/components/onboarding/answers';
import { SecondaryButton } from '@/components/onboarding/Buttons';
import { Mascot } from '@/components/onboarding/Mascot';
import { Screen } from '@/components/onboarding/Screen';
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
import { Text } from '@/components/AppText';

/**
 * Your moods → Order moods (top right): the moods the keyboard's space bar slides through (up to 5), in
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
          <KeyboardHoldPreview items={onBar} onReorder={save} onRemove={remove} />
          <Text style={{ marginTop: ob.space.sm, textAlign: 'center', fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.inkMuted }}>{s.holdSlide}</Text>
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
