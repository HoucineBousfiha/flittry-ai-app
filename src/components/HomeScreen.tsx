import { GlassView } from 'expo-glass-effect';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState, type ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, Linking, Pressable, StyleSheet, Text, TextInput, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { resetOnboarding, useAnswers } from '@/components/onboarding/answers';
import { Mascot } from '@/components/onboarding/Mascot';
import { chosenMood } from '@/components/onboarding/recap';
import { LIQUID_GLASS, useOB } from '@/components/onboarding/tokens';
import { Wordmark } from '@/components/onboarding/Wordmark';
import { INPUT_ALIGN, isRTL, useT } from '@/i18n';
import { saveAndSync } from '@/lib/backend';
import { homeBgUri } from '@/lib/imagekit';
import { useKeyboardStatus } from '@/lib/keyboard';
import { Fonts, MoodColors, ONBOARDING_MOODS, useTheme, type MoodId } from '@/theme';

/**
 * Home (design/home-page-bg-imgs/UI-desing.png): quick access to Flittry. The background is the
 * default mascot's night-sky scene and changes with it; "Your moods" switches the default mood.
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
      <Image source={{ uri: homeBgUri(mood) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={350} cachePolicy="memory-disk" priority="high" />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View style={{ flex: 1, paddingTop: insets.top + ob.s(6), paddingBottom: insets.bottom + ob.s(58), paddingHorizontal: ob.gutter }}>
          <Header />
          <Text style={{ marginTop: ob.space.lg, fontFamily: Fonts.displayBold, fontSize: ob.s(34), lineHeight: ob.s(40), color: t.onPrimary, textAlign: 'center' }}>
            {tr.home.title}
          </Text>
          <Text style={{ marginTop: ob.space.xs, fontFamily: Fonts.bodySemi, fontSize: ob.subtitle.size, lineHeight: ob.subtitle.line, color: t.onPrimary, opacity: 0.82, textAlign: 'center' }}>
            {tr.home.subtitle}
          </Text>
          {/* The mascot's scene, drawn in the background image. */}
          <Pressable style={{ flex: 1 }} onPress={Keyboard.dismiss} accessible={false} />
          <KeyboardReminder />
          <ThoughtsInput />
          <MoodsCard mood={mood} adult={answers.adult} />
        </View>
      </KeyboardAvoidingView>
    </View>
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

function MoodBubble({ mood, size, selected, locked }: { mood: MoodId; size: number; selected: boolean; locked: boolean }) {
  const t = useTheme();
  const tr = useT();
  const color = MoodColors[mood];
  const pick = () => {
    if (locked || selected) return;
    Haptics.selectionAsync().catch(() => {});
    saveAndSync({ mood });
  };
  return (
    <Pressable
      onPress={pick}
      accessibilityRole="button"
      accessibilityLabel={tr.moods[mood]}
      accessibilityHint={locked ? tr.home.moodLocked : undefined}
      accessibilityState={{ selected, disabled: locked }}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.94 : selected ? 1.06 : 1 }] })}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: `${color}2E`,
          borderWidth: selected ? 2.5 : 1.5,
          borderColor: selected ? color : `${color}66`,
          boxShadow: selected ? `0 0 16px ${color}AA` : undefined,
        }}>
        <Mascot mood={mood} size={size * 0.74} glow={false} plain gray={locked} />
      </View>
      {locked && (
        <View style={{ position: 'absolute', right: 0, bottom: 0, width: size * 0.34, height: size * 0.34, borderRadius: size, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surfaceRaised }}>
          <SymbolView name="lock.fill" size={size * 0.18} tintColor={t.inkMuted} />
        </View>
      )}
    </Pressable>
  );
}

/**
 * Until the keyboard is ready: a small glass row with the next step (add it, then Full Access).
 * Hidden once it's ready, and when this build can't tell.
 */
function KeyboardReminder() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const status = useKeyboardStatus();
  if (!status.known || (status.added && status.fullAccess)) return null;
  const k = tr.home.keyboard;
  const title = status.added ? k.accessTitle : k.addTitle;
  return (
    <Pressable accessibilityRole="button" accessibilityHint={k.openSettings} onPress={() => Linking.openSettings().catch(() => {})} style={{ marginBottom: ob.space.sm }}>
      <Glass interactive style={{ borderRadius: ob.s(18), paddingVertical: ob.s(9), paddingHorizontal: ob.s(14), flexDirection: 'row', alignItems: 'center', gap: ob.s(10) }}>
        <SymbolView name="keyboard" size={ob.s(18)} tintColor={t.accent} />
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: Fonts.bodyBold, fontSize: ob.s(15), color: t.ink }}>
          {title}
        </Text>
        <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.accent }}>{k.openSettings}</Text>
      </Glass>
    </Pressable>
  );
}
