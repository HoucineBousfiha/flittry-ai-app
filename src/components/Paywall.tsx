import * as Haptics from 'expo-haptics';
import { GlassView } from 'expo-glass-effect';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { HomeScreen } from '@/components/HomeScreen';
import { PrimaryButton, TextLink } from '@/components/onboarding/Buttons';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { PlusSuccess } from '@/components/PlusSuccess';
import { BillingLine } from '@/components/onboarding/BillingLine';
import { GlassCard, Radio } from '@/components/onboarding/Surfaces';
import { LIQUID_GLASS, useOB } from '@/components/onboarding/tokens';
import { Title } from '@/components/onboarding/Typography';
import { isArabicLaunch, useT } from '@/i18n';
import { queueSaveOffer } from '@/lib/auth';
import { finishOnboarding } from '@/lib/backend';
import { openWebPage } from '@/lib/links';
import { markUri, paywallBgUri, successArtUri, successBgUri } from '@/lib/imagekit';
import { Fonts, useTheme } from '@/theme';
import { paywallPrices, purchase, refreshPlan, restore, usePlan, type PlanId } from '@/lib/purchases';
import { track, type PaywallFrom } from '@/lib/analytics';
import { Text } from '@/components/AppText';

/** Where the art's clouds end, as a share of the image height. */
const ART_END = 0.36;
/** The art is drawn this much higher (points), to give the content more room. */
const ART_SHIFT = 34;
const ART_RATIO = 1847 / 851;

type Plan = PlanId;

/**
 * The paywall: Flittry Plus, Yearly (7-day free trial) or Weekly, bought through RevenueCat with the
 * store's own (localized) prices. The last onboarding screen (Home waits underneath; X or a purchase
 * slides it away to Home), and `inApp` from inside the app (Settings, a locked tool, the keyboard):
 * a full-screen sheet that closes back to where the user was.
 */
export type { PaywallFrom } from '@/lib/analytics';

export function Paywall({ inApp = false, from }: { inApp?: boolean; from?: PaywallFrom }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  /** Free tier vs Plus (product recap): a string is shown as is, true is a check, false a cross. */
  const compare: { label: string; free: string | boolean; plus: string | boolean }[] = [
    // What Plus adds (Houcine, 2026-11-15): all 5 moods stay free (Sassy 18+ only), shown last.
    { label: tr.paywall.replies, free: tr.paywall.threeADay, plus: tr.paywall.unlimited },
    { label: tr.paywall.translate, free: false, plus: true },
    { label: tr.paywall.rewrite, free: false, plus: true },
    { label: tr.paywall.create, free: false, plus: true },
    { label: tr.paywall.chatMemory, free: false, plus: true },
    { label: tr.paywall.moods, free: true, plus: true },
  ];
  const [plan, setPlan] = useState<Plan>('yearly');
  const { packages } = usePlan();
  const prices = paywallPrices(packages);
  /** A purchase or restore is running: the buttons wait. */
  const [busy, setBusy] = useState(false);
  /** Bought: "Subscription activated" shows over the paywall; its Continue closes it. */
  const [activated, setActivated] = useState(false);
  /** Where the paywall was opened, for analytics: the end of onboarding, or a place in the app. */
  const source: PaywallFrom = inApp ? (from ?? 'other') : 'onboarding';
  useEffect(() => {
    track('paywall_viewed', { from: source });
    // Once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Fetch the success screen's art now, so it shows at once after a purchase.
  useEffect(() => {
    Image.prefetch([successBgUri(), successArtUri('medal', 600), successArtUri('crown', 400), successArtUri('check', 240)]).catch(() => {});
  }, []);
  // The plans (and their prices) load once RevenueCat is set up; ask again if they aren't there yet.
  useEffect(() => {
    if (!packages.yearly || !packages.weekly) refreshPlan();
  }, [packages.yearly, packages.weekly]);
  const Surface = LIQUID_GLASS ? GlassView : View;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const artEnd = width * ART_RATIO * ART_END - insets.top - ob.s(ART_SHIFT);
  const colW = ob.s(76);

  // X: the paywall drops quickly off the bottom of the screen, then the route changes (no animation).
  const { height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const slide = useSharedValue(0);
  const slideStyle = useAnimatedStyle(() => ({ transform: [{ translateY: slide.value }] }));
  const goHome = () => {
    // Opened straight from the keyboard (`flittryaiapp://paywall`) there's nothing behind it: Home.
    if (inApp) return router.canGoBack() ? router.back() : router.replace('/home');
    track('onboarding_completed');
    finishOnboarding();
    // Home then offers, once, to sign in and save the account.
    queueSaveOffer();
    router.replace('/home');
  };
  const close = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (!activated) track('paywall_closed', { from: source, plan });
    if (reduceMotion || inApp) return goHome();
    slide.set(
      withTiming(height, { duration: 240, easing: Easing.in(Easing.cubic) }, (done) => {
        'worklet';
        if (done) scheduleOnRN(goHome);
      }),
    );
  };
  // The button stays plain; the billed amount right above it is the clearest price (3.1.2(c)).
  const cta = busy ? tr.paywall.processing : tr.common.continue;

  const buy = async () => {
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setBusy(true);
    track('purchase_started', { plan });
    const result = await purchase(plan);
    setBusy(false);
    if (result === 'done') track('purchase_completed', { plan, trial: plan === 'yearly' });
    else if (result === 'cancelled') track('purchase_cancelled', { plan });
    else track('purchase_failed', { plan, reason: result });
    if (result === 'done') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setActivated(true);
    } else if (result === 'failed') {
      Alert.alert(tr.paywall.failedTitle, tr.paywall.failedBody);
    } else if (result === 'unavailable') {
      Alert.alert(tr.paywall.failedTitle, tr.paywall.unavailableBody);
    }
    // Cancelled: the user closed the store sheet; nothing to say.
  };

  const restorePurchases = async () => {
    if (busy) return;
    setBusy(true);
    const result = await restore();
    setBusy(false);
    track('restore_done', { result });
    if (result === 'restored') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setActivated(true);
    } else if (result === 'nothing') {
      Alert.alert(tr.paywall.nothingTitle, tr.paywall.nothingBody);
    } else {
      Alert.alert(tr.paywall.failedTitle, tr.paywall.unavailableBody);
    }
  };

  const choose = (p: Plan) => {
    if (p !== plan) {
      Haptics.selectionAsync().catch(() => {});
      track('plan_selected', { plan: p });
    }
    setPlan(p);
  };

  const card = (p: Plan, title: string, sub: string, price: string, per: string, save?: string) => {
    const on = plan === p;
    return (
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        onPress={() => choose(p)}
        style={{
          height: ob.s(64),
          paddingHorizontal: ob.s(16),
          flexDirection: 'row',
          alignItems: 'center',
          gap: ob.s(12),
          borderRadius: ob.s(20),
          backgroundColor: t.row,
          borderWidth: 2, // same when selected, so nothing shifts
          borderColor: on ? t.rowSelectedBorder : t.rowBorder,
          boxShadow: on ? '0 6px 18px rgba(122,77,240,0.22)' : t.rowShadow,
        }}>
        <View style={{ width: ob.s(28), height: ob.s(28), alignItems: 'center', justifyContent: 'center' }}>
          {on ? <Image source={{ uri: markUri('check-badge') }} style={{ width: ob.s(28), height: ob.s(28) }} contentFit="contain" cachePolicy="memory-disk" /> : <Radio size={ob.s(24)} />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(21), lineHeight: ob.s(26), color: t.ink }}>{title}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(7) }}>
            <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(15), lineHeight: ob.s(20), color: t.inkMuted }}>{sub}</Text>
            {save && (
              <View style={{ paddingHorizontal: ob.s(8), height: ob.s(21), justifyContent: 'center', borderRadius: 999, backgroundColor: `${t.accent}24` }}>
                <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(12.5), color: t.accent }}>{save}</Text>
              </View>
            )}
          </View>
        </View>
        {/* Price with its period under it */}
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(25), lineHeight: ob.s(isArabicLaunch ? 38 : 29), color: t.ink }}>{price}</Text>
          <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(15.5), lineHeight: ob.s(20), color: t.inkMuted }}>{per}</Text>
        </View>
        {p === 'yearly' && (
          <View style={{ position: 'absolute', right: ob.s(14), top: -ob.s(isArabicLaunch ? 18 : 13), height: ob.s(26), paddingHorizontal: ob.s(11), flexDirection: 'row', alignItems: 'center', gap: ob.s(4), borderRadius: 999, backgroundImage: t.primaryGradient }}>
            <SymbolView name="sparkles" size={ob.s(12)} tintColor={t.onPrimary} />
            <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(13), color: t.onPrimary }}>{tr.paywall.trialBadge}</Text>
          </View>
        )}
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      {/* Home waits underneath, so it is there as the paywall slides away (onboarding only) */}
      {!inApp && (
        <View style={StyleSheet.absoluteFill}>
          <HomeScreen />
        </View>
      )}
      <Animated.View style={[{ flex: 1 }, slideStyle]}>
        <OnboardingPage
          header={false}
          backdrop={<PaywallArt />}
          // The content starts where the art's clouds end; small phones scroll.
          contentStyle={{ justifyContent: 'flex-end', paddingTop: artEnd, paddingBottom: ob.s(22) }}
          primary={{ label: cta }}
          linkSlot={0}
          footer={
            // Slightly into the bottom margin, so the whole block sits lower.
            <View style={{ marginBottom: -ob.s(8) }}>
              {/* What will be charged, for the plan picked: the billed amount first (App Store 3.1.2(c)). */}
              <View style={{ marginBottom: ob.s(8) }}>
                <BillingLine plan={plan} compact />
              </View>
              <PrimaryButton label={cta} onPress={buy} locked={busy} />
              <Text style={{ marginTop: ob.s(10), minHeight: ob.s(36), fontFamily: Fonts.body, fontSize: ob.s(12.5), lineHeight: ob.s(17), color: t.inkMuted, textAlign: 'center' }}>
                {/* How to cancel; the price and the renewal are in the line above the button. */}
                {plan === 'yearly' ? tr.paywall.yearlyTerms : tr.paywall.weeklyTerms}
              </Text>
              {/* Legal links, on one line: the website's pages in the app language. */}
              <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: ob.s(8), marginTop: 0, marginBottom: ob.s(10) }}>
                <TextLink label={tr.paywall.terms} onPress={() => openWebPage('terms')} underline size={ob.s(14.5)} style={{ paddingHorizontal: 0, paddingVertical: 0 }} />
                <Text style={{ color: t.inkMuted }}>·</Text>
                <TextLink label={tr.paywall.privacy} onPress={() => openWebPage('privacy')} underline size={ob.s(14.5)} style={{ paddingHorizontal: 0, paddingVertical: 0 }} />
              </View>
            </View>
          }>
          {/* Close (top left, glass like the back button) */}
          <Surface
            {...(LIQUID_GLASS ? { isInteractive: true } : {})}
            style={[
              { position: 'absolute', top: ob.space.xs, left: ob.gutter, width: ob.s(38), height: ob.s(38), borderRadius: ob.s(19) },
              LIQUID_GLASS ? null : { backgroundColor: t.glass, borderWidth: 1.5, borderColor: t.glassBorder },
            ]}>
            <Pressable accessibilityRole="button" accessibilityLabel={tr.common.close} hitSlop={8} onPress={close} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <SymbolView name="xmark" size={ob.s(15)} weight="semibold" tintColor={t.ink} />
            </Pressable>
          </Surface>

          {/* Restore (top right, same glass as Close): an App Store requirement. */}
          <Surface
            {...(LIQUID_GLASS ? { isInteractive: true } : {})}
            style={[
              { position: 'absolute', top: ob.space.xs, right: ob.gutter, height: ob.s(38), borderRadius: ob.s(19) },
              LIQUID_GLASS ? null : { backgroundColor: t.glass, borderWidth: 1.5, borderColor: t.glassBorder },
            ]}>
            <Pressable accessibilityRole="button" accessibilityLabel={tr.paywall.restoreA11y} accessibilityState={{ disabled: busy }} disabled={busy} hitSlop={8} onPress={restorePurchases} style={{ flex: 1, paddingHorizontal: ob.s(16), alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15), color: t.ink }}>{tr.paywall.restore}</Text>
            </Pressable>
          </Surface>

          <Title hero>{tr.paywall.title}</Title>

          {/* Free vs Plus */}
          <GlassCard radius={ob.s(20)} style={{ marginTop: ob.s(12), paddingLeft: ob.s(14), overflow: 'hidden' }}>
            {/* The Plus column, highlighted */}
            <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: colW, backgroundColor: `${t.accent}1F` }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', height: ob.s(28) }}>
              <View style={{ flex: 1 }} />
              <Text style={{ width: colW, textAlign: 'center', fontFamily: Fonts.bodyBold, fontSize: ob.s(14), color: t.inkMuted }}>{tr.paywall.free}</Text>
              <Text style={{ width: colW, textAlign: 'center', fontFamily: Fonts.displayBold, fontSize: ob.s(16), color: t.accent }}>{tr.paywall.plus}</Text>
            </View>
            {compare.map((row) => (
              <View key={row.label} style={{ flexDirection: 'row', alignItems: 'center', height: ob.s(25), borderTopWidth: 1, borderTopColor: t.divider }}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, fontFamily: Fonts.bodySemi, fontSize: ob.s(14.5), color: t.ink }}>{row.label}</Text>
                {[row.free, row.plus].map((value, c) => (
                  <View key={c} style={{ width: colW, alignItems: 'center' }}>
                    {typeof value === 'string' ? (
                      <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(14), color: c ? t.accent : t.inkMuted }}>{value}</Text>
                    ) : value ? (
                      <SymbolView name="checkmark" size={ob.s(15)} weight="bold" tintColor={t.accent} />
                    ) : (
                      <SymbolView name="xmark" size={ob.s(12)} weight="bold" tintColor={t.inkMuted} />
                    )}
                  </View>
                ))}
              </View>
            ))}
          </GlassCard>

          <View style={{ marginTop: ob.s(20), gap: ob.s(12) }}>
            {card('yearly', tr.paywall.yearly, tr.paywall.perMonth(prices.yearlyPerMonth), prices.yearly, tr.paywall.perYear, prices.saving ? tr.paywall.save(prices.saving) : undefined)}
            {card('weekly', tr.paywall.weekly, tr.paywall.billedWeekly, prices.weekly, tr.paywall.perWeek)}
          </View>
        </OnboardingPage>
        {activated && <PlusSuccess onContinue={close} />}
      </Animated.View>
    </View>
  );
}

/** The art behind the paywall. In dark mode its empty lower part fades into the page color so the text stays readable. */
function PaywallArt() {
  const t = useTheme();
  const ob = useOB();
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      <Image source={{ uri: paywallBgUri() }} style={[StyleSheet.absoluteFill, { top: -ob.s(ART_SHIFT) }]} contentFit="cover" contentPosition="top" cachePolicy="memory-disk" />
      {t.scheme === 'dark' && <View style={[StyleSheet.absoluteFill, { backgroundImage: `linear-gradient(180deg, ${t.surfacePage}00 26%, ${t.surfacePage}D9 37%, ${t.surfacePage} 100%)` }]} />}
    </View>
  );
}
