import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthSheet } from '@/components/auth/AuthSheet';
import { PrimaryButton, TextLink } from '@/components/onboarding/Buttons';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { useT } from '@/i18n';
import { useAccount } from '@/lib/auth';
import { successArtUri, successBgUri, type SuccessArt } from '@/lib/imagekit';
import { Fonts, useTheme } from '@/theme';

/** Source sizes (px) of the cut art, to keep each one's shape. */
const BADGE = { w: 614, h: 569 };
/** The medal's disc center, and where its green check sits, in the medal's own pixels. */
const DISC = { x: 306, y: 284 };
const CHECK = { x: 358, y: 300, size: 240 };
const CROWN_RATIO = 646 / 788;

/**
 * The reveal, in ms (about 1.5 s in all): the medal lands with a glow and a burst of sparkles, the
 * check pops on the crown, the card rises, the title, then each feature one by one, then Continue.
 * With Reduce Motion everything is there at once and nothing moves.
 */
const CHECK_AT = 420;
const CARD_AT = 560;
const TITLE_AT = 700;
const FEATURES_AT = 860;
const FEATURE_STEP = 130;
const BUTTON_AT = FEATURES_AT + FEATURE_STEP * 4 + 120;
/** The sparkles that fly out of the medal when it lands. */
const BURST = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i / 8) * Math.PI * 2);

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

  // The medal (scale and fade), its glowing ring (repeats), the sparkle burst, the check and the card.
  const medal = useSharedValue(reduce ? 1 : 0);
  const ring = useSharedValue(0);
  const burst = useSharedValue(reduce ? 1 : 0);
  const check = useSharedValue(reduce ? 1 : 0);
  const card = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) return;
    medal.set(withSpring(1, { damping: 11, stiffness: 150 }));
    burst.set(withDelay(120, withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) })));
    ring.set(withDelay(200, withRepeat(withTiming(1, { duration: 1900, easing: Easing.out(Easing.quad) }), -1, false)));
    check.set(withDelay(CHECK_AT, withSpring(1, { damping: 8, stiffness: 230 })));
    card.set(withDelay(CARD_AT, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) })));
    const tick = setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), CHECK_AT);
    return () => clearTimeout(tick);
  }, [reduce, medal, burst, ring, check, card]);
  const medalStyle = useAnimatedStyle(() => ({ opacity: medal.value, transform: [{ scale: 0.55 + 0.45 * medal.value }] }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: (1 - ring.value) * 0.5, transform: [{ scale: 0.75 + ring.value * 0.55 }] }));
  const checkStyle = useAnimatedStyle(() => ({ opacity: check.value > 0.02 ? 1 : 0, transform: [{ scale: check.value }] }));
  const cardStyle = useAnimatedStyle(() => ({ opacity: card.value, transform: [{ translateY: (1 - card.value) * 26 }] }));
  /** An entrance that runs at `at` ms, or nothing with Reduce Motion. */
  const enter = (at: number) => (reduce ? undefined : FadeInDown.delay(at).duration(360));

  const features: { icon: SFSymbol; label: string }[] = [
    { icon: 'globe', label: tr.paywall.successFeatures.translate },
    { icon: 'infinity', label: tr.paywall.successFeatures.replies },
    { icon: 'wand.and.stars', label: tr.paywall.successFeatures.tools },
    { icon: 'paintbrush.pointed.fill', label: tr.paywall.successFeatures.create },
  ];

  // The medal, with the crown on its disc and the green check in front of the crown.
  const medalW = ob.s(190);
  const k = medalW / BADGE.w;
  const medalH = BADGE.h * k;
  const crownW = medalW * 0.66;
  const crownH = crownW * CROWN_RATIO;
  /** How far the medal reaches down into the card. */
  const overlap = medalH * 0.42;

  return (
    // One plain fade for the whole screen (no bounce, no pop-ins).
    <Animated.View entering={FadeIn.duration(250)} style={StyleSheet.absoluteFill}>
      {/* The art is purple in both appearances: light text in the status bar. */}
      <StatusBar style="light" />
      <SuccessBackground />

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
                    <Animated.View
                      entering={reduce ? undefined : ZoomIn.delay(FEATURES_AT + i * FEATURE_STEP).springify().damping(12)}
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
                    </Animated.View>
                    <Text style={{ flex: 1, fontFamily: Fonts.bodySemi, fontSize: ob.s(16.5), lineHeight: ob.s(22), color: t.ink }}>{f.label}</Text>
                  </Animated.View>
                ))}
              </View>
            </GlassCard>
            </Animated.View>

            {/* Medal + crown + check, half over the card */}
            <View pointerEvents="none" style={{ position: 'absolute', top: 0, alignSelf: 'center', width: medalW, height: medalH }}>
              {/* Glow ring and sparkle burst, behind the medal */}
              <Animated.View
                style={[
                  { position: 'absolute', left: DISC.x * k - medalW * 0.55, top: DISC.y * k - medalW * 0.55, width: medalW * 1.1, height: medalW * 1.1, borderRadius: medalW, borderWidth: 3, borderColor: '#FFFFFF', backgroundColor: 'rgba(255,255,255,0.12)' },
                  ringStyle,
                ]}
              />
              {!reduce && BURST.map((angle, i) => <Spark key={i} angle={angle} progress={burst} x={DISC.x * k} y={DISC.y * k} distance={medalW * 0.72} size={ob.s(i % 2 ? 14 : 18)} />)}
            </View>
            <Animated.View
              pointerEvents="none"
              style={[{ position: 'absolute', top: 0, alignSelf: 'center', width: medalW, height: medalH }, medalStyle]}>
              <Image source={{ uri: successArtUri('badge', 600) }} style={{ width: medalW, height: medalH }} contentFit="contain" cachePolicy="memory-disk" />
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

        <Animated.View entering={reduce ? undefined : FadeIn.delay(BUTTON_AT).duration(320)}>
          {!account.signedIn && (
            <View style={{ alignItems: 'center', marginBottom: ob.s(12), gap: ob.s(2) }}>
              <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(14), lineHeight: ob.s(19), color: t.ink, textAlign: 'center' }}>{tr.paywall.successSignInLine}</Text>
              <TextLink label={tr.paywall.successSignIn} onPress={() => setSignIn(true)} underline />
            </View>
          )}
          <PrimaryButton label={tr.paywall.successCta} onPress={onContinue} />
        </Animated.View>
      </View>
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

/** A star or sparkle around the card: it fades in, then drifts up and down and twinkles on its own rhythm. */
function Deco({ name, px, size, style, phase }: { name: SuccessArt; px: number; size: number; style: object; phase: number }) {
  const reduce = useReducedMotion();
  const float = useSharedValue(0);
  const twinkle = useSharedValue(1);
  useEffect(() => {
    if (reduce) return;
    const duration = 1700 + phase * 230;
    float.set(withDelay(phase * 140, withRepeat(withSequence(withTiming(1, { duration, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration, easing: Easing.inOut(Easing.sin) })), -1)));
    twinkle.set(withDelay(phase * 260, withRepeat(withSequence(withTiming(0.55, { duration: 900 + phase * 120 }), withTiming(1, { duration: 900 + phase * 120 })), -1)));
  }, [reduce, phase, float, twinkle]);
  const motion = useAnimatedStyle(() => ({ opacity: twinkle.value, transform: [{ translateY: -7 * float.value }, { rotate: `${(float.value - 0.5) * 10}deg` }] }));
  return (
    <Animated.View entering={reduce ? undefined : ZoomIn.delay(200 + phase * 90).duration(380)} pointerEvents="none" style={[{ position: 'absolute', width: size, height: size }, style]}>
      <Animated.View style={motion}>
        <Image source={{ uri: successArtUri(name, px) }} style={{ width: size, height: size }} contentFit="contain" cachePolicy="memory-disk" />
      </Animated.View>
    </Animated.View>
  );
}

/** One sparkle of the burst: flies out from the medal's center and fades. */
function Spark({ angle, progress, x, y, distance, size }: { angle: number; progress: SharedValue<number>; x: number; y: number; distance: number; size: number }) {
  const style = useAnimatedStyle(() => ({
    opacity: progress.value < 0.05 ? 0 : 1 - progress.value,
    transform: [{ translateX: Math.cos(angle) * distance * progress.value }, { translateY: Math.sin(angle) * distance * progress.value }, { scale: 0.6 + 0.6 * (1 - progress.value) }],
  }));
  return (
    <Animated.View style={[{ position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size }, style]}>
      <SymbolView name="sparkle" size={size} tintColor="#FFE38A" />
    </Animated.View>
  );
}
