import type { ComponentProps } from 'react';
import { Text as RNText, TextInput as RNTextInput } from 'react-native';

/**
 * Text follows the iPhone's text size (Settings → Display & Brightness → Text Size, and the larger
 * Accessibility sizes) up to this much bigger, so it helps people who need bigger text without
 * breaking the fixed-size pills, buttons and cards. Every screen uses these instead of React
 * Native's own (M11 accessibility, 2026-11-16); `Animated.Text` passes it too.
 */
export const MAX_FONT_SCALE = 1.3;

/** React Native's Text, capped at `MAX_FONT_SCALE` (a screen may still pass its own). The ref is a prop (React 19). */
export function Text(props: ComponentProps<typeof RNText>) {
  return <RNText maxFontSizeMultiplier={MAX_FONT_SCALE} {...props} />;
}
/** The instance type, as before (`useRef<Text>`). */
// eslint-disable-next-line @typescript-eslint/no-redeclare -- the component and its instance type share the name, like React Native's
export type Text = RNText;

/** React Native's TextInput, capped at `MAX_FONT_SCALE`. */
export function TextInput(props: ComponentProps<typeof RNTextInput>) {
  return <RNTextInput maxFontSizeMultiplier={MAX_FONT_SCALE} {...props} />;
}
/** The instance type, as before (`useRef<TextInput>` and `.focus()`). */
// eslint-disable-next-line @typescript-eslint/no-redeclare -- the component and its instance type share the name, like React Native's
export type TextInput = RNTextInput;
