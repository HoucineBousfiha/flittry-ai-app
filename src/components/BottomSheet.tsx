import { useCallback, useEffect, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { useOB } from '@/components/onboarding/tokens';
import { useTheme } from '@/theme';

/**
 * Flittry's bottom sheet (sign-in, reports): slides up over a dim layer that fades, swipe down or tap
 * outside to close, stays above the keyboard. `children` gets `dismiss`, which slides it away first.
 */
export function BottomSheet({ visible, onClose, closeLabel, children }: { visible: boolean; onClose: () => void; closeLabel: string; children: (dismiss: () => void) => ReactNode }) {
  const t = useTheme();
  const ob = useOB();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

  // The dim layer fades while the sheet slides (the Modal's own "slide" moved both together, and
  // left the screen undimmed behind the sheet's rounded corners). 0 = hidden, 1 = open.
  const shown = useSharedValue(0);
  /** How far the sheet is dragged down, and its height (to slide it fully off screen). */
  const drag = useSharedValue(0);
  const height = useSharedValue(900);

  useEffect(() => {
    if (!visible) return;
    drag.set(0);
    shown.set(0);
    shown.set(reduceMotion ? withTiming(1, { duration: 160 }) : withSpring(1, { damping: 24, stiffness: 240, mass: 0.9 }));
  }, [visible, reduceMotion, shown, drag]);

  /** Slides the sheet away, then tells the parent (backdrop tap, swipe down, Close, Android back). */
  const dismiss = useCallback(() => {
    shown.set(
      withTiming(0, { duration: 220 }, (done) => {
        'worklet';
        if (done) scheduleOnRN(onClose);
      }),
    );
  }, [shown, onClose]);

  // Swipe down to close: only downward moves start it, so taps on the buttons still work.
  const pan = usePanGesture({
    activeOffsetY: 8,
    failOffsetX: [-20, 20],
    onUpdate: (e) => {
      'worklet';
      drag.set(Math.max(0, e.translationY));
    },
    onDeactivate: (e) => {
      'worklet';
      if (drag.get() > Math.min(140, height.get() / 3) || e.velocityY > 900) {
        // Hand the drag over to the slide-out, from where the finger left it.
        shown.set(1 - drag.get() / height.get());
        drag.set(0);
        shown.set(
          withTiming(0, { duration: 180 }, (done) => {
            'worklet';
            if (done) scheduleOnRN(onClose);
          }),
        );
      } else {
        drag.set(withSpring(0, { damping: 22, stiffness: 260 }));
      }
    },
  });

  const backdropStyle = useAnimatedStyle(() => ({ opacity: shown.get() * (1 - Math.min(1, drag.get() / height.get())) }));
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - shown.get()) * height.get() + drag.get() }] }));

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={dismiss}>
      {/* Gestures inside a Modal need their own root on iOS. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: t.scrim }, backdropStyle]}>
          <Pressable accessibilityRole="button" accessibilityLabel={closeLabel} onPress={dismiss} style={{ flex: 1 }} />
        </Animated.View>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }} pointerEvents="box-none">
          <GestureDetector gesture={pan}>
            <Animated.View
              onLayout={(e) => height.set(e.nativeEvent.layout.height)}
              style={[
                {
                  paddingTop: ob.space.sm,
                  paddingHorizontal: ob.gutter,
                  // Just clear of the home indicator: the sheet ends where its content ends.
                  paddingBottom: Math.max(insets.bottom, ob.space.md) + ob.space.xs,
                  borderTopLeftRadius: ob.s(32),
                  borderTopRightRadius: ob.s(32),
                  borderCurve: 'continuous',
                  backgroundColor: t.surfacePage,
                  boxShadow: '0 -8px 30px rgba(40,20,120,0.18)',
                },
                sheetStyle,
              ]}>
              {/* The grab handle, with room around it so it's easy to catch. */}
              <View style={{ alignSelf: 'center', paddingVertical: ob.space.sm, marginBottom: ob.space.xs }}>
                <View style={{ width: ob.s(40), height: 5, borderRadius: 3, backgroundColor: t.divider }} />
              </View>
              {children(dismiss)}
            </Animated.View>
          </GestureDetector>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}
