import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, type Href } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, AppState, Linking, Modal, Pressable, ScrollView, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { AiConsentSettingsSheet, useAiConsentLabel } from '@/components/aiConsent/AiConsent';
import { Avatar } from '@/components/Avatar';
import { NAME_MAX_LENGTH, resetOnboarding, useAnswers } from '@/components/onboarding/answers';
import { LANGUAGES, MAX_LANGUAGES } from '@/components/onboarding/languages';
import { Mascot } from '@/components/onboarding/Mascot';
import { chosenMood, picksToStyle, styleToPicks, type StylePicks } from '@/components/onboarding/recap';
import { Segmented } from '@/components/onboarding/Segmented';
import { GlassCard, OptionRow } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { ReportSheet } from '@/components/report/ReportSheet';
import { AppearancePicker } from '@/components/settings/AppearancePicker';
import { TabSlide } from '@/components/TabTransition';
import { Title } from '@/components/onboarding/Typography';
import { APP_LANGUAGES, INPUT_ALIGN, isRTL, needsRestart, setLanguage, useLanguage, useT, type AppLanguage } from '@/i18n';
import { GENDERS, SPICE_LEVELS } from '@/lib/answerOptions';
import { useAccount } from '@/lib/auth';
import { saveAndSync, scheduleSync } from '@/lib/backend';
import { usePlan } from '@/lib/purchases';
import { settingsActions } from '@/lib/settingsActions';
import { setCrashReports, useCrashReports } from '@/lib/crashReports';
import { forgetChatMemory, setChatMemory, useChatMemory } from '@/lib/chatMemory';
import { loadChats } from '@/lib/chatMemoryStore';
import { setUsageData, track, useUsageData } from '@/lib/analytics';
import { openNotificationSettings, PREVIEW_NOTIFICATIONS, previewNotification, sendTestNotification, useNotifications, type PreviewNotification } from '@/lib/notifications';
import { TextLink } from '@/components/onboarding/Buttons';
import { backgroundUri } from '@/lib/imagekit';
import { useKeyboardStatus } from '@/lib/keyboard';
import { setTourDone } from '@/lib/tour';
import { Fonts, ONBOARDING_MOODS, useTheme, type MoodId } from '@/theme';
import { Text, TextInput } from '@/components/AppText';

const PAIRS: (keyof StylePicks)[] = ['emoji', 'length', 'vibe', 'laugh'];
/**
 * The version installed on this iPhone and its build number ("1.1.0 (4)"), read from the app itself:
 * EAS sets the build number (it isn't in app.json), and on TestFlight it tells builds apart.
 * Falls back to app.json (web, tests).
 */
export const APP_VERSION = [
  Application.nativeApplicationVersion ?? Constants.expoConfig?.version,
  Application.nativeBuildVersion ? `(${Application.nativeBuildVersion})` : null,
]
  .filter(Boolean)
  .join(' ');
/** Lets the sheet finish closing before the app restarts. */
const RESTART_DELAY_MS = 450;

type SheetId = 'appLanguage' | 'writing' | 'gender' | 'ai';

/** Appearance, languages, mood, and the answers that shape replies (name, gender, texting style). Saved at once; the backend follows. */
/** How far the background reaches past each side, so the tab slide (56 pt) never shows an edge. */
const BG_BLEED = 64;

export function SettingsScreen() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const a = useAnswers();
  const appLanguage = useLanguage();
  const notifications = useNotifications();
  const [sheet, setSheet] = useState<SheetId | null>(null);
  const { width, height } = useWindowDimensions();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  const backgroundStyle = useAnimatedStyle(() => ({ transform: [{ translateY: scrollY.value }] }));
  const crashReports = useCrashReports();
  const usageData = useUsageData();
  const [name, setName] = useState(a.name);
  // A name changed elsewhere (filled in from the account at sign-in) shows here too.
  const [savedName, setSavedName] = useState(a.name);
  if (a.name !== savedName) {
    setSavedName(a.name);
    if (a.name !== name.trim()) setName(a.name);
  }
  const [limitHit, setLimitHit] = useState(false);
  const [report, setReport] = useState<'problem' | 'idea' | null>(null);
  const s = tr.settings;
  const mood = chosenMood(a);
  const picks = styleToPicks(a.style);
  const notSet = s.notSet;
  const names = (list: string[]) => list.join(tr.allSet.list) || notSet;
  const aiConsentLabel = useAiConsentLabel();

  const changeLanguage = (code: AppLanguage) => {
    setSheet(null);
    if (code === appLanguage) return;
    if (needsRestart(code)) {
      setTimeout(() => setLanguage(code, { reopenSettings: true }), RESTART_DELAY_MS);
    } else {
      setLanguage(code);
      scheduleSync();
    }
  };

  const toggleAdult = (adult: boolean) => {
    // Without 18+, Sassy and the higher spice levels go away.
    saveAndSync(adult ? { adult } : { adult, spice: 'teasing', mood: a.mood === 'sassy' ? undefined : a.mood });
  };

  const toggleWriting = (code: string) => {
    if (a.languages.includes(code)) {
      setLimitHit(false);
      if (a.languages.length > 1) saveAndSync({ languages: a.languages.filter((c) => c !== code) });
    } else if (a.languages.length >= MAX_LANGUAGES) {
      setLimitHit(true);
    } else {
      saveAndSync({ languages: [...a.languages, code] });
    }
  };

  return (
    <View collapsable={false} style={{ flex: 1, backgroundColor: t.surfacePage }}>
      {/* The ScrollView is the screen's first child: tapping the Settings tab while it's open scrolls
          back to the top (iOS only finds it there). The background lives inside it (see below). */}
      <TabSlide>
        <Animated.ScrollView
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentInsetAdjustmentBehavior="automatic"
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          // The automatic inset already clears the status bar: no safe-area padding on top of it
          // (it was counted twice, a big gap above the title).
          contentContainerStyle={{ paddingTop: ob.space.sm, paddingHorizontal: ob.gutter, paddingBottom: ob.s(72), gap: ob.space.xs }}>
          {/* The background, first inside the ScrollView and moved with the scroll on the UI thread,
              so it looks fixed. Outside it, it would be the screen's first child and scroll-to-top
              would stop working. Wider than the screen, so the tab slide never shows an edge. */}
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: -ob.gutter - BG_BLEED, width: width + BG_BLEED * 2, height }, backgroundStyle]}>
            <Image source={{ uri: backgroundUri('soft', t.scheme) }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
          </Animated.View>
          <Title align="left">{s.title}</Title>

          <AccountCard />
          <PlusSection />

          <KeyboardSection />
          <ChatMemorySection />

          {/* Development builds only: go through onboarding again (answers cleared, like a new user). */}
          {__DEV__ && (
            <Section title="Developer">
              <Card>
                <Row
                  icon="arrow.counterclockwise"
                  label="Replay onboarding (dev)"
                  onPress={() => {
                    resetOnboarding();
                    setTourDone(false);
                    router.replace('/onboarding/get-started');
                  }}
                />
              </Card>
            </Section>
          )}

          <Section title={s.appearance}>
            <AppearancePicker />
          </Section>

          <Section title={s.notifications}>
            <Card>
              <Row icon="bell.badge.fill" label={s.notificationsLabel} value={notifications.on ? s.on : s.off} onPress={openNotificationSettings} />
            </Card>
            <Text style={{ marginTop: ob.space.sm, marginHorizontal: ob.s(4), fontFamily: Fonts.body, fontSize: ob.caption.size, lineHeight: ob.caption.line, color: t.inkMuted }}>{s.notificationsHint}</Text>
            {__DEV__ && notifications.on && <TextLink label="Send a test notification (dev)" onPress={sendTestNotification} style={{ alignSelf: 'flex-start', marginTop: ob.space.xs }} />}
            {/* Development only: each of Flittry's notifications, shown 5 seconds after the tap. Not translated (never in a release build). */}
            {__DEV__ && notifications.on && (
              <View style={{ marginTop: ob.space.md }}>
                <Text style={{ marginBottom: ob.space.xs, marginHorizontal: ob.s(4), fontFamily: Fonts.bodyBold, fontSize: ob.caption.size, color: t.inkMuted }}>Preview notifications (dev) · shows 5 s after the tap</Text>
                <Card>
                  {PREVIEW_NOTIFICATIONS.map((kind, i) => (
                    <Row key={kind} icon={PREVIEW_ICONS[kind]} label={PREVIEW_LABELS[kind]} divider={i > 0} onPress={() => previewNotification(kind)} />
                  ))}
                </Card>
              </View>
            )}
          </Section>

          <Section title={s.language}>
            <Card>
              <Row icon="globe" label={s.appLanguage} value={APP_LANGUAGES.find((l) => l.code === appLanguage)?.native} onPress={() => setSheet('appLanguage')} />
              <Row divider icon="character.bubble.fill" label={s.writingLanguages} value={names(a.languages.map((c) => tr.languageNames[c]))} onPress={() => setSheet('writing')} />
            </Card>
          </Section>

          <Section title={s.defaultMood}>
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: ob.space.md }}>
                {ONBOARDING_MOODS.map((m) => (
                  <MoodChoice
                    key={m}
                    mood={m}
                    selected={m === mood}
                    locked={m === 'sassy' && !a.adult}
                    onPress={() => {
                      if (m !== mood && !(m === 'sassy' && !a.adult)) track('mood_picked', { mood: m, where: 'settings' });
                      saveAndSync({ mood: m });
                    }}
                  />
                ))}
              </View>
            </Card>
            <Text style={{ marginTop: ob.space.sm, marginHorizontal: ob.s(4), fontFamily: Fonts.body, fontSize: ob.caption.size, lineHeight: ob.caption.line, color: t.inkMuted }}>{s.defaultMoodHint}</Text>
            <Text style={[caption(ob, t), { marginTop: ob.space.lg }]}>{s.spice}</Text>
            <Segmented
              disabled={!a.adult}
              options={s.spiceLevels}
              value={SPICE_LEVELS.indexOf(a.spice)}
              onChange={(i) => saveAndSync({ spice: SPICE_LEVELS[i] })}
            />
            {!a.adult && <Text style={{ marginTop: ob.space.sm, marginHorizontal: ob.s(4), fontFamily: Fonts.body, fontSize: ob.caption.size, lineHeight: ob.caption.line, color: t.inkMuted }}>{s.spiceLocked}</Text>}
          </Section>

          <Section title={s.about}>
            <Card>
              <View style={{ height: ob.s(52), flexDirection: 'row', alignItems: 'center', gap: ob.space.md }}>
                <IconTile icon="pencil" />
                <Text style={label(ob, t)}>{tr.name.label}</Text>
                <TextInput
                  value={name}
                  onChangeText={(text) => {
                    setName(text);
                    saveAndSync({ name: text.trim() });
                  }}
                  maxLength={NAME_MAX_LENGTH}
                  autoCorrect={false}
                  autoCapitalize="words"
                  returnKeyType="done"
                  placeholder={notSet}
                  placeholderTextColor={t.inkSoft}
                  selectionColor={t.violetDeep}
                  accessibilityLabel={tr.name.label}
                  style={{ flex: 1, height: '100%', fontFamily: Fonts.bodySemi, fontSize: ob.s(16), color: t.ink, textAlign: isRTL ? 'left' : 'right', letterSpacing: 0 }}
                />
              </View>
              <Row divider icon="person.fill" label={s.gender} value={a.gender ? tr.gender.options[a.gender] : notSet} onPress={() => setSheet('gender')} />
              <View style={{ minHeight: ob.s(64), paddingVertical: ob.space.sm, flexDirection: 'row', alignItems: 'center', gap: ob.space.md, borderTopWidth: 1, borderTopColor: t.divider }}>
                <IconTile icon="checkmark.shield.fill" />
                <View style={{ flex: 1 }}>
                  <Text style={label(ob, t)}>{tr.gender.adult}</Text>
                  <Text style={{ fontFamily: Fonts.body, fontSize: ob.caption.size, color: t.inkMuted }}>{tr.gender.unlocks(tr.moods.sassy)}</Text>
                </View>
                {/* The native switch (Liquid Glass on iOS 26+) is drawn off its frame: this box centers it in the row. */}
                <View style={{ height: ob.s(44), justifyContent: 'center', alignItems: 'flex-end' }}>
                  <Switch value={a.adult} onValueChange={toggleAdult} trackColor={{ true: t.violetDeep }} accessibilityLabel={tr.gender.adultA11y} />
                </View>
              </View>
              {/* The Flittry cards made from these answers (cast until the typed routes include it). */}
              <Row divider icon="rectangle.stack.fill" label={tr.cards.title} onPress={() => router.push('/cards' as Href)} />
            </Card>
          </Section>

          <Section title={s.style}>
            <View style={{ gap: ob.row.gap }}>
              {PAIRS.map((id) => (
                <Segmented key={id} options={tr.style.pairs[id]} value={picks[id]} onChange={(i) => saveAndSync({ style: picksToStyle({ ...picks, [id]: i as 0 | 1 }) })} />
              ))}
            </View>
          </Section>

          {/* Help: a problem or an idea, straight to Sentry User Feedback. */}
          <Section title={s.privacy}>
            <Card>
              {/* Apple 5.1.1(i): that Flittry uses AI, what is sent, and the switch to allow or stop it. */}
              <Row icon="sparkles" label={tr.aiConsent.settingsRow} value={aiConsentLabel} onPress={() => setSheet('ai')} />
              <Row icon="hand.raised.fill" label={s.privacyInfo} divider onPress={settingsActions.openPrivacyInfo} />
              {/* Crash reports (Sentry): technical details only, on by default, off at once. */}
              <View style={{ minHeight: ob.s(64), paddingVertical: ob.space.sm, flexDirection: 'row', alignItems: 'center', gap: ob.space.md, borderTopWidth: 1, borderTopColor: t.divider }}>
                <IconTile icon="ladybug.fill" />
                <View style={{ flex: 1 }}>
                  <Text style={label(ob, t)}>{s.dataSharing}</Text>
                  <Text style={{ fontFamily: Fonts.body, fontSize: ob.caption.size, color: t.inkMuted }}>{s.crashReportsHint}</Text>
                </View>
                {/* The native switch (Liquid Glass on iOS 26+) is drawn off its frame: this box centers it in the row. */}
                <View style={{ height: ob.s(44), justifyContent: 'center', alignItems: 'flex-end' }}>
                  <Switch value={crashReports} onValueChange={setCrashReports} trackColor={{ true: t.violetDeep }} accessibilityLabel={s.dataSharing} />
                </View>
              </View>
              {/* Usage data (PostHog): anonymous counts, no text, on by default, off at once. */}
              <View style={{ minHeight: ob.s(64), paddingVertical: ob.space.sm, flexDirection: 'row', alignItems: 'center', gap: ob.space.md, borderTopWidth: 1, borderTopColor: t.divider }}>
                <IconTile icon="chart.bar.fill" />
                <View style={{ flex: 1 }}>
                  <Text style={label(ob, t)}>{s.usageData}</Text>
                  <Text style={{ fontFamily: Fonts.body, fontSize: ob.caption.size, color: t.inkMuted }}>{s.usageDataHint}</Text>
                </View>
                <View style={{ height: ob.s(44), justifyContent: 'center', alignItems: 'flex-end' }}>
                  <Switch value={usageData} onValueChange={setUsageData} trackColor={{ true: t.violetDeep }} accessibilityLabel={s.usageData} />
                </View>
              </View>
              {/* Apple asks that deleting the account is easy to find: it lives in Profile. */}
              <Row icon="trash.fill" label={s.deleteAccount} divider danger onPress={() => router.push('/profile')} />
            </Card>
          </Section>

          <Section title={tr.report.help}>
            <Card>
              {/* The demo: the whole service, from turning the keyboard on to sending a reply. */}
              <Row icon="play.circle.fill" label={tr.demo.settingsRow} onPress={() => router.push('/demo')} />
              <Row icon="questionmark.circle.fill" label={s.helpCenter} divider external onPress={settingsActions.openHelpCenter} />
              <Row icon="envelope.fill" label={s.contactUs} divider external onPress={settingsActions.contactUs} />
              <Row icon="exclamationmark.bubble.fill" label={tr.report.reportProblem} divider onPress={() => setReport('problem')} />
              <Row icon="lightbulb.fill" label={tr.report.sendFeedback} divider onPress={() => setReport('idea')} />
            </Card>
          </Section>
          {report && <ReportSheet target={{ kind: report, screen: 'settings' }} visible onClose={() => setReport(null)} />}

          <Section title={s.aboutApp}>
            <Card>
              <Row icon="star.fill" label={s.rate} external onPress={settingsActions.rateApp} />
              <Row icon="square.and.arrow.up.fill" label={s.share} divider onPress={settingsActions.shareApp} />
              {/* The website's Follow Flittry page: the social accounts are added there (website/src/lib/site.ts). */}
              <Row icon="heart.fill" label={s.follow} divider external onPress={settingsActions.followUs} />
              <Row icon="doc.text.fill" label={s.terms} divider external onPress={settingsActions.openTerms} />
              <Row icon="lock.shield.fill" label={s.privacyPolicy} divider external onPress={settingsActions.openPrivacyPolicy} />
            </Card>
          </Section>

          <Text style={{ marginTop: ob.space.xxl, fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.inkSoft, textAlign: 'center' }}>
            {s.version(APP_VERSION)}
          </Text>
        </Animated.ScrollView>
      </TabSlide>

      <Sheet title={s.appLanguage} visible={sheet === 'appLanguage'} onClose={() => setSheet(null)}>
        {APP_LANGUAGES.map((l) => (
          <OptionRow key={l.code} label={l.native} selected={l.code === appLanguage} onPress={() => changeLanguage(l.code)} />
        ))}
      </Sheet>

      <Sheet
        title={s.writingLanguages}
        subtitle={limitHit ? s.languageLimit(MAX_LANGUAGES) : tr.languages.pickUpTo(MAX_LANGUAGES)}
        visible={sheet === 'writing'}
        onClose={() => {
          setSheet(null);
          setLimitHit(false);
        }}>
        <WritingLanguages picked={a.languages} appLanguage={appLanguage} onToggle={toggleWriting} />
      </Sheet>

      <AiConsentSettingsSheet visible={sheet === 'ai'} onClose={() => setSheet(null)} />

      <Sheet title={s.gender} visible={sheet === 'gender'} onClose={() => setSheet(null)}>
        {GENDERS.map((g) => (
          <OptionRow key={g} label={tr.gender.options[g]} selected={a.gender === g} onPress={() => saveAndSync({ gender: g })} />
        ))}
      </Sheet>
    </View>
  );
}

/** Who's using Flittry: photo (or their mood's mascot), name, email. Opens Profile. */
function AccountCard() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const a = useAnswers();
  const account = useAccount();
  const s = tr.settings;
  const size = ob.s(54);
  const name = a.name || account.name || (account.signedIn ? tr.profile.noName : s.guestName);
  const subtitle = account.signedIn ? (account.email ?? s.account) : s.guestSubtitle;
  return (
    <Section title={s.account}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${subtitle}`} onPress={() => router.push('/profile')}>
        {({ pressed }) => (
          <GlassCard radius={ob.s(20)} style={{ flexDirection: 'row', alignItems: 'center', gap: ob.space.md, padding: ob.s(14), opacity: pressed ? 0.7 : 1 }}>
            <Avatar size={size} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(17), color: t.ink }}>
                {name}
              </Text>
              <Text numberOfLines={1} style={{ marginTop: ob.s(2), fontFamily: Fonts.bodySemi, fontSize: ob.caption.size + 1, color: account.signedIn ? t.inkMuted : t.accent }}>
                {subtitle}
              </Text>
            </View>
            <SymbolView name={isRTL ? 'chevron.left' : 'chevron.right'} size={ob.s(12)} weight="semibold" tintColor={t.inkSoft} />
          </GlassCard>
        )}
      </Pressable>
    </Section>
  );
}

/** Development-only notification previews: readable names and icons (never in a release build, so not translated). */
const PREVIEW_LABELS: Record<PreviewNotification, string> = {
  trialReminder: 'Trial ends in 2 days',
  keyboardSetup1: 'Keyboard not set up (day 1)',
  keyboardSetup2: 'Keyboard not set up (day 3)',
  comeback: 'Comeback (10 days away)',
  weekly: 'Weekly note (next line)',
  billingIssue: 'Payment didn’t go through',
  plusEnding: 'Plus ends in 2 days',
};
const PREVIEW_ICONS: Record<PreviewNotification, SFSymbol> = {
  trialReminder: 'clock.fill',
  keyboardSetup1: 'keyboard.fill',
  keyboardSetup2: 'keyboard.fill',
  comeback: 'bubble.left.fill',
  weekly: 'sun.max.fill',
  billingIssue: 'creditcard.fill',
  plusEnding: 'hourglass',
};

/** Flittry Plus: the plan and Upgrade, then Restore purchases (an Apple requirement) and Manage subscription. */
export function PlusSection() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const s = tr.settings;
  const tile = ob.s(40);
  const { plus } = usePlan();
  return (
    <Section title={s.plus}>
      <Card>
        <Pressable accessibilityRole="button" accessibilityLabel={plus ? `${s.plusActive}. ${s.manageSubscription}` : `${s.plus}: ${s.plusFree}. ${s.plusCta}`} onPress={settingsActions.openPlus}>
          {({ pressed }) => (
            <View style={{ minHeight: ob.s(72), paddingVertical: ob.space.sm, flexDirection: 'row', alignItems: 'center', gap: ob.space.md, opacity: pressed ? 0.7 : 1 }}>
              <View style={{ width: tile, height: tile, borderRadius: ob.s(12), alignItems: 'center', justifyContent: 'center', backgroundImage: t.primaryGradient, backgroundColor: t.violetDeep }}>
                <SymbolView name="crown.fill" size={ob.s(19)} tintColor={t.onPrimary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={label(ob, t)}>
                  {plus ? s.plusActive : s.plusFree}
                </Text>
                <Text numberOfLines={2} style={{ marginTop: ob.s(2), fontFamily: Fonts.body, fontSize: ob.caption.size, lineHeight: ob.caption.line, color: t.inkMuted }}>
                  {plus ? s.plusActivePitch : s.plusPitch}
                </Text>
              </View>
              {/* Upgrade for a free user; a subscriber's tap opens the subscription page. */}
              {!plus && (
                <View style={{ paddingVertical: ob.s(7), paddingHorizontal: ob.s(14), borderRadius: 999, backgroundImage: t.primaryGradient, backgroundColor: t.violetDeep }}>
                  <Text numberOfLines={1} style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(14), color: t.onPrimary }}>
                    {s.plusCta}
                  </Text>
                </View>
              )}
            </View>
          )}
        </Pressable>
        <Row icon="arrow.clockwise" label={s.restorePurchases} divider onPress={settingsActions.restorePurchases} />
        <Row icon="creditcard.fill" label={s.manageSubscription} divider external onPress={settingsActions.manageSubscription} />
      </Card>
    </Section>
  );
}

/**
 * Chat Memory (Plus), its own section right under Keyboard: the switch, what it does, how many
 * conversations are remembered, and "Forget my conversations" while it's on.
 * Turning it on shows what it remembers, where it stays and how to stop it, first (the user agrees
 * there: their conversations go to the AI with each request). A free user's tap opens the paywall.
 */
function ChatMemorySection() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const s = tr.settings;
  const { plus, known } = usePlan();
  const memory = useChatMemory();
  const [intro, setIntro] = useState(false);
  // Plus ended: shown off (the keyboard has already forgotten the conversations).
  const locked = known && !plus;
  const on = memory.on && !locked;
  // How many conversations are remembered (the keyboard's and the Write sheet's), read again when
  // Settings opens, when the app comes back and after a change. Never what they say.
  const [count, setCount] = useState(0);
  // `clearedAt` in the deps: forgetting runs it again (useFocusEffect reruns when it changes).
  const recount = useCallback(() => setCount(on && memory.clearedAt >= 0 ? loadChats().length : 0), [on, memory.clearedAt]);
  useFocusEffect(recount);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state === 'active' && recount());
    return () => sub.remove();
  }, [recount]);
  const toggle = (next: boolean) => {
    if (locked) {
      router.push({ pathname: '/paywall', params: { from: 'settings' } } as Href);
      return;
    }
    if (next) setIntro(true);
    else setChatMemory(false);
  };
  const forget = () =>
    Alert.alert(s.chatMemoryForgetTitle, s.chatMemoryForgetBody, [
      { text: tr.inbox.cancel, style: 'cancel' },
      {
        text: s.chatMemoryForgetConfirm,
        style: 'destructive',
        onPress: () => {
          forgetChatMemory();
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        },
      },
    ]);
  return (
    <Section title={s.chatMemory}>
      <Card>
        <View style={{ minHeight: ob.s(64), paddingVertical: ob.space.sm, flexDirection: 'row', alignItems: 'center', gap: ob.space.md }}>
          <IconTile icon="bubble.left.and.text.bubble.right.fill" />
          <View style={{ flex: 1 }}>
            <Text style={label(ob, t)}>{s.chatMemory}</Text>
            <Text style={{ fontFamily: Fonts.body, fontSize: ob.caption.size, color: t.inkMuted }}>{locked ? s.chatMemoryLockedHint : s.chatMemoryHint}</Text>
            {on && (
              <Text style={{ marginTop: ob.s(3), fontFamily: Fonts.bodyBold, fontSize: ob.caption.size, color: t.accent }}>
                {`🧠 ${s.chatMemoryCount(count)}`}
              </Text>
            )}
          </View>
          <View style={{ height: ob.s(44), justifyContent: 'center', alignItems: 'flex-end' }}>
            {locked ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`${s.chatMemory}. ${s.plusCta}`} hitSlop={8} onPress={() => toggle(true)}>
                <SymbolView name="lock.fill" size={ob.s(16)} tintColor={t.inkSoft} />
              </Pressable>
            ) : (
              <Switch value={on} onValueChange={toggle} trackColor={{ true: t.violetDeep }} accessibilityLabel={s.chatMemory} />
            )}
          </View>
        </View>
        <Row icon="play.circle.fill" label={s.chatMemoryHowItWorks} divider onPress={() => router.push('/chat-memory' as Href)} />
        {on && <Row icon="eraser.fill" label={s.chatMemoryForget} divider onPress={forget} />}
      </Card>
      <Text style={{ marginTop: ob.space.sm, marginHorizontal: ob.s(4), fontFamily: Fonts.body, fontSize: ob.caption.size, lineHeight: ob.caption.line, color: t.inkMuted }}>{s.chatMemoryAbout}</Text>
      <Sheet title={s.chatMemoryIntro.title} subtitle={s.chatMemoryIntro.lead} visible={intro} onClose={() => setIntro(false)}>
        {s.chatMemoryIntro.points.map((point, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: ob.space.md, alignItems: 'flex-start' }}>
            <IconTile icon={(['brain.head.profile', 'sparkles', 'iphone', 'clock.arrow.circlepath'] as const)[i] ?? 'sparkles'} />
            <Text style={{ flex: 1, fontFamily: Fonts.body, fontSize: ob.s(16), lineHeight: ob.s(22), color: t.ink }}>{point}</Text>
          </View>
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setChatMemory(true);
            setIntro(false);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          }}
          style={({ pressed }) => ({ marginTop: ob.space.lg, minHeight: ob.s(54), borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: ob.space.lg, backgroundImage: t.primaryGradient, backgroundColor: t.violetDeep, opacity: pressed ? 0.8 : 1 })}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(17), color: t.onPrimary }}>
            {s.chatMemoryIntro.turnOn}
          </Text>
        </Pressable>
        <TextLink label={s.chatMemoryIntro.notNow} onPress={() => setIntro(false)} />
      </Sheet>
    </Section>
  );
}

/** A violet symbol on a soft violet tile (red for `danger`), quiet like the rest of Flittry. */
export function IconTile({ icon, danger }: { icon: SFSymbol; danger?: boolean }) {
  const ob = useOB();
  const t = useTheme();
  const size = ob.s(30);
  const color = danger ? t.danger : t.accent;
  return (
    <View style={{ width: size, height: size, borderRadius: ob.s(8), borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', backgroundColor: `${color}1F` }}>
      <SymbolView name={icon} size={ob.s(15)} weight="semibold" tintColor={color} />
    </View>
  );
}

type OB = ReturnType<typeof useOB>;
type Theme = ReturnType<typeof useTheme>;

const label = (ob: OB, t: Theme) => ({ fontFamily: Fonts.bodyBold, fontSize: ob.s(16), color: t.ink });
const caption = (ob: OB, t: Theme) => ({ marginBottom: ob.space.sm, marginHorizontal: ob.s(4), fontFamily: Fonts.bodyBold, fontSize: ob.caption.size + 1, color: t.inkMuted });

export function Section({ title, children }: { title: string; children: ReactNode }) {
  const t = useTheme();
  const ob = useOB();
  return (
    <View style={{ marginTop: ob.space.lg }}>
      <Text accessibilityRole="header" style={caption(ob, t)}>
        {title}
      </Text>
      {children}
    </View>
  );
}

export function Card({ children }: { children: ReactNode }) {
  const ob = useOB();
  return (
    <GlassCard radius={ob.s(20)} style={{ paddingHorizontal: ob.s(16) }}>
      {children}
    </GlassCard>
  );
}

/**
 * A row that opens something: name on one side, the current value and a chevron on the other.
 * `external`: leaves the app (a web page, the App Store, mail), so an ↗ instead of the chevron.
 * `danger`: red, for Delete account.
 */
export function Row({
  label: text,
  value,
  divider,
  external,
  danger,
  icon,
  onPress,
}: {
  label: string;
  value?: string;
  divider?: boolean;
  external?: boolean;
  danger?: boolean;
  /** An SF Symbol on a small soft tile, iOS Settings style (red for `danger`). */
  icon?: SFSymbol;
  onPress: () => void;
}) {
  const t = useTheme();
  const ob = useOB();
  return (
    <Pressable
      accessibilityRole={external ? 'link' : 'button'}
      accessibilityLabel={value ? `${text}: ${value}` : text}
      onPress={onPress}
      style={({ pressed }) => ({ height: ob.s(52), flexDirection: 'row', alignItems: 'center', gap: ob.space.md, opacity: pressed ? 0.6 : 1, borderTopWidth: divider ? 1 : 0, borderTopColor: t.divider })}>
      {icon && <IconTile icon={icon} danger={danger} />}
      {/* With a value, the label keeps to its share so the value shows; without one, it takes the
          whole row and shrinks a little before it would cut ("See how the Flittry keyboard works"). */}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit={!value}
        minimumFontScale={0.8}
        style={[label(ob, t), value ? { flexShrink: 0, maxWidth: icon ? '55%' : '62%' } : { flex: 1 }, danger && { color: t.danger }]}>
        {text}
      </Text>
      {value ? (
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: Fonts.bodySemi, fontSize: ob.caption.size + 1, color: t.inkMuted, textAlign: 'right' }}>
          {value}
        </Text>
      ) : null}
      {external ? (
        <SymbolView name={isRTL ? 'arrow.up.left' : 'arrow.up.right'} size={ob.s(12)} weight="semibold" tintColor={t.inkSoft} />
      ) : (
        <SymbolView name={isRTL ? 'chevron.left' : 'chevron.right'} size={ob.s(12)} weight="semibold" tintColor={t.inkSoft} />
      )}
    </Pressable>
  );
}

/**
 * The Flittry keyboard's status and the next step (add it, then allow Full Access). The row opens
 * Flittry's page in iOS Settings; read again on each return. Hidden when this build can't tell.
 */
function KeyboardSection() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const status = useKeyboardStatus();
  if (!status.known) return null;
  const s = tr.settings;
  const k = tr.home.keyboard;
  const step = !status.added ? 'notAdded' : status.fullAccess ? 'ready' : 'noFullAccess';
  const hint = step === 'notAdded' ? k.addBody : step === 'noFullAccess' ? k.accessBody : k.readyBody;
  return (
    <Section title={s.keyboard}>
      <Card>
        <Row icon="keyboard.fill" label={s.keyboardLabel} value={s.keyboardStates[step]} onPress={() => Linking.openSettings().catch(() => {})} />
      </Card>
      <Text style={{ marginTop: ob.space.sm, marginHorizontal: ob.s(4), fontFamily: Fonts.body, fontSize: ob.caption.size, lineHeight: ob.caption.line, color: t.inkMuted }}>{hint}</Text>
    </Section>
  );
}

function MoodChoice({ mood, selected, locked, onPress }: { mood: MoodId; selected: boolean; locked: boolean; onPress: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const size = ob.s(46);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={tr.moods[mood]}
      accessibilityState={{ selected, disabled: locked }}
      disabled={locked}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={{ flex: 1, alignItems: 'center', gap: ob.space.xs }}>
      <View style={{ width: size + ob.s(10), height: size + ob.s(10), alignItems: 'center', justifyContent: 'center', borderRadius: 999, borderWidth: 2, borderColor: selected ? t.accent : 'transparent' }}>
        <Mascot mood={mood} set="hero" size={size} glow={false} gray={locked} />
        {locked && (
          <View style={{ position: 'absolute', right: 0, bottom: 0, width: ob.s(20), height: ob.s(20), borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surfaceRaised }}>
            <SymbolView name="lock.fill" size={ob.s(11)} tintColor={t.inkMuted} />
          </View>
        )}
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: selected ? Fonts.bodyBold : Fonts.bodySemi, fontSize: ob.caption.size, color: selected ? t.accent : t.inkMuted }}>
        {tr.moods[mood]}
      </Text>
    </Pressable>
  );
}

/** Lowercase, without accents: "Español" and "espanol" match. */
const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Settings → Writing languages: a search field (own name, English name, name in the app language;
 * accents ignored), then the languages, the picked ones first. Same search as onboarding.
 */
function WritingLanguages({ picked, appLanguage, onToggle }: { picked: string[]; appLanguage: string; onToggle: (code: string) => void }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const [query, setQuery] = useState('');
  // The order is fixed when the sheet opens (picked first), so rows don't jump while toggling.
  const [order] = useState(() => [...LANGUAGES.filter((l) => picked.includes(l.code)), ...LANGUAGES.filter((l) => !picked.includes(l.code))]);
  const q = fold(query.trim());
  const list = q ? order.filter((l) => [l.native, l.english, tr.languageNames[l.code] ?? '', l.code].some((name) => fold(name).includes(q))) : order;
  return (
    <>
      <View
        style={{
          height: ob.row.compact,
          borderRadius: ob.row.radius,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: ob.row.padding,
          gap: ob.space.md,
          backgroundColor: t.row,
          borderWidth: 1.2,
          borderColor: t.rowBorder,
          boxShadow: t.rowShadow,
        }}>
        <SymbolView name="magnifyingglass" size={ob.s(17)} tintColor={t.inkSoft} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={tr.languages.search}
          placeholderTextColor={t.inkMuted}
          autoCorrect={false}
          clearButtonMode="while-editing"
          returnKeyType="search"
          accessibilityLabel={tr.languages.search}
          style={{ flex: 1, height: '100%', fontFamily: Fonts.body, fontSize: ob.row.label - 1, color: t.ink, textAlign: INPUT_ALIGN, letterSpacing: 0 }}
        />
      </View>
      {list.map((l) => (
        <OptionRow key={l.code} label={l.code === appLanguage ? l.native : `${l.native} · ${tr.languageNames[l.code]}`} selected={picked.includes(l.code)} onPress={() => onToggle(l.code)} />
      ))}
      {list.length === 0 && (
        <Text style={{ marginTop: ob.space.lg, fontFamily: Fonts.body, fontSize: ob.subtitle.size, color: t.inkMuted, textAlign: 'center' }}>{tr.languages.noMatch(query.trim())}</Text>
      )}
    </>
  );
}

function Sheet({ title, subtitle, visible, onClose, children }: { title: string; subtitle?: string; visible: boolean; onClose: () => void; children: ReactNode }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: t.surfacePage, paddingTop: ob.space.lg, paddingHorizontal: ob.gutter }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.space.md }}>
          <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, fontFamily: Fonts.displayBold, fontSize: ob.s(24), color: t.ink }}>
            {title}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={tr.common.close} hitSlop={12} onPress={onClose} style={{ width: ob.s(36), height: ob.s(36), borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: t.row }}>
            <SymbolView name="xmark" size={ob.s(15)} tintColor={t.ink} weight="bold" />
          </Pressable>
        </View>
        {subtitle && <Text style={{ marginTop: ob.space.xs, fontFamily: Fonts.body, fontSize: ob.caption.size + 1, lineHeight: ob.caption.line + 1, color: t.inkMuted }}>{subtitle}</Text>}
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{ flex: 1, marginTop: ob.space.md }} contentContainerStyle={{ gap: ob.row.gap, paddingBottom: ob.space.xxl }}>
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}
