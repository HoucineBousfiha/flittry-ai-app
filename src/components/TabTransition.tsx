import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from 'react';
import { useWindowDimensions, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { DIR } from '@/i18n';

const DURATION = 240;

type SlideStyle = ReturnType<typeof useAnimatedStyle<ViewStyle>>;
const SlideContext = createContext<SlideStyle | null>(null);

/** Each tab's "park off to the side", so the tab that opens can park the others (hidden by then). */
const parkers = new Map<number, () => void>();

/**
 * A quick sideways slide when a tab opens (no fade: see the glass note below). The native tab bar switches screens instantly, so the
 * screen animates itself: the first tab comes in from the start side, the next ones from the end
 * side (mirrored in Arabic). Only the content moves (`TabSlide`); the screen's background stays
 * still, so nothing behind it ever shows. When a tab opens, the other tabs' content is parked at
 * the start position (unseen, they're hidden by then), so it never flashes in place before
 * sliding. Not when the tab is left: a screen opened over it (Chat Memory's How it works, the
 * paywall, Profile) leaves it in view while it slides up, and it must not move. Off with Reduce
 * Motion and on the first appearance.
 */
export function TabTransition({ index, children }: { index: number; children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  const offset = (index === 0 ? -1 : 1) * DIR * Math.min(56, width * 0.14);
  const x = useSharedValue(0);
  const first = useRef(true);

  useEffect(() => {
    parkers.set(index, () => {
      if (!reduceMotion) x.set(offset);
    });
    return () => {
      parkers.delete(index);
    };
  }, [index, reduceMotion, offset, x]);

  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
      } else if (!reduceMotion) {
        x.set(withTiming(0, { duration: DURATION, easing: Easing.out(Easing.cubic) }));
      }
      // The other tabs, hidden now: parked off to the side, ready for their next slide in.
      parkers.forEach((park, tab) => tab !== index && park());
    }, [reduceMotion, x, index]),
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
