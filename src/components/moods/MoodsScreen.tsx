import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, type Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { ActionSheetIOS, Alert, Pressable, ScrollView, View } from 'react-native';

import { AuthSheet } from '@/components/auth/AuthSheet';
import { MoodFace } from '@/components/moods/MoodFace';
import { goBack, RoundButton } from '@/components/NotificationsScreen';
import { useAnswers } from '@/components/onboarding/answers';
import { PrimaryButton } from '@/components/onboarding/Buttons';
import { Mascot } from '@/components/onboarding/Mascot';
import { chosenMood } from '@/components/onboarding/recap';
import { Screen } from '@/components/onboarding/Screen';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Card, Section } from '@/components/settings/SettingsScreen';
import { isRTL, useT } from '@/i18n';
import { saveAndSync } from '@/lib/backend';
import { CUSTOM_MOOD_LIMITS, MOOD_FORMALITIES } from '@/lib/answerOptions';
import { useAccount, useMoodActions, useRefreshMoods } from '@/lib/auth';
import { openMoodCreator } from '@/lib/purchases';
import { useCustomMoods, type CustomMood } from '@/lib/customMoods';
import { Fonts, MoodColors, ONBOARDING_MOODS, useTheme, type MoodId } from '@/theme';
import { Text } from '@/components/AppText';
import { track } from '@/lib/analytics';

/**
 * Your moods (Home → "See all"): the five Flittry moods, for everyone (tap one to make it the
 * default; Sassy is 18+), then the user's own, which need an account: a guest is asked to sign in.
 * Edit / Duplicate / Delete and Create a mood save to the account (`/api/moods` → Inngest).
 */
export function MoodsScreen() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const answers = useAnswers();
  const custom = useCustomMoods();
  const account = useAccount();
  const refresh = useRefreshMoods();
  const [signIn, setSignIn] = useState(false);
  const s = tr.moodsList;
  const current = chosenMood(answers);

  // The latest from the account each time the screen shows.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  /** Creating a mood needs an account: sign in first, then the creator. */
  const create = () => (account.signedIn ? openMoodCreator() : setSignIn(true));

  return (
    <Screen gutterPt={ob.gutter}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: ob.space.sm }}>
        <RoundButton icon={isRTL ? 'chevron.right' : 'chevron.left'} label={tr.common.back} onPress={goBack} />
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ flex: 1, textAlign: 'center', fontFamily: Fonts.displayBold, fontSize: ob.s(24), color: t.ink }}>
          {s.title}
        </Text>
        {/* Which moods the keyboard's space bar slides through, and in what order. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr.spaceBarOrder.title}
          accessibilityHint={tr.spaceBarOrder.holdSlide}
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            // Cast until the dev server adds the new route to the typed routes.
            router.push('/mood/order' as Href);
          }}
          style={({ pressed }) => ({
            height: ob.s(36),
            paddingHorizontal: ob.s(12),
            borderRadius: 999,
            flexDirection: 'row',
            alignItems: 'center',
            gap: ob.s(6),
            backgroundColor: t.glass,
            borderWidth: 1,
            borderColor: t.glassBorder,
            opacity: pressed ? 0.6 : 1,
          })}>
          <SymbolView name="arrow.left.arrow.right" size={ob.s(13)} weight="bold" tintColor={t.accent} />
          <Text numberOfLines={1} style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(13.5), color: t.ink }}>
            {s.orderMoods}
          </Text>
        </Pressable>
      </View>

      <ScrollView style={{ flex: 1, marginHorizontal: -ob.gutter }} contentContainerStyle={{ paddingHorizontal: ob.gutter, paddingBottom: ob.space.xl }} showsVerticalScrollIndicator={false}>
        <Section title={s.flittryMoods}>
          <Card>
            {ONBOARDING_MOODS.map((m, i) => (
              <FlittryMoodRow key={m} mood={m} selected={m === current} locked={m === 'sassy' && !answers.adult} divider={i > 0} />
            ))}
          </Card>
        </Section>

        <Section title={s.yourMoods}>
          {!account.signedIn ? (
            <GlassCard radius={ob.s(20)} style={{ alignItems: 'center', paddingVertical: ob.space.xl, paddingHorizontal: ob.s(20), gap: ob.space.sm }}>
              <SymbolView name="person.crop.circle.badge.plus" size={ob.s(34)} tintColor={t.accent} />
              <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(19), color: t.ink, textAlign: 'center' }}>{s.signInTitle}</Text>
              <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(15), lineHeight: ob.s(21), color: t.inkMuted, textAlign: 'center' }}>{s.signInBody}</Text>
            </GlassCard>
          ) : custom.length === 0 ? (
            <GlassCard radius={ob.s(20)} style={{ alignItems: 'center', paddingVertical: ob.space.xl, paddingHorizontal: ob.s(20), gap: ob.space.sm }}>
              <View style={{ flexDirection: 'row', marginBottom: ob.space.xs }}>
                {(['sweet', 'sassy', 'chill'] as const).map((m, i) => (
                  <View key={m} style={{ marginStart: i ? -ob.s(10) : 0, opacity: 0.9 }}>
                    <Mascot mood={m} size={ob.s(i === 1 ? 46 : 38)} glow={false} />
                  </View>
                ))}
              </View>
              <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(19), color: t.ink, textAlign: 'center' }}>{s.emptyTitle}</Text>
              <Text style={{ fontFamily: Fonts.body, fontSize: ob.s(15), lineHeight: ob.s(21), color: t.inkMuted, textAlign: 'center' }}>{s.emptyBody}</Text>
            </GlassCard>
          ) : (
            <Card>
              {custom.map((mood, i) => (
                <CustomMoodRow key={mood.id} mood={mood} divider={i > 0} />
              ))}
            </Card>
          )}
        </Section>
      </ScrollView>

      <View style={{ paddingTop: ob.space.sm, paddingBottom: ob.space.sm }}>
        <PrimaryButton label={account.signedIn ? s.create : s.signIn} onPress={create} />
      </View>
      {signIn && (
        <AuthSheet
          visible
          reason="mood"
          onClose={() => setSignIn(false)}
          onSignedIn={() => {
            setSignIn(false);
            openMoodCreator();
          }}
        />
      )}
    </Screen>
  );
}

const rowStyle = (ob: ReturnType<typeof useOB>, t: ReturnType<typeof useTheme>, divider: boolean, pressed = false) => ({
  minHeight: ob.s(68),
  paddingVertical: ob.s(10),
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  gap: ob.space.md,
  borderTopWidth: divider ? 1 : 0,
  borderTopColor: t.divider,
  opacity: pressed ? 0.6 : 1,
});

/** A Flittry mood: tap to make it the default (what Home and the keyboard start on). */
function FlittryMoodRow({ mood, selected, locked, divider }: { mood: MoodId; selected: boolean; locked: boolean; divider: boolean }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const s = tr.moodsList;
  const pick = () => {
    if (locked) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return Alert.alert(tr.moods.sassy, tr.home.moodLocked);
    }
    if (selected) return;
    Haptics.selectionAsync().catch(() => {});
    saveAndSync({ mood });
    track('mood_picked', { mood, where: 'moods' });
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${tr.moods[mood]}, ${s.voices[mood]}`}
      accessibilityHint={locked ? tr.home.moodLocked : selected ? undefined : s.setDefaultA11y(tr.moods[mood])}
      accessibilityState={{ selected, disabled: locked }}
      onPress={pick}
      style={({ pressed }) => rowStyle(ob, t, divider, pressed)}>
      <Mascot mood={mood} size={ob.s(46)} glow={false} gray={locked} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(16.5), color: t.ink }}>
          {tr.moods[mood]}
        </Text>
        <Text numberOfLines={1} style={{ marginTop: ob.s(1), fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.inkMuted }}>
          {s.voices[mood]}
        </Text>
      </View>
      {locked ? (
        <SymbolView name="lock.fill" size={ob.s(15)} tintColor={t.inkSoft} />
      ) : selected ? (
        <View style={{ paddingVertical: ob.s(4), paddingHorizontal: ob.s(10), borderRadius: 999, backgroundColor: MoodColors[mood] }}>
          <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(12), color: t.onPrimary }}>{s.defaultBadge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** One of the user's moods: tap to edit; ••• for Edit, Duplicate, Delete. */
function CustomMoodRow({ mood, divider }: { mood: CustomMood; divider: boolean }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const actions = useMoodActions();
  const s = tr.moodsList;
  const c = tr.moodCreator;
  const summary = [...mood.traits.map((x) => c.traits[x]), c.tones[Math.max(0, MOOD_FORMALITIES.indexOf(mood.formality))]].join(' · ');
  /** Shown when the account couldn't be updated (the list is already put back). */
  const failed = (failure: string | null) => {
    if (!failure) return;
    Alert.alert(s.errorTitle, failure === 'mood_limit' ? c.errorLimit(CUSTOM_MOOD_LIMITS.perAccount) : s.errorBody);
  };
  const edit = () => openMoodCreator(mood.id);
  const remove = () =>
    Alert.alert(s.deleteTitle(mood.name), s.deleteBody, [
      { text: s.cancel, style: 'cancel' },
      {
        text: s.delete,
        style: 'destructive',
        onPress: () => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          actions.remove(mood.id).then(failed);
        },
      },
    ]);
  const options = () => {
    Haptics.selectionAsync().catch(() => {});
    ActionSheetIOS.showActionSheetWithOptions(
      { title: mood.name, options: [s.edit, s.duplicate, s.delete, s.cancel], destructiveButtonIndex: 2, cancelButtonIndex: 3 },
      (i) => {
        if (i === 0) edit();
        else if (i === 1) actions.duplicate(mood.id, s.copyName(mood.name).slice(0, CUSTOM_MOOD_LIMITS.name)).then(failed);
        else if (i === 2) remove();
      },
    );
  };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${mood.name}, ${summary}`} accessibilityHint={s.edit} onPress={edit} onLongPress={options} style={({ pressed }) => rowStyle(ob, t, divider, pressed)}>
      <MoodFace face={mood.face} mood={mood.mascot} size={ob.s(48)} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(16.5), color: t.ink }}>
          {mood.name}
        </Text>
        <Text numberOfLines={1} style={{ marginTop: ob.s(1), fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: MoodColors[mood.mascot] }}>
          {summary}
        </Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={s.options(mood.name)} hitSlop={10} onPress={options} style={{ padding: ob.s(6) }}>
        <SymbolView name="ellipsis.circle" size={ob.s(22)} tintColor={t.inkMuted} />
      </Pressable>
    </Pressable>
  );
}
