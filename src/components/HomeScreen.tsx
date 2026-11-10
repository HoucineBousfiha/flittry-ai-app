import { GlassView } from 'expo-glass-effect';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState, type ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View, type ViewStyle } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { resetOnboarding, useAnswers } from '@/components/onboarding/answers';
import { Mascot } from '@/components/onboarding/Mascot';
import { chosenMood } from '@/components/onboarding/recap';
import { LIQUID_GLASS, useOB } from '@/components/onboarding/tokens';
import { Wordmark } from '@/components/onboarding/Wordmark';
import { INPUT_ALIGN, isRTL, useT } from '@/i18n';
import { saveAndSync } from '@/lib/backend';
import { homeBgUri } from '@/lib/imagekit';
import { Fonts, ONBOARDING_MOODS, useTheme, type MoodId } from '@/theme';

/** Scenes whose mascot and cloud sit lower in the image: raised a little more (points). */
const SCENE_EXTRA_SHIFT: Partial<Record<MoodId, number>> = { chill: 30 };

/**
 * Home (design/home-page-bg-imgs/UI-desing.png): quick access to Flittry. The background is the
 * default mascot's night-sky scene and changes with it; "Your moods" switches the default mood.
 * The keyboard's status lives in Settings.
 * The text field is UI only for now (the AI chat comes with M5). Also drawn under the paywall, so
 * it is already there when the paywall slides away.
 *
 * The scene is a night illustration in both themes, so text on it is always light; the glass
 * surfaces (input, moods, profile) follow the app theme.
 */
export function HomeScreen() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const insets = useSafeAreaInsets();
  const answers = useAnswers();
  const mood = chosenMood(answers);

  // All five scenes cached up front, so switching moods swaps the background at once.
  useEffect(() => {
    Image.prefetch(ONBOARDING_MOODS.map(homeBgUri), 'memory-disk').catch(() => {});
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: t.surfacePage }}>
      <SceneBackground mood={mood} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        {/* The native tab bar is already part of the bottom safe area: only a small gap above it. */}
        <View style={{ flex: 1, paddingTop: insets.top + ob.s(6), paddingBottom: insets.bottom + ob.s(12), paddingHorizontal: ob.gutter }}>
          <Header />
          <Text style={{ marginTop: ob.space.lg, fontFamily: Fonts.displayBold, fontSize: ob.s(38), lineHeight: ob.s(45), color: t.onPrimary, textAlign: 'center' }}>
            {tr.home.title}
          </Text>
          <Text style={{ marginTop: ob.space.xs, fontFamily: Fonts.bodySemi, fontSize: ob.s(19), lineHeight: ob.s(26), color: t.onPrimary, opacity: 0.82, textAlign: 'center' }}>
            {tr.home.subtitle}
          </Text>
          {/* The mascot's scene, drawn in the background image. */}
          <Pressable style={{ flex: 1 }} onPress={Keyboard.dismiss} accessible={false} />
          <ThoughtsInput />
          <MoodsCard mood={mood} adult={answers.adult} />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

/**
 * The mascot's scene. Each scene keeps its own position (some are raised more than others), so a
 * mood change fades the new scene in over the old one without anything jumping; the old one is
 * removed once the fade is over.
 */
function SceneBackground({ mood }: { mood: MoodId }) {
  const [current, setCurrent] = useState(mood);
  const [previous, setPrevious] = useState<MoodId | null>(null);
  // A new mood: the scene on screen becomes the one fading out (React's "adjust state on prop change").
  if (mood !== current) {
    setPrevious(current);
    setCurrent(mood);
  }
  useEffect(() => {
    if (!previous) return;
    const timer = setTimeout(() => setPrevious(null), SCENE_FADE_MS + 100);
    return () => clearTimeout(timer);
  }, [previous]);

  return (
    <>
      {previous && previous !== current && <SceneLayer key={previous} mood={previous} />}
      <SceneLayer key={current} mood={current} fadeIn={previous !== null} />
    </>
  );
}

const SCENE_FADE_MS = 350;

function SceneLayer({ mood, fadeIn }: { mood: MoodId; fadeIn?: boolean }) {
  const ob = useOB();
  // A little higher than the image's own center, so the mascot and its cloud end above the text
  // field and the moods card.
  const shift = ob.s(85 + (SCENE_EXTRA_SHIFT[mood] ?? 0));
  return (
    <Animated.View entering={fadeIn ? FadeIn.duration(SCENE_FADE_MS) : undefined} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Image
        source={{ uri: homeBgUri(mood) }}
        style={{ position: 'absolute', left: 0, right: 0, top: -shift, bottom: 0 }}
        contentFit="cover"
        contentPosition="top"
        cachePolicy="memory-disk"
        priority="high"
      />
    </Animated.View>
  );
}

/** Liquid Glass on iOS 26+, the frosted style before. */
function Glass({ style, tint, interactive, children }: { style?: ViewStyle; tint?: string; interactive?: boolean; children?: ReactNode }) {
  const t = useTheme();
  if (LIQUID_GLASS) {
    return (
      <GlassView glassEffectStyle="regular" colorScheme={t.scheme} tintColor={tint} isInteractive={interactive} style={style}>
        {children}
      </GlassView>
    );
  }
  return <View style={[{ backgroundColor: tint ?? t.glass, borderWidth: 1.5, borderColor: t.glassBorder, boxShadow: t.glassShadow }, style]}>{children}</View>;
}

/** Wordmark on the left, profile circle on the right (the account photo once sign-in exists). */
function Header() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const size = ob.s(42);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      {/* The light version: the scene is dark in both themes. */}
      <Wordmark width={ob.s(118)} scheme="dark" align="start" />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tr.home.profile}
        onPress={() => router.navigate('/settings')}
        // Development only: hold the profile to go through onboarding again.
        onLongPress={
          __DEV__
            ? () => {
                resetOnboarding();
                router.replace('/onboarding/get-started');
              }
            : undefined
        }
        hitSlop={8}>
        <Glass interactive style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
          <SymbolView name="person.fill" size={ob.s(19)} tintColor={t.ink} />
        </Glass>
      </Pressable>
    </View>
  );
}

/** "Share your thoughts…": a Liquid Glass field with a send button. UI only until M5. */
function ThoughtsInput() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const [text, setText] = useState('');
  const height = ob.s(60);
  const button = height - ob.s(12);
  const hasText = text.trim().length > 0;

  return (
    <Glass
      interactive
      style={{ height, borderRadius: height / 2, flexDirection: 'row', alignItems: 'center', paddingLeft: ob.s(18), paddingRight: ob.s(6), marginBottom: ob.space.md }}>
      <SymbolView name="sparkles" size={ob.s(20)} tintColor={t.accent} />
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={tr.home.inputPlaceholder}
        placeholderTextColor={t.inkMuted}
        selectionColor={t.accent}
        returnKeyType="send"
        onSubmitEditing={Keyboard.dismiss}
        accessibilityLabel={tr.home.inputPlaceholder}
        style={{ flex: 1, marginHorizontal: ob.s(10), fontFamily: Fonts.bodySemi, fontSize: ob.s(17), color: t.ink, textAlign: INPUT_ALIGN }}
      />
      <Pressable accessibilityRole="button" accessibilityLabel={tr.home.send} disabled={!hasText} onPress={Keyboard.dismiss} hitSlop={6}>
        <Glass
          interactive
          tint={hasText ? t.violetDeep : undefined}
          style={{ width: button, height: button, borderRadius: button / 2, alignItems: 'center', justifyContent: 'center', opacity: hasText ? 1 : 0.85 }}>
          <SymbolView name={isRTL ? 'arrow.left' : 'arrow.right'} size={ob.s(20)} weight="bold" tintColor={hasText ? t.onPrimary : t.accent} />
        </Glass>
      </Pressable>
    </Glass>
  );
}

/** The five moods (Sassy in the center); tap one to make it the default. Sassy needs 18+. */
function MoodsCard({ mood, adult }: { mood: MoodId; adult: boolean }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const gap = ob.s(8);
  const padding = ob.s(16);
  const bubble = Math.floor((ob.content - padding * 2 - gap * 4) / 5);

  return (
    <Glass style={{ borderRadius: ob.s(28), padding, paddingTop: ob.s(14) }}>
      <Text style={{ marginBottom: ob.space.md, fontFamily: Fonts.bodyBold, fontSize: ob.s(18), color: t.ink }}>{tr.home.moods}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {ONBOARDING_MOODS.map((m) => (
          <MoodBubble key={m} mood={m} size={bubble} selected={m === mood} locked={m === 'sassy' && !adult} />
        ))}
      </View>
    </Glass>
  );
}

/** Same look as the Default mood picker in Settings: the mascot alone, a ring only when selected. */
function MoodBubble({ mood, size, selected, locked }: { mood: MoodId; size: number; selected: boolean; locked: boolean }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const ring = ob.s(10);
  const mascot = size - ring;
  const pick = () => {
    if (locked || selected) return;
    Haptics.selectionAsync().catch(() => {});
    saveAndSync({ mood });
  };
  return (
    <Pressable
      onPress={pick}
      accessibilityRole="radio"
      accessibilityLabel={tr.moods[mood]}
      accessibilityHint={locked ? tr.home.moodLocked : undefined}
      accessibilityState={{ selected, disabled: locked }}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.94 : 1 }] })}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', borderRadius: 999, borderWidth: 2, borderColor: selected ? t.accent : 'transparent' }}>
        <Mascot mood={mood} set="hero" size={mascot} glow={false} gray={locked} />
        {locked && (
          <View style={{ position: 'absolute', right: 0, bottom: 0, width: ob.s(20), height: ob.s(20), borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surfaceRaised }}>
            <SymbolView name="lock.fill" size={ob.s(11)} tintColor={t.inkMuted} />
          </View>
        )}
      </View>
    </Pressable>
  );
}
