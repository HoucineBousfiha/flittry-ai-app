import * as Haptics from 'expo-haptics';
import { GlassView } from 'expo-glass-effect';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { HomeScreen } from '@/components/HomeScreen';
import { PrimaryButton, TextLink } from '@/components/onboarding/Buttons';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { GlassCard, Radio } from '@/components/onboarding/Surfaces';
import { LIQUID_GLASS, useOB } from '@/components/onboarding/tokens';
import { Title } from '@/components/onboarding/Typography';
import { isArabicLaunch, useT } from '@/i18n';
import { queueSaveOffer } from '@/lib/auth';
import { finishOnboarding } from '@/lib/backend';
import { openWebPage } from '@/lib/links';
import { markUri, paywallBgUri } from '@/lib/imagekit';
import { Fonts, useTheme } from '@/theme';

/** Where the art's clouds end, as a share of the image height. */
const ART_END = 0.36;
/** The art is drawn this much higher (points), to give the content more room. */
const ART_SHIFT = 34;
const ART_RATIO = 1847 / 851;

type Plan = 'yearly' | 'weekly';

/** Placeholder prices until RevenueCat gives the real, localized ones (M8). */
const YEARLY_PRICE = 29.99;
const WEEKLY_PRICE = 1.99;
const money = (n: number) => `$${n.toFixed(2)}`;
/** Per-month price of the yearly plan, rounded down to the cent. */
const YEARLY_PER_MONTH = money(Math.floor((YEARLY_PRICE / 12) * 100) / 100);
/** How much the yearly plan saves against paying weekly for a full year. */
const YEARLY_SAVING = Math.floor((1 - YEARLY_PRICE / (WEEKLY_PRICE * 52)) * 100);

/**
 * Screen 24 — Paywall. Static for now: purchases, restore and closing to the app come with
 * RevenueCat (M8).
 */
export default function Paywall() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  /** Free tier vs Plus (product recap): a string is shown as is, true is a check, false a cross. */
  const compare: { label: string; free: string | boolean; plus: string | boolean }[] = [
    { label: tr.paywall.moods, free: '3', plus: tr.paywall.allFive },
    { label: tr.paywall.replies, free: tr.paywall.threeADay, plus: tr.paywall.unlimited },
    { label: tr.paywall.sassy(tr.moods.sassy), free: false, plus: true },
    { label: tr.paywall.rewrite, free: false, plus: true },
    { label: tr.paywall.create, free: false, plus: true },
  ];
  const [plan, setPlan] = useState<Plan>('yearly');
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
    finishOnboarding();
    // Home then offers, once, to sign in and save the account.
    queueSaveOffer();
    router.replace('/home');
  };
  const close = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (reduceMotion) return goHome();
    slide.set(
      withTiming(height, { duration: 240, easing: Easing.in(Easing.cubic) }, (done) => {
        'worklet';
        if (done) scheduleOnRN(goHome);
      }),
    );
  };
  const cta = plan === 'yearly' ? tr.paywall.startTrial : tr.common.continue;

  const choose = (p: Plan) => {
    if (p !== plan) Haptics.selectionAsync().catch(() => {});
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
          height: ob.s(72),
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
      {/* Home waits underneath, so it is there as the paywall slides away */}
      <View style={StyleSheet.absoluteFill}>
        <HomeScreen />
      </View>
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
              <PrimaryButton label={cta} />
              <Text style={{ marginTop: ob.s(12), minHeight: ob.s(36), fontFamily: Fonts.body, fontSize: ob.s(13.5), lineHeight: ob.s(18), color: t.inkMuted, textAlign: 'center' }}>
                {plan === 'yearly' ? tr.paywall.yearlyTerms(money(YEARLY_PRICE)) : tr.paywall.weeklyTerms(money(WEEKLY_PRICE))}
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

          {/* Restore (top right, same glass as Close). Needs RevenueCat (M8). */}
          <Surface
            {...(LIQUID_GLASS ? { isInteractive: true } : {})}
            style={[
              { position: 'absolute', top: ob.space.xs, right: ob.gutter, height: ob.s(38), borderRadius: ob.s(19) },
              LIQUID_GLASS ? null : { backgroundColor: t.glass, borderWidth: 1.5, borderColor: t.glassBorder },
            ]}>
            <Pressable accessibilityRole="button" accessibilityLabel={tr.paywall.restoreA11y} hitSlop={8} style={{ flex: 1, paddingHorizontal: ob.s(16), alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15), color: t.ink }}>{tr.paywall.restore}</Text>
            </Pressable>
          </Surface>

          <Title hero>{tr.paywall.title}</Title>

          {/* Free vs Plus */}
          <GlassCard radius={ob.s(20)} style={{ marginTop: ob.s(16), paddingLeft: ob.s(14), overflow: 'hidden' }}>
            {/* The Plus column, highlighted */}
            <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: colW, backgroundColor: `${t.accent}1F` }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', height: ob.s(28) }}>
              <View style={{ flex: 1 }} />
              <Text style={{ width: colW, textAlign: 'center', fontFamily: Fonts.bodyBold, fontSize: ob.s(14), color: t.inkMuted }}>{tr.paywall.free}</Text>
              <Text style={{ width: colW, textAlign: 'center', fontFamily: Fonts.displayBold, fontSize: ob.s(16), color: t.accent }}>{tr.paywall.plus}</Text>
            </View>
            {compare.map((row) => (
              <View key={row.label} style={{ flexDirection: 'row', alignItems: 'center', height: ob.s(27), borderTopWidth: 1, borderTopColor: t.divider }}>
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

          <View style={{ marginTop: ob.s(24), gap: ob.s(14) }}>
            {card('yearly', tr.paywall.yearly, tr.paywall.perMonth(YEARLY_PER_MONTH), money(YEARLY_PRICE), tr.paywall.perYear, tr.paywall.save(YEARLY_SAVING))}
            {card('weekly', tr.paywall.weekly, tr.paywall.billedWeekly, money(WEEKLY_PRICE), tr.paywall.perWeek)}
          </View>
        </OnboardingPage>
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
