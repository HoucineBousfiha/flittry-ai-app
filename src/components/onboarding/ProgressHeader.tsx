import { GlassView } from 'expo-glass-effect';
import { usePathname } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { isRTL, useT } from '@/i18n';
import { useTheme } from '@/theme';

import { goBack } from './steps';
import { LIQUID_GLASS, useOB } from './tokens';

const Surface = LIQUID_GLASS ? GlassView : View;

type Props = { step: number; total: number };

/** Height of the progress row; pages leave this much room at the top. */
export const PROGRESS_HEIGHT = 44;

/**
 * Back + progress track. Rendered once by the onboarding layout (not per page), so it
 * stays fixed while pages slide; the fill animates to the new step.
 * No visible counter; VoiceOver reads the step.
 */
export function ProgressHeader({ step, total }: Props) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const path = usePathname();
  const reduceMotion = useReducedMotion();
  const target = Math.max(step / total, 0.04);
  const pct = useSharedValue(target);
  const back = ob.s(38);

  useEffect(() => {
    pct.value = reduceMotion ? target : withTiming(target, { duration: 450, easing: Easing.out(Easing.cubic) });
  }, [pct, target, reduceMotion]);

  const fill = useAnimatedStyle(() => ({ width: `${pct.value * 100}%` }));

  return (
    <View style={{ height: ob.s(PROGRESS_HEIGHT), flexDirection: 'row', alignItems: 'center', gap: ob.space.md }}>
      {/* Liquid Glass circle (iOS 26+), frosted card style on older systems */}
      <Surface
        {...(LIQUID_GLASS ? { isInteractive: true } : {})}
        style={[
          { width: back, height: back, borderRadius: back / 2 },
          LIQUID_GLASS ? null : { backgroundColor: t.glass, borderWidth: 1.5, borderColor: t.glassBorder, boxShadow: t.rowShadow },
        ]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr.common.back}
          hitSlop={8}
          onPress={() => goBack(path)}
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <SymbolView name={isRTL ? 'chevron.right' : 'chevron.left'} size={ob.s(17)} weight="semibold" tintColor={t.ink} />
        </Pressable>
      </Surface>

      <View
        accessibilityRole="progressbar"
        accessibilityLabel={tr.common.stepOf(step, total)}
        accessibilityValue={{ min: 0, max: total, now: step }}
        style={{ flex: 1, height: ob.s(6), borderRadius: 999, backgroundColor: t.scheme === 'dark' ? 'rgba(203,178,249,0.16)' : 'rgba(122,77,240,0.12)' }}>
        <Animated.View style={[{ height: '100%', borderRadius: 999, backgroundImage: t.primaryGradient }, fill]} />
      </View>
    </View>
  );
}
