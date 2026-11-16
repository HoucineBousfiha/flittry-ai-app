import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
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
 * "Subscription activated": shown over the paywall right after a purchase, before the paywall
 * goes away. The crown on its medal, a glass card with what Plus unlocks, then Continue.
 */
export function PlusSuccess({ onContinue }: { onContinue: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const insets = useSafeAreaInsets();
  // A guest just bought Plus: an invitation to sign in (receipts by email, Plus on every iPhone).
  const account = useAccount();
  const [signIn, setSignIn] = useState(false);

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
      <Deco name="star-gold" px={180} size={ob.s(50)} style={{ top: insets.top + ob.s(150), right: ob.s(30) }} />
      <Deco name="star-gold-small" px={130} size={ob.s(36)} style={{ top: insets.top + ob.s(430), left: ob.s(10) }} />
      <Deco name="star-purple" px={130} size={ob.s(30)} style={{ top: insets.top + ob.s(118), left: ob.s(46) }} />
      <Deco name="sparkle-white" px={110} size={ob.s(26)} style={{ top: insets.top + ob.s(70), left: ob.s(110) }} />
      <Deco name="sparkle-gold" px={80} size={ob.s(20)} style={{ top: insets.top + ob.s(92), right: ob.s(108) }} />
      <Deco name="sparkle-purple" px={80} size={ob.s(20)} style={{ top: insets.top + ob.s(500), right: ob.s(18) }} />

      <View style={{ flex: 1, paddingTop: insets.top + ob.s(24), paddingBottom: insets.bottom + ob.s(16), paddingHorizontal: ob.gutter }}>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <View style={{ paddingTop: medalH - overlap }}>
            <GlassCard radius={ob.s(30)} style={{ paddingTop: overlap + ob.s(18), paddingBottom: ob.s(24), paddingHorizontal: ob.s(22) }}>
              <Title hero>{tr.paywall.successTitle}</Title>
              <Subtitle style={{ marginTop: ob.s(6), color: t.ink }}>{tr.paywall.successBody}</Subtitle>
              <View style={{ marginTop: ob.s(22), gap: ob.s(14) }}>
                {features.map((f) => (
                  <View key={f.icon} style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(14) }}>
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
                  </View>
                ))}
              </View>
            </GlassCard>

            {/* Medal + crown + check, half over the card */}
            <View
              pointerEvents="none"
              style={{ position: 'absolute', top: 0, alignSelf: 'center', width: medalW, height: medalH }}>
              <Image source={{ uri: successArtUri('badge', 600) }} style={{ width: medalW, height: medalH }} contentFit="contain" cachePolicy="memory-disk" />
              <Image
                source={{ uri: successArtUri('crown', 400) }}
                style={{ position: 'absolute', width: crownW, height: crownH, left: DISC.x * k - crownW / 2, top: DISC.y * k - crownH * 0.56 }}
                contentFit="contain"
                cachePolicy="memory-disk"
              />
              <Image
                source={{ uri: successArtUri('check', 240) }}
                style={{ position: 'absolute', left: CHECK.x * k, top: CHECK.y * k, width: CHECK.size * k, height: CHECK.size * k }}
                contentFit="contain"
                cachePolicy="memory-disk"
              />
            </View>
          </View>
        </View>

        {!account.signedIn && (
          <View style={{ alignItems: 'center', marginBottom: ob.s(12), gap: ob.s(2) }}>
            <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(14), lineHeight: ob.s(19), color: t.ink, textAlign: 'center' }}>{tr.paywall.successSignInLine}</Text>
            <TextLink label={tr.paywall.successSignIn} onPress={() => setSignIn(true)} underline />
          </View>
        )}
        <PrimaryButton label={tr.common.continue} onPress={onContinue} />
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

function Deco({ name, px, size, style }: { name: SuccessArt; px: number; size: number; style: object }) {
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size }, style]}>
      <Image source={{ uri: successArtUri(name, px) }} style={{ width: size, height: size }} contentFit="contain" cachePolicy="memory-disk" />
    </View>
  );
}
