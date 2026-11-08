import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, useColorScheme } from 'react-native';
import { Colors, Fonts, Radius, Shadows } from '../../tokens/theme';

type Props = {
  label: string;
  onPress: () => void;
  /** Use 'primary' once per screen. */
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
};

/** Pill button that behaves like a soft keyboard key: raised at rest, sinks when pressed. */
export function KeyButton({ label, onPress, variant = 'secondary', disabled }: Props) {
  const c = Colors[useColorScheme() ?? 'light'];
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);

  const primary = variant === 'primary';

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPressIn={() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: primary ? c.violetDeep : c.surfaceRaised },
        pressed ? Shadows.keyPressed : Shadows.keyRest,
        pressed && !reduceMotion && { transform: [{ translateY: 3 }] },
        disabled && { opacity: 0.5 },
      ]}>
      <Text style={[styles.label, { color: primary ? c.onPrimary : c.ink }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: Radius.pill,
    paddingVertical: 16,
    paddingHorizontal: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontFamily: Fonts.display, fontSize: 18, lineHeight: 24 },
});
