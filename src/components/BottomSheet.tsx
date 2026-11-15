import { useCallback, useEffect, type ReactElement, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { useOB } from '@/components/onboarding/tokens';
import { useTheme } from '@/theme';

/**
 * Flittry's bottom sheet (sign-in, reports, Write): slides up over a dim layer that fades, swipe down
 * or tap outside to close, stays above the keyboard. `children` gets `dismiss`, which slides it away
 * first. `maxHeight`: the sheet stops growing there (its content scrolls itself). `dragFromHandle`:
 * only the handle (and `header`) drag it down, so a scroll inside never closes it.
 */
export function BottomSheet({
  visible,
  onClose,
  closeLabel,
  children,
  maxHeight,
  dragFromHandle,
  header,
}: {
  visible: boolean;
  onClose: () => void;
  closeLabel: string;
  children: (dismiss: () => void) => ReactNode;
  maxHeight?: number;
  dragFromHandle?: boolean;
  /** Drawn under the handle and draggable with it (with `dragFromHandle`). Gets `dismiss`. */
  header?: (dismiss: () => void) => ReactNode;
}) {
  const t = useTheme();
  const ob = useOB();
  const insets = useSafeAreaInsets();
  // The phone's own bottom inset (the home indicator). In a tab, `insets.bottom` also counts the tab
  // bar, which the sheet covers: it left a strip of empty space under the content.
  const homeIndicator = initialWindowMetrics?.insets.bottom ?? insets.bottom;
  /** Room under the content: just clear of the home indicator, the sheet ends where its content ends. */
  const bottomPad = Math.max(homeIndicator, ob.space.md) + ob.space.xs;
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
          <Draggable gesture={pan} active={!dragFromHandle}>
            <Animated.View
              onLayout={(e) => height.set(e.nativeEvent.layout.height)}
              style={[
                {
                  paddingTop: ob.space.sm,
                  paddingHorizontal: ob.gutter,
                  // Just clear of the home indicator: the sheet ends where its content ends.
                  paddingBottom: bottomPad,
                  borderTopLeftRadius: ob.s(32),
                  borderTopRightRadius: ob.s(32),
                  borderCurve: 'continuous',
                  backgroundColor: t.surfacePage,
                  boxShadow: '0 -8px 30px rgba(40,20,120,0.18)',
                },
                sheetStyle,
              ]}>
              {/* The height limit sits here, on a view without padding: on the padded sheet itself,
                  the layout took the padding off twice and squeezed a scrolling child (empty space
                  at the bottom, its content cut). */}
              <View style={maxHeight ? { maxHeight: maxHeight - ob.space.sm - bottomPad } : undefined}>
              <Draggable gesture={pan} active={!!dragFromHandle}>
                <View>
                  {/* The grab handle, with room around it so it's easy to catch. */}
                  <View style={{ alignSelf: 'center', paddingVertical: ob.space.sm, marginBottom: ob.space.xs }}>
                    <View style={{ width: ob.s(40), height: 5, borderRadius: 3, backgroundColor: t.divider }} />
                  </View>
                  {header?.(dismiss)}
                </View>
              </Draggable>
              {children(dismiss)}
              </View>
            </Animated.View>
          </Draggable>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** The swipe-down gesture on `children` when `active`; plain `children` otherwise (one place at a time). */
function Draggable({ gesture, active, children }: { gesture: ReturnType<typeof usePanGesture>; active: boolean; children: ReactElement }) {
  return active ? <GestureDetector gesture={gesture}>{children}</GestureDetector> : children;
}
