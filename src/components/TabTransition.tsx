import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useRef, type ReactNode } from 'react';
import { useWindowDimensions, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { DIR } from '@/i18n';

const DURATION = 240;

type SlideStyle = ReturnType<typeof useAnimatedStyle<ViewStyle>>;
const SlideContext = createContext<SlideStyle | null>(null);

/**
 * A quick sideways slide when a tab opens (no fade: see the glass note below). The native tab bar switches screens instantly, so the
 * screen animates itself: the first tab comes in from the start side, the next ones from the end
 * side (mirrored in Arabic). Only the content moves (`TabSlide`); the screen's background stays
 * still, so nothing behind it ever shows. When the tab is left its content is parked at the start
 * position (unseen, the tab is hidden by then), so it never flashes in place before sliding. Off
 * with Reduce Motion and on the first appearance.
 */
export function TabTransition({ index, children }: { index: number; children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  const offset = (index === 0 ? -1 : 1) * DIR * Math.min(56, width * 0.14);
  const x = useSharedValue(0);
  const first = useRef(true);

  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
      } else if (!reduceMotion) {
        x.set(withTiming(0, { duration: DURATION, easing: Easing.out(Easing.cubic) }));
      }
      // Leaving: park off to the side, ready for the next slide in.
      return () => {
        if (reduceMotion) return;
        x.set(offset);
      };
    }, [reduceMotion, offset, x]),
  );

  // Only a slide, never an opacity fade: Liquid Glass stops rendering under a parent with low
  // opacity and iOS didn't always bring it back (Home's mood card lost its glass after a tab
  // switch; Expo's glass-effect docs: no opacity below 1 on a GlassView or its parents).
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return <SlideContext.Provider value={style}>{children}</SlideContext.Provider>;
}

/**
 * The part of a tab screen that slides (everything but its background). Still outside a tab.
 * Not collapsable: iOS finds the screen's ScrollView through it, so tapping the open tab scrolls
 * back to the top (native tabs need the ScrollView first, and wrappers kept).
 */
export function TabSlide({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const slide = useContext(SlideContext);
  return (
    <Animated.View collapsable={false} style={[{ flex: 1 }, style, slide]}>
      {children}
    </Animated.View>
  );
}
