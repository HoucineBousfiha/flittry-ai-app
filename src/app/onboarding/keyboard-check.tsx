import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useNavigation } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Linking, Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';

import { TextLink } from '@/components/onboarding/Buttons';
import { ChatHeader, IncomingBubble, OutgoingBubble, TypingDots, receive } from '@/components/onboarding/ChatParts';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { GlassCard } from '@/components/onboarding/Surfaces';
import { useOB } from '@/components/onboarding/tokens';
import { Title } from '@/components/onboarding/Typography';
import { INPUT_ALIGN, useT } from '@/i18n';
import { useKeyboardStatus } from '@/lib/keyboard';
import { track } from '@/lib/analytics';
import { Fonts, useTheme } from '@/theme';
import { MAX_FONT_SCALE, Text, TextInput } from '@/components/AppText';

/**
 * Screen 17 — Keyboard check: the "so… what are we?" chat again, but this time the user really
 * types and sends a reply. A line under the title says whether they're typing with the Flittry
 * keyboard (seen when it opens with Full Access), or how to get it. Any reply unlocks Continue.
 * A Copy button under Sam's message teaches the real pattern: copy the message, then tap Paste in
 * the Flittry keyboard to get replies.
 *
 * No Flittry logo here (Houcine, 2026-11-15): the keyboard is open the whole time, so the chat needs
 * the room; the title also shrinks while the keyboard is up.
 */
export default function KeyboardCheck() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const navigation = useNavigation();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const chat = useRef<ComponentRef<typeof ScrollView>>(null);
  const [draft, setDraft] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const [samTyping, setSamTyping] = useState(false);
  const [answered, setAnswered] = useState(false);
  const [copied, setCopied] = useState(false);
  const next = () => {
    track('keyboard_check_done', { added: keyboard.added, full_access: keyboard.fullAccess === true, typed_with_flittry: typingWithFlittry, replied: answered });
    goNext('/onboarding/keyboard-check');
  };
  const keyboard = useKeyboardStatus({ poll: !answered });
  const [openedAt] = useState(Date.now);
  const typingWithFlittry = keyboard.lastOpenedAt != null && keyboard.lastOpenedAt >= openedAt;
  // The keyboard is up: a smaller title, so Sam's chat keeps its room.
  const [keysUp, setKeysUp] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardWillShow', () => setKeysUp(true));
    const hide = Keyboard.addListener('keyboardWillHide', () => setKeysUp(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // Open the keyboard once the page has slid in.
  useEffect(() => {
    const focus = () => input.current?.focus();
    const fallback = setTimeout(focus, 600);
    const off = navigation.addListener('transitionEnd' as never, ((e: { data: { closing: boolean } }) => {
      clearTimeout(fallback);
      if (!e.data.closing) focus();
    }) as never);
    return () => {
      clearTimeout(fallback);
      off();
    };
  }, [navigation]);

  // Sam reacts to the reply.
  useEffect(() => {
    if (!sent) return;
    const typing = setTimeout(() => setSamTyping(true), 500);
    const answer = setTimeout(() => {
      setSamTyping(false);
      setAnswered(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }, 1900);
    return () => {
      clearTimeout(typing);
      clearTimeout(answer);
    };
  }, [sent]);

  const send = () => {
    const text = draft.trim();
    if (!text || sent) return;
    setSent(text);
    setDraft('');
    Haptics.selectionAsync().catch(() => {});
  };

  const copy = () => {
    Clipboard.setStringAsync(tr.chat.opening).catch(() => {});
    setCopied(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  const hasText = draft.trim().length > 0;
  const enter = reduceMotion ? undefined : receive;
  const label = answered ? tr.common.continue : sent ? tr.common.waitingSam : tr.keyboardCheck.sendToTest;

  return (
    <OnboardingPage
      avoidKeyboard
      header={false}
      scroll={false}
      contentStyle={{ paddingTop: ob.space.sm, paddingBottom: ob.space.sm }}
      onSkip={next}
      primary={{ label, locked: !answered, onPress: next }}>
      <Title style={keysUp ? { fontSize: ob.title.size * 0.72, lineHeight: ob.title.line * 0.72 } : undefined}>{tr.keyboardCheck.title}</Title>

      {/* Nothing when this build can't tell (no keyboard bridge). */}
      {keyboard.known &&
        (!keyboard.added && !typingWithFlittry ? (
          <TextLink
            prefix={tr.keyboardCheck.notAdded}
            label={tr.keyboardCheck.setUp}
            size={ob.caption.size}
            style={{ marginTop: ob.s(4) }}
            onPress={() => Linking.openSettings().catch(() => {})}
          />
        ) : (
          <Text style={{ marginTop: ob.s(10), fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: typingWithFlittry ? t.accent : t.inkMuted, textAlign: 'center' }}>
            {typingWithFlittry ? tr.keyboardCheck.typingWithFlittry : tr.keyboardCheck.switchHint}
          </Text>
        ))}

      {/* The same chat as screen 3, now for real */}
      <GlassCard style={{ flex: 1, marginTop: ob.space.md, padding: ob.s(14) }}>
        <ChatHeader typing={samTyping} />
        <ScrollView
          ref={chat}
          style={{ flex: 1, marginVertical: ob.s(10) }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => chat.current?.scrollToEnd({ animated: !reduceMotion })}>
          {/* Sam's message, with Copy right beside it (like in a real chat: copy, then Paste in Flittry) */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: ob.s(10) }}>
            <View style={{ flexShrink: 1 }}>
              <IncomingBubble />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tr.keyboardCheck.copyA11y}
              accessibilityState={{ selected: copied }}
              hitSlop={8}
              onPress={copy}
              style={({ pressed }) => ({
                height: ob.s(30),
                paddingHorizontal: ob.s(11),
                borderRadius: 999,
                flexDirection: 'row',
                alignItems: 'center',
                gap: ob.s(5),
                backgroundColor: t.row,
                borderWidth: 1,
                borderColor: t.glassBorder,
                opacity: pressed ? 0.6 : 1,
              })}>
              <SymbolView name={copied ? 'checkmark' : 'doc.on.doc'} size={ob.s(12)} weight="semibold" tintColor={t.accent} />
              <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(12.5), color: t.accent }}>{copied ? tr.keyboardCheck.copied : tr.keyboardCheck.copy}</Text>
            </Pressable>
          </View>
          <Text style={{ marginTop: ob.s(4), marginLeft: ob.s(4), fontFamily: Fonts.bodySemi, fontSize: ob.s(11), color: t.inkMuted }}>{tr.chat.readFirst}</Text>
          {sent && (
            <Animated.View entering={enter} style={{ alignSelf: 'flex-end', maxWidth: '88%', marginTop: ob.s(6), transformOrigin: 'right bottom' }}>
              <OutgoingBubble text={sent} />
            </Animated.View>
          )}
          {samTyping && (
            <Animated.View entering={enter} style={{ marginTop: ob.s(12) }}>
              <TypingDots />
            </Animated.View>
          )}
          {answered && (
            <Animated.View entering={enter} style={{ alignSelf: 'flex-start', marginTop: ob.s(12), transformOrigin: 'left bottom' }}>
              <IncomingBubble text={tr.keyboardCheck.samAnswer} />
            </Animated.View>
          )}
        </ScrollView>

        {/* After Copy: where to paste it */}
        {copied && !sent && (
          <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE}
            entering={reduceMotion ? undefined : FadeIn.duration(250)}
            accessibilityLiveRegion="polite"
            style={{ marginBottom: ob.s(8), fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.accent, textAlign: 'center' }}>
            {tr.keyboardCheck.pasteHint}
          </Animated.Text>
        )}

        {/* Real reply field */}
        <View
          style={{
            minHeight: ob.s(46),
            borderRadius: ob.s(23),
            flexDirection: 'row',
            alignItems: 'center',
            paddingLeft: ob.s(16),
            paddingRight: ob.s(6),
            backgroundColor: t.bubble,
            borderWidth: 1.2,
            borderColor: t.rowBorder,
            boxShadow: '0 6px 16px rgba(122,77,240,0.12)',
          }}>
          <TextInput
            ref={input}
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={send}
            editable={!sent}
            placeholder={sent ? tr.keyboardCheck.sent : tr.keyboardCheck.placeholder}
            placeholderTextColor={t.inkSoft}
            selectionColor={t.violetDeep}
            returnKeyType="send"
            submitBehavior="submit"
            // No iOS AutoFill pill over the chat: this is a message, not a form.
            textContentType="none"
            autoComplete="off"
            accessibilityLabel={tr.keyboardCheck.replyA11y}
            style={{ flex: 1, marginRight: ob.s(8), paddingVertical: ob.s(10), fontFamily: Fonts.body, fontSize: ob.s(16), color: t.ink, textAlign: INPUT_ALIGN, letterSpacing: 0 }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr.common.send}
            disabled={!hasText}
            onPress={send}
            hitSlop={8}
            style={({ pressed }) => ({
              width: ob.s(34),
              height: ob.s(34),
              borderRadius: ob.s(17),
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.75 : 1,
              backgroundColor: hasText ? t.violetDeep : undefined,
              backgroundImage: hasText ? undefined : t.lockedGradient,
            })}>
            <SymbolView name="arrow.up" size={ob.s(15)} weight="bold" tintColor="#FFFFFF" />
          </Pressable>
        </View>
      </GlassCard>
    </OnboardingPage>
  );
}
