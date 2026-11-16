import { Pressable, StyleSheet, type ViewStyle } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Fonts, tracking, useTheme } from '@/theme';

import { useOB } from './tokens';
import { MAX_FONT_SCALE, Text } from '@/components/AppText';

type ButtonProps = { label: string; onPress?: () => void; style?: ViewStyle };

type PrimaryProps = ButtonProps & {
  /** The same button in gray, not pressable; the label tells the user what to do first. */
  locked?: boolean;
};

/** The one primary button of every onboarding screen: violet soft key that sinks on press. */
export function PrimaryButton({ label, onPress, locked, style }: PrimaryProps) {
  const t = useTheme();
  const ob = useOB();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!locked }}
      disabled={locked}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          height: ob.button.height,
          backgroundImage: locked ? t.lockedGradient : t.primaryGradient,
          borderColor: locked ? t.lockedBorder : t.primaryBorder,
          boxShadow: locked
            ? t.lockedShadow
            : pressed
              ? 'inset 0 3px 6px rgba(40,20,140,0.35), 0 1px 0 #4A2BCB, 0 4px 10px rgba(91,57,227,0.25)'
              : t.primaryShadow,
          transform: [{ translateY: pressed ? 3 : 0 }],
        },
        style,
      ]}>
      {/* Remounts on each new label, so a changing hint fades in. */}
      <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE}
        key={label}
        entering={locked ? FadeIn.duration(180) : undefined}
        style={[styles.label, { color: t.onPrimary, fontSize: ob.button.label }]}
        numberOfLines={1}
        adjustsFontSizeToFit>
        {label}
      </Animated.Text>
    </Pressable>
  );
}

/** Outlined secondary button (e.g. Share): same height and lip as the primary one. */
export function SecondaryButton({ label, onPress, style }: ButtonProps) {
  const t = useTheme();
  const ob = useOB();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          height: ob.button.height,
          borderColor: t.accent,
          borderWidth: 1.2,
          backgroundColor: t.bubble,
          // Same raised lip as the primary key, so the two sit on one line side by side.
          boxShadow: pressed ? `0 1px 0 ${t.accent}` : `inset 0 2px 1px rgba(255,255,255,0.6), 0 4px 0 ${t.accent}, 0 12px 22px rgba(91,57,227,0.16)`,
          transform: [{ translateY: pressed ? 3 : 0 }],
        },
        style,
      ]}>
      <Text style={[styles.label, { color: t.accent, fontSize: ob.button.label }]}>{label}</Text>
    </Pressable>
  );
}

type LinkProps = {
  label: string;
  /** Muted lead-in before the link, e.g. "Already have an account?" */
  prefix?: string;
  onPress?: () => void;
  underline?: boolean;
  size?: number;
  style?: ViewStyle;
};

/** Text link: under the main button ("Maybe later") and the top-right "Skip". */
export function TextLink({ label, prefix, onPress, underline, size, style }: LinkProps) {
  const t = useTheme();
  const ob = useOB();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={prefix ? `${prefix} ${label}` : label}
      onPress={onPress}
      hitSlop={14}
      style={[{ paddingVertical: 6, paddingHorizontal: 10 }, style]}>
      <Text style={{ fontFamily: Fonts.body, fontSize: size ?? ob.link.size, color: t.inkMuted, textAlign: 'center' }}>
        {prefix ? `${prefix} ` : ''}
        <Text
          style={{
            fontFamily: prefix ? Fonts.bodyBold : Fonts.bodySemi,
            color: t.accent,
            textDecorationLine: underline ? 'underline' : 'none',
          }}>
          {label}
        </Text>
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  label: { fontFamily: Fonts.display, letterSpacing: tracking(0.2) },
});
