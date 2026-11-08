import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { SymbolView } from 'expo-symbols';
import { Linking, Pressable, Text, View, type ImageStyle } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { OnboardingPage } from '@/components/onboarding/OnboardingPage';
import { goNext } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';
import { Subtitle, Title } from '@/components/onboarding/Typography';
import { markUri } from '@/lib/imagekit';
import { Fonts, useTheme } from '@/theme';

/** A decoration from design/mascots/marks, by width; `aspect` = width / height of the file. */
function Mark({ name, width, aspect, v, style }: { name: string; width: number; aspect: number; v?: number; style?: ImageStyle }) {
  return <Image source={{ uri: markUri(name, v) }} style={[{ width, height: width / aspect }, style]} contentFit="contain" cachePolicy="memory-disk" />;
}

type Step = { title: string; sub: string; icon: 'gear' | 'keyboard' | 'toggle' | 'lock' };
const STEPS: Step[] = [
  { title: 'Open Settings', sub: 'Go to your device settings.', icon: 'gear' },
  { title: 'Tap General, then Keyboards', sub: 'Find the keyboard settings.', icon: 'keyboard' },
  { title: 'Turn on Flittry', sub: 'Enable the Flittry keyboard.', icon: 'toggle' },
  { title: 'Allow Full Access', sub: 'Give Flittry full access to your keyboard.', icon: 'lock' },
];

/** Screen 16 — Keyboard setup: the four steps in Settings and why Full Access. */
export default function KeyboardSetup() {
  const t = useTheme();
  const ob = useOB();
  const reduceMotion = useReducedMotion();

  // Opens this app's page in Settings (Keyboards appears there once the extension ships), then moves on.
  const open = () => {
    Linking.openSettings().catch(() => {});
    goNext('/onboarding/keyboard-setup');
  };

  const icon = (step: Step): ReactNode => {
    if (step.icon === 'toggle') return <Mark name="toggle" width={ob.s(46)} aspect={283 / 179} />;
    if (step.icon === 'lock') return <Mark name="lock" width={ob.s(30)} aspect={170 / 203} style={{ marginHorizontal: ob.s(5) }} />;
    if (step.icon === 'gear') return <Mark name="gear" width={ob.s(40)} aspect={132 / 122} />;
    return <Mark name="keyboard" width={ob.s(44)} aspect={164 / 121} />;
  };

  return (
    <OnboardingPage
      header={false}
      scroll={false}
      contentStyle={{ paddingTop: ob.space.lg, paddingBottom: ob.space.lg, justifyContent: 'center' }}
      primary={{ label: 'Open Settings  ›', onPress: open }}>
      <View>
        <Title>{'Bring Flittry into\nyour chats'}</Title>
        <Subtitle style={{ marginTop: ob.space.sm }}>Four quick steps in Settings.</Subtitle>

        <View style={{ marginTop: ob.space.xl, gap: ob.s(10) }}>
          {STEPS.map((step, i) => (
            <Animated.View
              key={step.title}
              entering={reduceMotion ? undefined : FadeInDown.delay(120 + i * 110).duration(320)}
              style={{
                height: ob.s(58),
                borderRadius: 999,
                paddingLeft: ob.s(9),
                paddingRight: ob.s(14),
                flexDirection: 'row',
                alignItems: 'center',
                gap: ob.s(10),
                backgroundColor: t.row,
                borderWidth: 1.5,
                borderColor: t.glassBorder,
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.9), 0 4px 12px rgba(122,77,240,0.08)',
              }}>
              <Mark name={`num-${i + 1}`} width={ob.s(32)} aspect={156 / 143} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(15), color: t.ink }}>
                  {step.title}
                </Text>
                <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: Fonts.body, fontSize: ob.s(12), color: t.inkMuted }}>
                  {step.sub}
                </Text>
              </View>
              {icon(step)}
            </Animated.View>
          ))}
        </View>

        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.delay(600).duration(320)}
          style={{
            marginTop: ob.space.lg,
            paddingVertical: ob.s(11),
            paddingLeft: ob.s(8),
            paddingRight: ob.s(14),
            flexDirection: 'row',
            alignItems: 'center',
            gap: ob.s(12),
            borderRadius: ob.s(24),
            backgroundImage:
              t.scheme === 'dark'
                ? 'linear-gradient(135deg, rgba(122,77,240,0.22) 0%, rgba(203,178,249,0.08) 100%)'
                : 'linear-gradient(135deg, rgba(225,212,255,0.85) 0%, rgba(243,236,255,0.75) 100%)',
            borderWidth: 1.5,
            borderColor: t.glassBorder,
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.8), 0 6px 16px rgba(122,77,240,0.10)',
          }}>
          {/* Shield with a soft shadow under it */}
          <View style={{ width: ob.s(58), alignItems: 'center' }}>
            <Mark name="shield" width={ob.s(56)} aspect={246 / 210} />
            <View style={{ marginTop: -ob.s(2), width: ob.s(34), height: ob.s(7), borderRadius: 999, backgroundImage: 'radial-gradient(ellipse, rgba(91,57,227,0.28) 0%, rgba(91,57,227,0) 70%)' }} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(17), color: t.ink }}>Why Full Access?</Text>
            <Text style={{ marginTop: ob.s(3), fontFamily: Fonts.body, fontSize: ob.s(13), lineHeight: ob.s(18), color: t.inkMuted }}>
              Typing works without it. It only lets the keyboard reach Flittry’s AI. Flittry never saves your messages.
            </Text>
            <Pressable accessibilityRole="link" hitSlop={10} style={{ marginTop: ob.s(6), flexDirection: 'row', alignItems: 'center', gap: ob.s(6), alignSelf: 'flex-start' }}>
              <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.s(14), color: t.accent }}>Learn more</Text>
              <SymbolView name="arrow.right" size={ob.s(13)} weight="bold" tintColor={t.accent} />
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </OnboardingPage>
  );
}
