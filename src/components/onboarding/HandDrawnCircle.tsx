import { useEffect } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/**
 * Pen-style loop: a slightly wobbly ellipse whose end overshoots its start,
 * drawn in a 120×60 box and stretched over the word it circles.
 */
const LOOP = 'M 30 9 C 62 1, 108 4, 114 26 C 119 45, 84 56, 54 54 C 22 52, 3 41, 7 25 C 10 12, 34 5, 62 6';
/** Approximate path length (viewBox units), used for the dash "drawing" trick. */
const LENGTH = 340;

type Props = {
  /** Delay before the pen starts, in ms. */
  delay?: number;
  style?: ViewStyle;
};

/**
 * A pink→violet hand-drawn circle that the pen draws once, then stays. Static (fully
 * drawn) with Reduce Motion. Place it absolutely over the word (it fills its box).
 */
export function HandDrawnCircle({ delay = 600, style }: Props) {
  const reduceMotion = useReducedMotion();
  const offset = useSharedValue(reduceMotion ? 0 : LENGTH);

  useEffect(() => {
    if (reduceMotion) return;
    offset.value = withDelay(delay, withTiming(0, { duration: 900, easing: Easing.inOut(Easing.cubic) }));
  }, [offset, delay, reduceMotion]);

  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: offset.value }));

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 120 60" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="marker" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#F27BC8" />
            <Stop offset="0.55" stopColor="#E070C8" />
            <Stop offset="1" stopColor="#9C7CF7" />
          </LinearGradient>
        </Defs>
        <AnimatedPath
          d={LOOP}
          fill="none"
          stroke="url(#marker)"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={LENGTH}
          animatedProps={animatedProps}
        />
      </Svg>
    </View>
  );
}
