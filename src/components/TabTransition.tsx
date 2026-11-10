import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, type ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { DIR } from '@/i18n';

const DURATION = 240;

/**
 * A quick sideways slide when a tab opens. The native tab bar switches screens instantly, so the
 * screen animates itself: the first tab comes in from the start side, the next ones from the end
 * side (mirrored in Arabic). When the tab is left it's parked at its start position (unseen, the
 * tab is hidden by then), so it never flashes in place before sliding. Off with Reduce Motion and
 * on the first appearance.
 */
export function TabTransition({ index, children }: { index: number; children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  const offset = (index === 0 ? -1 : 1) * DIR * Math.min(56, width * 0.14);
  const x = useSharedValue(0);
  const opacity = useSharedValue(1);
  const first = useRef(true);

  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
      } else if (!reduceMotion) {
        x.set(withTiming(0, { duration: DURATION, easing: Easing.out(Easing.cubic) }));
        opacity.set(withTiming(1, { duration: DURATION * 0.75 }));
      }
      // Leaving: park off to the side, ready for the next slide in.
      return () => {
        if (reduceMotion) return;
        x.set(offset);
        opacity.set(0.2);
      };
    }, [reduceMotion, offset, x, opacity]),
  );

  const style = useAnimatedStyle(() => ({ flex: 1, opacity: opacity.value, transform: [{ translateX: x.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}
