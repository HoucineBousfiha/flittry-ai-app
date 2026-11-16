import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { View, type GestureResponderEvent } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { getAnswers, saveAnswers } from '@/components/onboarding/answers';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { DIR, isRTL, useT } from '@/i18n';
import { Fonts, useTheme } from '@/theme';
import { MAX_FONT_SCALE, Text } from '@/components/AppText';

/** Index of the last of the five levels. */
const LAST = 4;
/** Starts in the middle: "A few minutes…". */
const START = 2;

/** Screen 10 (overthinking version): the slider decides how stressed the mascots look. */
export default function Overthinking() {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const reduceMotion = useReducedMotion();
  const [initial] = useState(() => getAnswers().overthinking ?? START);
  const [level, setLevel] = useState(initial);
  const value = useSharedValue(initial / LAST);
  const width = useRef(0);
  const touch = useRef({ x: 0, page: 0 });
  const lastLevel = useRef(initial);

  useEffect(() => saveAnswers({ overthinking: level }), [level]);

  const update = (v: number) => {
    const clamped = Math.min(1, Math.max(0, v));
    value.value = clamped;
    const next = Math.round(clamped * LAST);
    if (next !== lastLevel.current) {
      lastLevel.current = next;
      setLevel(next);
      Haptics.selectionAsync().catch(() => {});
    }
  };
  /** Share of the track at this x; the track runs right to left in RTL. */
  const position = (x: number) => (isRTL ? 1 - x / width.current : x / width.current);
  const onGrant = (e: GestureResponderEvent) => {
    touch.current = { x: e.nativeEvent.locationX, page: e.nativeEvent.pageX };
    update(position(touch.current.x));
  };
  const onMove = (e: GestureResponderEvent) => {
    update(position(touch.current.x + e.nativeEvent.pageX - touch.current.page));
  };
  const stepBy = (delta: number) => {
    const next = Math.min(LAST, Math.max(0, level + delta));
    lastLevel.current = next;
    setLevel(next);
    value.value = reduceMotion ? next / LAST : withTiming(next / LAST, { duration: 150 });
  };

  const thumb = ob.s(30);
  const trackH = ob.s(10);
  const hitH = ob.s(48);
  const fill = useAnimatedStyle(() => ({ width: `${value.value * 100}%` }));
  // The knob stays inside the track at both ends.
  const knob = useAnimatedStyle(() => ({ left: `${value.value * 100}%`, transform: [{ translateX: -thumb * value.value * DIR }] }));

  return (
    <OnboardingPage scroll={false} contentStyle={{ justifyContent: 'center' }} primary={{ label: tr.common.continue, onPress: () => goNext('/onboarding/overthinking') }}>
      <Title>{tr.overthinking.title}</Title>
      <Subtitle style={{ marginTop: ob.space.xs }}>{tr.overthinking.subtitle}</Subtitle>

      <View style={{ marginTop: ob.space.xxl, height: ob.s(34), justifyContent: 'center' }}>
        <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE}
          key={level}
          entering={reduceMotion ? undefined : FadeIn.duration(150)}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(24), color: t.ink, textAlign: 'center' }}>
          {tr.overthinking.levels[level]}
        </Animated.Text>
      </View>

      {/* Slider */}
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={tr.overthinking.a11y}
        accessibilityValue={{ text: tr.overthinking.levels[level] }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => stepBy(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        onLayout={(e) => {
          width.current = e.nativeEvent.layout.width;
        }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={onGrant}
        onResponderMove={onMove}
        style={{ marginTop: ob.space.lg, height: hitH, justifyContent: 'center' }}>
        <View pointerEvents="none" style={{ height: trackH, borderRadius: 999, backgroundColor: t.scheme === 'dark' ? 'rgba(203,178,249,0.16)' : 'rgba(122,77,240,0.14)' }}>
          <Animated.View style={[{ height: '100%', borderRadius: 999, backgroundImage: t.primaryGradient }, fill]} />
        </View>
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              top: (hitH - thumb) / 2,
              width: thumb,
              height: thumb,
              borderRadius: thumb / 2,
              backgroundColor: '#FFFFFF',
              borderWidth: 2,
              borderColor: t.rowSelectedBorder,
              boxShadow: '0 4px 12px rgba(91,57,227,0.35)',
            },
            knob,
          ]}
        />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.inkMuted }}>{tr.overthinking.low}</Text>
        <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.caption.size, color: t.inkMuted }}>{tr.overthinking.high}</Text>
      </View>
    </OnboardingPage>
  );
}

