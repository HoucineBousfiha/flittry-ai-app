/**
 * Stack options that turn off swiping back: the on-screen back arrow is the only way back.
 * iOS 26 lets people swipe back from anywhere on the screen by default, so the full-screen
 * swipe is switched off as well as the edge swipe, and its touch area is reduced to nothing.
 */
export const NO_SWIPE_BACK = {
  gestureEnabled: false,
  fullScreenGestureEnabled: false,
  gestureResponseDistance: { start: 0, end: 0, top: 0, bottom: 0 },
} as const;
