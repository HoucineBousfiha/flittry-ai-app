import { Stack, usePathname } from 'expo-router';
import { View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProgressHeader } from '@/components/onboarding/ProgressHeader';
import { NO_PROGRESS, TOTAL_STEPS, useStepNumber } from '@/components/onboarding/steps';
import { useOB } from '@/components/onboarding/tokens';

/**
 * Onboarding navigator. The progress bar lives here, above the stack, so it stays
 * fixed while pages slide in and out (screen 1 has none).
 */
export default function OnboardingLayout() {
  const insets = useSafeAreaInsets();
  const ob = useOB();
  const step = useStepNumber();
  const path = usePathname();

  return (
    <View style={{ flex: 1 }}>
      {/* No swipe-back: it steals the hold-and-slide on the space bar. The back arrow stays. */}
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', gestureEnabled: false }} />
      {step > 1 && !NO_PROGRESS.includes(path) && (
        <Animated.View
          entering={FadeIn.duration(250)}
          exiting={FadeOut.duration(200)}
          pointerEvents="box-none"
          style={{ position: 'absolute', top: insets.top, left: ob.gutter, right: ob.gutter }}>
          <ProgressHeader step={step} total={TOTAL_STEPS} />
        </Animated.View>
      )}
    </View>
  );
}
