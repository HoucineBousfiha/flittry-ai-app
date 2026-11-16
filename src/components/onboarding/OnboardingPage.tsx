import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, View, type ViewStyle } from 'react-native';

import { usePathname } from 'expo-router';

import { useT } from '@/i18n';

import { PrimaryButton, TextLink } from './Buttons';
import { PROGRESS_HEIGHT } from './ProgressHeader';
import { Screen } from './Screen';
import { NO_PROGRESS, STEPS, useStepNumber } from './steps';
import { useOB } from './tokens';
import { BrandHeader } from './BrandHeader';
import { track } from '@/lib/analytics';

type Action = { label: string; prefix?: string; onPress?: () => void; underline?: boolean; locked?: boolean };

type Props = {
  children: ReactNode;
  background?: 'soft' | 'hero';
  /** Brand header (Flittry wordmark + slogan). Off only for screen 1, which shows the big version. */
  header?: boolean;
  /** Shows "Skip" in the link slot under the button (when no other link is set). */
  onSkip?: () => void;
  primary: Action;
  secondary?: Action;
  /** Replaces the primary button (e.g. two buttons side by side). */
  footer?: ReactNode;
  /** How the content sits between header and footer. */
  align?: 'center' | 'top';
  /** false: content is laid out as-is (the screen scrolls its own list). */
  scroll?: boolean;
  contentStyle?: ViewStyle;
  /** Animated layer behind the content (e.g. LivingBackdrop on screen 1). */
  backdrop?: ReactNode;
  /** Layer over the content, e.g. buttons on the backdrop's pictures (Meet the Moods). */
  overlay?: ReactNode;
  /** Keeps the footer above the keyboard (screens with a text field). */
  avoidKeyboard?: boolean;
  /** Height of the link slot under the button, in points (for roomier footers). */
  linkSlot?: number;
};

/**
 * The shared onboarding layout:
 *   [space for the fixed progress bar (drawn by the layout, steps 2+)]
 *   [header: Flittry wordmark + slogan]
 *   [content]
 *   [footer: primary button + link slot]
 * The footer is the same on every screen, so the main button never moves.
 */
export function OnboardingPage({
  children,
  background = 'soft',
  header = true,
  onSkip,
  primary,
  secondary,
  footer,
  align = 'center',
  scroll = true,
  contentStyle,
  backdrop,
  overlay,
  avoidKeyboard,
  linkSlot = 30,
}: Props) {
  const ob = useOB();
  const tr = useT();
  // A page keeps the step it opened on: the route changes as soon as a transition starts,
  // and the outgoing page must not shift while it slides away.
  const currentStep = useStepNumber();
  const [step] = useState(currentStep);
  const [path] = useState(usePathname());
  useEffect(() => {
    if (step < 1) return;
    const name = STEPS[step - 1].replace('/onboarding/', '');
    // Screen 10 has four versions (the tricky-text answer picks one): say which one was seen.
    const version = name === 'left-on-read' ? (['overthinking', 'reply-too-fast', 'left-on-read', 'glow-up'] as const).find((v) => path.endsWith(`/${v}`)) : undefined;
    track('onboarding_step_viewed', version ? { step: name, index: step, version } : { step: name, index: step });
    // Once per page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const link = secondary ?? (onSkip ? { label: tr.common.skip, onPress: onSkip } : undefined);

  const content = { paddingVertical: ob.space.lg, paddingHorizontal: ob.gutter };

  const body = (
    <>
      {/* Room for the progress bar, which the onboarding layout draws fixed on top. */}
      {step > 1 && !NO_PROGRESS.includes(STEPS[step - 1]) && <View style={{ height: ob.s(PROGRESS_HEIGHT) }} />}

      {header && (
        <View style={{ alignItems: 'center', paddingTop: step > 1 ? ob.space.xs : ob.space.md }}>
          <BrandHeader />
        </View>
      )}

      {scroll ? (
        <ScrollView
          style={{ flex: 1, marginHorizontal: -ob.gutter }}
          contentContainerStyle={[{ flexGrow: 1, justifyContent: align === 'center' ? 'center' : 'flex-start' }, content, contentStyle]}
          showsVerticalScrollIndicator={false}
          bounces={false}>
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1, paddingTop: ob.space.lg }, contentStyle]}>{children}</View>
      )}

      <View>
        {footer ?? <PrimaryButton label={primary.label} onPress={primary.onPress} locked={primary.locked} />}
        <View style={{ height: ob.s(linkSlot), justifyContent: 'center' }}>
          {link && <TextLink label={link.label} prefix={'prefix' in link ? link.prefix : undefined} underline={link.underline} onPress={link.onPress} />}
        </View>
      </View>
    </>
  );

  return (
    <Screen background={background} gutterPt={ob.gutter} backdrop={backdrop} overlay={overlay}>
      {avoidKeyboard ? (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          {body}
        </KeyboardAvoidingView>
      ) : (
        body
      )}
    </Screen>
  );
}
