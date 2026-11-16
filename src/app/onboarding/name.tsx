import * as Haptics from 'expo-haptics';
import { useNavigation } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { View } from 'react-native';
import Animated, {
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { receive } from '@/components/onboarding/ChatParts';
import { Mascot, mascotIn, mascotOut } from '@/components/onboarding/Mascot';
import { nextExpression } from '@/components/onboarding/mascotExpressions';
import { pickNameLine } from '@/components/onboarding/nameLines';
import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { getAnswers, NAME_MAX_LENGTH, saveAnswers } from '@/components/onboarding/answers';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { INPUT_ALIGN, useT } from '@/i18n';
import { Fonts, useTheme } from '@/theme';
import { Text, TextInput } from '@/components/AppText';

/** Screen 6 — Your name: one mascot opens, another reacts to the name as it's typed (random pairing). */
export default function Name() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const [name, setName] = useState(() => getAnswers().name);
  const [talk] = useState(() => {
    const line = pickNameLine(tr.name.lines);
    return { ...line, idleFace: nextExpression(line.idle.mood), replyFace: nextExpression(line.reply.mood) };
  });
  const [focused, setFocused] = useState(false);
  // The page arrives complete; the pop animation is only for the swap while typing.
  const [hasTyped, setHasTyped] = useState(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const navigation = useNavigation();

  // Open the keyboard after the page has slid in, so the two motions don't fight.
  useEffect(() => {
    const focus = () => input.current?.focus();
    const fallback = setTimeout(focus, 600); // opened without a transition
    const off = navigation.addListener('transitionEnd' as never, ((e: { data: { closing: boolean } }) => {
      clearTimeout(fallback);
      if (!e.data.closing) focus();
    }) as never);
    return () => {
      clearTimeout(fallback);
      off();
    };
  }, [navigation]);
  const clean = name.trim();
  useEffect(() => saveAnswers({ name: clean }), [clean]);
  const next = () => goNext('/onboarding/name');
  const state = clean ? 'typed' : 'empty';
  const mood = clean ? talk.reply.mood : talk.idle.mood;
  const line = clean ? talk.reply.line(clean) : talk.idle.line;
  const face = clean ? talk.replyFace : talk.idleFace;

  // A soft tick when the mascots swap (not on the first render).
  const previous = useRef(state);
  useEffect(() => {
    if (previous.current === state) return;
    previous.current = state;
    Haptics.selectionAsync().catch(() => {});
  }, [state]);

  // Small bounce on every keystroke.
  const bounce = useSharedValue(1);
  const onChangeText = (text: string) => {
    setHasTyped(true);
    setName(text);
    if (!reduceMotion) bounce.value = withSequence(withTiming(1.09, { duration: 80 }), withTiming(1, { duration: 130 }));
  };
  const bounceStyle = useAnimatedStyle(() => ({ transform: [{ scale: bounce.value }] }));

  const size = ob.s(84);
  const fill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;

  return (
    <OnboardingPage
      avoidKeyboard
      onSkip={next}
      header={false}
      scroll={false}
      contentStyle={{ paddingTop: ob.space.md }}
      primary={{ label: clean ? tr.common.continue : tr.name.cta, locked: !clean, onPress: next }}>
      <Title>{tr.name.title}</Title>
      <Subtitle style={{ marginTop: ob.space.xs }}>{tr.name.subtitle}</Subtitle>

      <Text style={{ marginTop: ob.space.lg, marginBottom: ob.space.sm, marginLeft: ob.s(4), fontFamily: Fonts.bodyBold, fontSize: ob.caption.size + 1, color: t.inkMuted }}>
        {tr.name.label}
      </Text>
      <TextInput
        ref={input}
        value={name}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSubmitEditing={() => clean && next()}
        autoCapitalize="words"
        autoCorrect={false}
        textContentType="givenName"
        returnKeyType="done"
        maxLength={NAME_MAX_LENGTH}
        placeholder={tr.name.placeholder}
        placeholderTextColor={t.inkSoft}
        selectionColor={t.violetDeep}
        accessibilityLabel={tr.name.label}
        style={{
          height: ob.s(60),
          paddingHorizontal: ob.row.padding,
          borderRadius: ob.row.radius,
          fontFamily: Fonts.display,
          fontSize: ob.s(22),
          color: t.ink,
          textAlign: INPUT_ALIGN,
          letterSpacing: 0,
          backgroundColor: t.bubble,
          borderWidth: focused ? 1.8 : 1.2,
          borderColor: focused ? t.rowSelectedBorder : t.rowBorder,
          boxShadow: focused ? '0 6px 18px rgba(122,77,240,0.22)' : t.rowShadow,
        }}
      />

      {/* The mascot talking to the user, right under the field so the keyboard doesn't move it */}
      <View style={{ marginTop: ob.space.xl }}>
        <View style={{ height: size, flexDirection: 'row', alignItems: 'center', gap: ob.s(14) }}>
          <Animated.View style={[{ width: size, height: size }, bounceStyle]}>
            <Animated.View key={state} entering={reduceMotion || !hasTyped ? undefined : mascotIn} exiting={reduceMotion ? undefined : mascotOut} style={fill}>
              <Mascot mood={mood} expression={face} size={size} />
            </Animated.View>
          </Animated.View>

          <View style={{ flex: 1, height: size }}>
            <Animated.View
              key={state}
              entering={reduceMotion || !hasTyped ? undefined : receive}
              exiting={reduceMotion ? undefined : FadeOut.duration(100)}
              style={[fill, { justifyContent: 'center', alignItems: 'flex-start' }]}>
              <View
                style={{
                  paddingHorizontal: ob.s(14),
                  paddingVertical: ob.s(10),
                  borderRadius: ob.s(18),
                  borderBottomLeftRadius: ob.s(5),
                  backgroundColor: t.bubble,
                  borderWidth: 1.2,
                  borderColor: t.rowBorder,
                  boxShadow: t.rowShadow,
                }}>
                <Text numberOfLines={2} style={{ fontFamily: Fonts.body, fontSize: ob.s(16), lineHeight: ob.s(21), color: t.ink }}>
                  <Text style={{ fontFamily: Fonts.bodyBold }}>{tr.moods[mood]}: </Text>
                  {line}
                </Text>
              </View>
            </Animated.View>
          </View>
        </View>
      </View>
    </OnboardingPage>
  );
}
