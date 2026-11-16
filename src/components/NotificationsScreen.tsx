import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, type Href } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { Glass } from '@/components/Glass';
import { TextLink } from '@/components/onboarding/Buttons';
import { Screen } from '@/components/onboarding/Screen';
import { useOB } from '@/components/onboarding/tokens';
import { isRTL, useLanguage, useT } from '@/i18n';
import type { InboxNotification } from '@/lib/backend';
import { inboxText, loadInbox, markRead, remove, useInbox } from '@/lib/inbox';
import { Fonts, useTheme } from '@/theme';
import { Text } from '@/components/AppText';

/**
 * Notifications: everything Flittry sent, newest first. Read all and Delete all at the bottom; tap one
 * to read it (and open what it points to), swipe it to delete it. Pull to refresh.
 */
export function NotificationsScreen() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const { items, status } = useInbox();
  const [refreshing, setRefreshing] = useState(false);
  const unread = items.filter((n) => !n.readAt).length;
  const s = tr.inbox;

  useFocusEffect(
    useCallback(() => {
      loadInbox();
    }, []),
  );

  const refresh = async () => {
    setRefreshing(true);
    await loadInbox();
    setRefreshing(false);
  };

  const confirmDeleteAll = () =>
    Alert.alert(s.deleteAllTitle, s.deleteAllBody, [
      { text: s.cancel, style: 'cancel' },
      {
        text: s.delete,
        style: 'destructive',
        onPress: () => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          remove();
        },
      },
    ]);

  return (
    <Screen gutterPt={ob.gutter}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: ob.space.sm }}>
        <RoundButton icon={isRTL ? 'chevron.right' : 'chevron.left'} label={tr.common.back} onPress={goBack} />
        <Text accessibilityRole="header" numberOfLines={1} style={{ flex: 1, textAlign: 'center', fontFamily: Fonts.displayBold, fontSize: ob.s(24), color: t.ink }}>
          {s.title}
        </Text>
        <View style={{ width: ob.s(42) }} />
      </View>

      {status === 'loading' || (status === 'idle' && items.length === 0) ? (
        <ActivityIndicator style={{ flex: 1 }} color={t.accent} />
      ) : status === 'error' && items.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: ob.space.sm }}>
          <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.body.size, color: t.inkMuted, textAlign: 'center' }}>{s.error}</Text>
          <TextLink label={s.retry} onPress={() => loadInbox()} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(n) => n.id}
          style={{ flex: 1, marginHorizontal: -ob.gutter }}
          contentContainerStyle={{ paddingHorizontal: ob.gutter, paddingTop: ob.space.lg, paddingBottom: ob.space.lg, gap: ob.s(10), flexGrow: 1 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.accent} />}
          ListEmptyComponent={<Empty />}
          renderItem={({ item }) => <Row item={item} />}
        />
      )}

      {/* Read all and Delete all, at the bottom of the screen. */}
      {items.length > 0 && (
        <View style={{ flexDirection: 'row', gap: ob.space.sm, paddingTop: ob.space.sm, paddingBottom: ob.space.sm }}>
          <ActionPill icon="checkmark.circle" label={s.readAll} disabled={unread === 0} onPress={() => markRead()} />
          <ActionPill icon="trash" label={s.deleteAll} danger onPress={confirmDeleteAll} />
        </View>
      )}
    </Screen>
  );
}

/**
 * Back to the previous screen, or to Home when Notifications is the first screen (opened by a link
 * or by tapping a push that launched the app).
 */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/home');
}

/** One notification: tap to read it and open what it points to; swipe to delete. */
function Row({ item }: { item: InboxNotification }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const language = useLanguage();
  const { title, body } = inboxText(item, language);
  const unread = !item.readAt;

  const open = () => {
    markRead(item.id);
    if (item.url?.startsWith('/')) router.push(item.url as Href);
  };

  const deleteAction = (progress: SharedValue<number>, _translation: SharedValue<number>, methods: SwipeableMethods) => (
    <DeleteAction
      progress={progress}
      label={tr.inbox.delete}
      onPress={() => {
        methods.close();
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        remove(item.id);
      }}
    />
  );

  return (
    <Swipeable friction={1.6} rightThreshold={40} overshootRight={false} renderRightActions={deleteAction}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${unread ? `${tr.inbox.unread}, ` : ''}${title}, ${body}`}
        accessibilityHint={tr.inbox.swipeHint}
        style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
        <Glass style={{ borderRadius: ob.s(20), padding: ob.s(16), flexDirection: 'row', gap: ob.s(12) }}>
          {/* The unread dot (a gap of the same size once read, so text lines up). */}
          <View style={{ width: ob.s(9), height: ob.s(9), marginTop: ob.s(7), borderRadius: 999, backgroundColor: unread ? t.danger : 'transparent' }} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: ob.s(8) }}>
              <Text numberOfLines={1} style={{ flex: 1, fontFamily: unread ? Fonts.bodyBold : Fonts.bodySemi, fontSize: ob.s(16), color: t.ink }}>
                {title}
              </Text>
              <Text style={{ fontFamily: Fonts.body, fontSize: ob.caption.size, color: t.inkMuted }}>{when(item.createdAt, language)}</Text>
            </View>
            <Text numberOfLines={3} style={{ marginTop: ob.s(3), fontFamily: Fonts.body, fontSize: ob.s(15), lineHeight: ob.s(21), color: t.inkMuted }}>
              {body}
            </Text>
          </View>
        </Glass>
      </Pressable>
    </Swipeable>
  );
}

/**
 * The red Delete button revealed by a swipe. The glass rows are see-through, so it stays invisible
 * until the row starts to move, then fades in with the swipe.
 */
function DeleteAction({ progress, label, onPress }: { progress: SharedValue<number>; label: string; onPress: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const style = useAnimatedStyle(() => ({ opacity: interpolate(progress.value, [0, 0.25, 1], [0, 1, 1], 'clamp') }));
  return (
    <Animated.View style={[{ width: ob.s(84), marginStart: ob.s(10) }, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={{ flex: 1, borderRadius: ob.s(20), alignItems: 'center', justifyContent: 'center', gap: ob.s(4), backgroundColor: t.danger }}>
        <SymbolView name="trash.fill" size={ob.s(18)} tintColor={t.onPrimary} />
        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.caption.size, color: t.onPrimary }}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

/** Today: the time. This year: day and month. Before: the full date. In the app language. */
function when(iso: string, language: string) {
  const date = new Date(iso);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return date.toLocaleTimeString(language, { hour: 'numeric', minute: '2-digit' });
  if (date.getFullYear() === now.getFullYear()) return date.toLocaleDateString(language, { day: 'numeric', month: 'short' });
  return date.toLocaleDateString(language, { day: 'numeric', month: 'short', year: 'numeric' });
}

function Empty() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: ob.space.xxl }}>
      <SymbolView name="bell.slash" size={ob.s(40)} tintColor={t.inkSoft} />
      <Text style={{ marginTop: ob.space.lg, fontFamily: Fonts.displayBold, fontSize: ob.s(22), color: t.ink, textAlign: 'center' }}>{tr.inbox.emptyTitle}</Text>
      <Text style={{ marginTop: ob.space.xs, fontFamily: Fonts.body, fontSize: ob.body.size, lineHeight: ob.body.line, color: t.inkMuted, textAlign: 'center' }}>
        {tr.inbox.emptyBody}
      </Text>
    </View>
  );
}

export function RoundButton({ icon, label, onPress }: { icon: SFSymbol; label: string; onPress: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const size = ob.s(42);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8}>
      <Glass interactive style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
        <SymbolView name={icon} size={ob.s(17)} weight="semibold" tintColor={t.ink} />
      </Glass>
    </Pressable>
  );
}

function ActionPill({ icon, label, danger, disabled, onPress }: { icon: SFSymbol; label: string; danger?: boolean; disabled?: boolean; onPress: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const color = danger ? t.danger : t.accent;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={{ flex: 1, opacity: disabled ? 0.45 : 1 }}>
      <Glass interactive style={{ height: ob.s(44), borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: ob.s(8), paddingHorizontal: ob.s(12) }}>
        <SymbolView name={icon} size={ob.s(16)} weight="semibold" tintColor={color} />
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15), color }}>
          {label}
        </Text>
      </Glass>
    </Pressable>
  );
}
