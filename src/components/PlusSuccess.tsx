import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View, Switch } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthSheet } from '@/components/auth/AuthSheet';
import { PrimaryButton, TextLink } from '@/components/onboarding/Buttons';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import { useAccount } from '@/lib/auth';
import { refreshPlan } from '@/lib/purchases';
import { successArtUri, successBgUri, type SuccessArt } from '@/lib/imagekit';
import { chatMemoryUnlockedShown, getChatMemory, setChatMemory, useChatMemory } from '@/lib/chatMemory';
import { router } from 'expo-router';
import { Fonts, useTheme } from '@/theme';
import { Text } from '@/components/AppText';

/** Source sizes (px) of the cut art, to keep each one's shape. */
const BADGE = { w: 614, h: 569 };
/** The medal's disc center, and where its green check sits, in the medal's own pixels. */
const DISC = { x: 306, y: 284 };
// On the medal without a painted check (`medal`, Houcine's fixed art), so it can be smaller: 190 px,
// centered where the old art's check was (478, 420, in the medal's 614 × 569 frame).
const CHECK = { x: 383, y: 325, size: 190 };
const CROWN_RATIO = 646 / 788;

/**
 * The reveal, in ms (about 0.7 s in all, fast and solid: ease-out, no bounce): the medal settles
 * with one soft glow, the check appears, the card rises, the title, each feature in turn, then the
 * button. With Reduce Motion everything is there at once and nothing moves.
 */
const CHECK_AT = 200;
const CARD_AT = 180;
const TITLE_AT = 260;
const FEATURES_AT = 340;
const FEATURE_STEP = 60;
const BUTTON_AT = FEATURES_AT + FEATURE_STEP * 4 + 40;
const EASE = Easing.out(Easing.cubic);
/** The short "Activating your Flittry Plus…" step first: at least this long (no flicker), at most the other. */
const LOADING_MIN = 900;
const LOADING_MAX = 2500;

/**
 * "Subscription activated": shown over the paywall right after a purchase, before the paywall
 * goes away. A short reveal: the crown's medal lands with a glow and a burst of sparkles, the check
 * pops, the glass card rises with what Plus unlocks (one by one), then Let’s go; the stars keep
 * floating. Reduce Motion: all at once, still.
 */
export function PlusSuccess({ onContinue }: { onContinue: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const insets = useSafeAreaInsets();
  // A guest just bought Plus: an invitation to sign in (receipts by email, Plus on every iPhone).
  const account = useAccount();
  const [signIn, setSignIn] = useState(false);
  const reduce = useReducedMotion();
  // First a short loading step, while the server confirms Plus with RevenueCat (`refreshPlan(true)`);
  // then the reveal. Never longer than LOADING_MAX: the store already confirmed the purchase.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
    Promise.all([wait(LOADING_MIN), Promise.race([refreshPlan(true), wait(LOADING_MAX)])]).then(() => {
      if (alive) setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  // The medal (fade and a small grow), one soft glow behind it, the check and the card.
  const medal = useSharedValue(reduce ? 1 : 0);
  const ring = useSharedValue(reduce ? 1 : 0);
  const check = useSharedValue(reduce ? 1 : 0);
  const card = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce || !ready) return;
    medal.set(withTiming(1, { duration: 250, easing: EASE }));
    ring.set(withDelay(120, withTiming(1, { duration: 500, easing: EASE })));
    check.set(withDelay(CHECK_AT, withTiming(1, { duration: 180, easing: EASE })));
    card.set(withDelay(CARD_AT, withTiming(1, { duration: 260, easing: EASE })));
    const tick = setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), CHECK_AT);
    return () => clearTimeout(tick);
  }, [reduce, ready, medal, ring, check, card]);
  const medalStyle = useAnimatedStyle(() => ({ opacity: medal.value, transform: [{ scale: 0.92 + 0.08 * medal.value }] }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: (1 - ring.value) * 0.45, transform: [{ scale: 0.85 + ring.value * 0.3 }] }));
  const checkStyle = useAnimatedStyle(() => ({ opacity: check.value, transform: [{ scale: 0.7 + 0.3 * check.value }] }));
  const cardStyle = useAnimatedStyle(() => ({ opacity: card.value, transform: [{ translateY: (1 - card.value) * 14 }] }));
  /** An entrance that runs at `at` ms (short slide up), or nothing with Reduce Motion. */
  const enter = (at: number) => (reduce ? undefined : FadeInDown.delay(at).duration(220).withInitialValues({ transform: [{ translateY: 8 }] }));

  // Chat Memory comes with Plus: turned on here (the line below says so, with its switch), unless
  // the user already decided (turned it on, or off on purpose, in onboarding, Settings or the keyboard).
  const memory = useChatMemory();
  useEffect(() => {
    if (ready && getChatMemory().at === 0) setChatMemory(true);
  }, [ready]);

  // "Let's go": then, the first time and if it's on, Chat Memory as the feature Plus just unlocked
  // (once the paywall or this screen has gone away).
  const finish = () => {
    const showMemory = !chatMemoryUnlockedShown() && getChatMemory().on;
    onContinue();
    if (showMemory) setTimeout(() => router.push({ pathname: '/chat-memory', params: { unlocked: '1' } }), 450);
  };

  const features: { icon: SFSymbol; label: string }[] = [
    // In this order (Houcine, 2026-11-16): replies, the writing tools, Translate, own moods.
    { icon: 'infinity', label: tr.paywall.successFeatures.replies },
    { icon: 'wand.and.stars', label: tr.paywall.successFeatures.tools },
    { icon: 'globe', label: tr.paywall.successFeatures.translate },
    { icon: 'paintbrush.pointed.fill', label: tr.paywall.successFeatures.create },
  ];

  // The medal, with the crown on its disc and the green check in front of the crown.
  const medalW = ob.s(190);
  const k = medalW / BADGE.w;
  const medalH = BADGE.h * k;
  // Slightly smaller than the disc (Houcine, 2026-11-16).
  const crownW = medalW * 0.6;
  const crownH = crownW * CROWN_RATIO;
  /** How far the medal reaches down into the card. */
  const overlap = medalH * 0.42;

  return (
    // One plain fade for the whole screen (no bounce, no pop-ins).
    <Animated.View entering={FadeIn.duration(250)} style={StyleSheet.absoluteFill}>
      {/* The art is purple in both appearances: light text in the status bar. */}
      <StatusBar style="light" />
      <SuccessBackground />
      {!ready && <Activating />}
      {ready && (
      <>
      {/* Floating stars around the card */}
      <Deco name="star-gold" px={180} size={ob.s(50)} phase={0} style={{ top: insets.top + ob.s(150), right: ob.s(30) }} />
      <Deco name="star-gold-small" px={130} size={ob.s(36)} phase={1} style={{ top: insets.top + ob.s(430), left: ob.s(10) }} />
      <Deco name="star-purple" px={130} size={ob.s(30)} phase={2} style={{ top: insets.top + ob.s(118), left: ob.s(46) }} />
      <Deco name="sparkle-white" px={110} size={ob.s(26)} phase={3} style={{ top: insets.top + ob.s(70), left: ob.s(110) }} />
      <Deco name="sparkle-gold" px={80} size={ob.s(20)} phase={4} style={{ top: insets.top + ob.s(92), right: ob.s(108) }} />
      <Deco name="sparkle-purple" px={80} size={ob.s(20)} phase={5} style={{ top: insets.top + ob.s(500), right: ob.s(18) }} />

      <View style={{ flex: 1, paddingTop: insets.top + ob.s(24), paddingBottom: insets.bottom + ob.s(16), paddingHorizontal: ob.gutter }}>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <View style={{ paddingTop: medalH - overlap }}>
            <Animated.View style={cardStyle}>
            <GlassCard radius={ob.s(30)} style={{ paddingTop: overlap + ob.s(18), paddingBottom: ob.s(24), paddingHorizontal: ob.s(22) }}>
              <Animated.View entering={enter(TITLE_AT)}>
                <Title hero>{tr.paywall.successTitle}</Title>
                <Subtitle style={{ marginTop: ob.s(6), color: t.ink }}>{tr.paywall.successBody}</Subtitle>
              </Animated.View>
              <View style={{ marginTop: ob.s(22), gap: ob.s(14) }}>
                {features.map((f, i) => (
                  <Animated.View key={f.icon} entering={enter(FEATURES_AT + i * FEATURE_STEP)} style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(14) }}>
                    <View
                      style={{
                        width: ob.s(40),
                        height: ob.s(40),
                        borderRadius: ob.s(20),
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundImage: t.primaryGradient,
                        borderWidth: 1.5,
                        borderColor: t.primaryBorder,
                      }}>
                      <SymbolView name={f.icon} size={ob.s(19)} weight="semibold" tintColor={t.onPrimary} />
                    </View>
                    <Text style={{ flex: 1, fontFamily: Fonts.bodySemi, fontSize: ob.s(16.5), lineHeight: ob.s(22), color: t.ink }}>{f.label}</Text>
                  </Animated.View>
                ))}
                {/* Chat Memory, on, with its switch (turn it off here or later in Settings). */}
                <Animated.View entering={enter(FEATURES_AT + features.length * FEATURE_STEP)} style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(14) }}>
                  <View
                    style={{
                      width: ob.s(40),
                      height: ob.s(40),
                      borderRadius: ob.s(20),
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundImage: t.primaryGradient,
                      borderWidth: 1.5,
                      borderColor: t.primaryBorder,
                    }}>
                    <SymbolView name="brain.head.profile" size={ob.s(19)} weight="semibold" tintColor={t.onPrimary} />
                  </View>
                  <Text style={{ flex: 1, fontFamily: Fonts.bodySemi, fontSize: ob.s(16.5), lineHeight: ob.s(22), color: t.ink }}>{tr.paywall.successFeatures.chatMemory}</Text>
                  <Switch value={memory.on} onValueChange={(on) => setChatMemory(on)} trackColor={{ true: t.violetDeep }} accessibilityLabel={tr.paywall.successFeatures.chatMemory} />
                </Animated.View>
              </View>
            </GlassCard>
            </Animated.View>

            {/* Medal + crown + check, half over the card */}
            <View pointerEvents="none" style={{ position: 'absolute', top: 0, alignSelf: 'center', width: medalW, height: medalH }}>
              {/* One soft glow behind the medal */}
              <Animated.View
                style={[
                  { position: 'absolute', left: DISC.x * k - medalW * 0.55, top: DISC.y * k - medalW * 0.55, width: medalW * 1.1, height: medalW * 1.1, borderRadius: medalW, borderWidth: 3, borderColor: '#FFFFFF', backgroundColor: 'rgba(255,255,255,0.12)' },
                  ringStyle,
                ]}
              />
            </View>
            <Animated.View
              pointerEvents="none"
              style={[{ position: 'absolute', top: 0, alignSelf: 'center', width: medalW, height: medalH }, medalStyle]}>
              <Image source={{ uri: successArtUri('medal', 600) }} style={{ width: medalW, height: medalH }} contentFit="contain" cachePolicy="memory-disk" />
              <Image
                source={{ uri: successArtUri('crown', 400) }}
                style={{ position: 'absolute', width: crownW, height: crownH, left: DISC.x * k - crownW / 2, top: DISC.y * k - crownH * 0.56 }}
                contentFit="contain"
                cachePolicy="memory-disk"
              />
              <Animated.View style={[{ position: 'absolute', left: CHECK.x * k, top: CHECK.y * k, width: CHECK.size * k, height: CHECK.size * k }, checkStyle]}>
                <Image source={{ uri: successArtUri('check', 240) }} style={{ width: CHECK.size * k, height: CHECK.size * k }} contentFit="contain" cachePolicy="memory-disk" />
              </Animated.View>
            </Animated.View>
          </View>
        </View>

        <Animated.View entering={reduce ? undefined : FadeIn.delay(BUTTON_AT).duration(200)}>
          {!account.signedIn && (
            <View style={{ alignItems: 'center', marginBottom: ob.s(12), gap: ob.s(2) }}>
              <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(14), lineHeight: ob.s(19), color: t.ink, textAlign: 'center' }}>{tr.paywall.successSignInLine}</Text>
              <TextLink label={tr.paywall.successSignIn} onPress={() => setSignIn(true)} underline />
            </View>
          )}
          <PrimaryButton label={tr.paywall.successCta} onPress={finish} />
        </Animated.View>
      </View>
      </>
      )}
      {signIn && <AuthSheet visible reason="plus" onClose={() => setSignIn(false)} onSignedIn={() => setSignIn(false)} />}
    </Animated.View>
  );
}

/** The cloud art; in dark mode it is dimmed toward the page color so it isn't too bright. */
function SuccessBackground() {
  const t = useTheme();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image source={{ uri: successBgUri() }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" cachePolicy="memory-disk" />
      {t.scheme === 'dark' && <View style={[StyleSheet.absoluteFill, { backgroundImage: `linear-gradient(180deg, ${t.surfacePage}66 0%, ${t.surfacePage}99 55%, ${t.surfacePage}CC 100%)` }]} />}
    </View>
  );
}

/** A star or sparkle around the card: a quick fade in, then still. */
function Deco({ name, px, size, style, phase }: { name: SuccessArt; px: number; size: number; style: object; phase: number }) {
  const reduce = useReducedMotion();
  return (
    <Animated.View entering={reduce ? undefined : FadeIn.delay(120 + phase * 40).duration(240)} pointerEvents="none" style={[{ position: 'absolute', width: size, height: size }, style]}>
      <Image source={{ uri: successArtUri(name, px) }} style={{ width: size, height: size }} contentFit="contain" cachePolicy="memory-disk" />
    </Animated.View>
  );
}

/** The short loading step before the reveal: a spinner and "Activating your Flittry Plus…". */
function Activating() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduce = useReducedMotion();
  return (
    <Animated.View entering={reduce ? undefined : FadeIn.duration(200)} style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', gap: ob.s(12) }]} accessibilityLiveRegion="polite">
      {/* The art is purple in both appearances: the light "on primary" color. */}
      <ActivityIndicator size="large" color={t.onPrimary} />
      <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(16), color: t.onPrimary, textAlign: 'center' }}>{tr.paywall.successLoading}</Text>
    </Animated.View>
  );
}
