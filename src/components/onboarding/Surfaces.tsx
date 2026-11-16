import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Fonts, useTheme } from '@/theme';

import { useOB } from './tokens';
import { Text } from '@/components/AppText';

type SFName = SymbolViewProps['name'];

/** Frosted glass card. */
export function GlassCard({ children, radius, style }: { children: ReactNode; radius?: number; style?: ViewStyle }) {
  const t = useTheme();
  const ob = useOB();
  return (
    <View
      style={[
        {
          backgroundColor: t.glass,
          borderColor: t.glassBorder,
          borderWidth: 1.5,
          borderRadius: radius ?? ob.card.radius,
          boxShadow: t.glassShadow,
        },
        style,
      ]}>
      {children}
    </View>
  );
}

/** Filled violet check badge. */
export function CheckBadge({ size = 24, inverted }: { size?: number; inverted?: boolean }) {
  const t = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: inverted ? '#FFFFFF' : t.violetDeep,
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: inverted ? undefined : '0 2px 6px rgba(91,57,227,0.35)',
      }}>
      <SymbolView name="checkmark" size={size * 0.5} weight="bold" tintColor={inverted ? t.violetDeep : '#FFFFFF'} />
    </View>
  );
}

/** Empty radio circle. */
export function Radio({ size = 22 }: { size?: number }) {
  const t = useTheme();
  return <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.4, borderColor: t.radio }} />;
}

type OptionRowProps = {
  label: string;
  selected?: boolean;
  /** Right side: check/radio, nothing, or a custom node via `right`. */
  control?: 'check' | 'none';
  /** Taller row (e.g. with a sub-label). */
  tall?: boolean;
  /** Shorter row for long lists (e.g. 6 languages). */
  compact?: boolean;
  left?: ReactNode;
  right?: ReactNode;
  children?: ReactNode;
  labelStyle?: TextStyle;
  onPress?: () => void;
  style?: ViewStyle;
};

/** Frosted option row, shared by all single and multi choice questions. */
export function OptionRow({ label, selected, control = 'check', tall, compact, left, right, children, labelStyle, onPress, style }: OptionRowProps) {
  const t = useTheme();
  const ob = useOB();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.row,
        {
          height: tall ? ob.row.height * 1.18 : compact ? ob.row.compact : ob.row.height,
          borderRadius: ob.row.radius,
          paddingHorizontal: ob.row.padding,
          gap: ob.space.md,
          backgroundColor: t.row,
          borderColor: selected ? t.rowSelectedBorder : t.rowBorder,
          borderWidth: selected ? 1.6 : 1.2,
          boxShadow: selected ? '0 6px 18px rgba(122,77,240,0.22), inset 0 1px 0 rgba(255,255,255,0.9)' : t.rowShadow,
        },
        style,
      ]}>
      {left}
      {children ?? (
        <Text style={[styles.rowLabel, { color: t.ink, fontSize: ob.row.label }, labelStyle]} numberOfLines={1} adjustsFontSizeToFit>
          {label}
        </Text>
      )}
      {right ?? (control === 'check' ? selected ? <CheckBadge size={24} /> : <Radio size={22} /> : null)}
    </Pressable>
  );
}

/** Ring with a small gem, in the SF Symbols line style (SF Symbols has no ring). */
function RingIcon({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      <Circle cx={12} cy={15.2} r={6.6} />
      <Path d="M9.6 2.5h4.8l2 2.4L12 8.6 7.6 4.9z" />
    </Svg>
  );
}

type ChipProps = { label: string; icon: SFName | 'ring'; selected?: boolean; onPress?: () => void };

/** Multi-select pill chip. */
export function Chip({ label, icon, selected, onPress }: ChipProps) {
  const t = useTheme();
  const ob = useOB();
  const h = ob.chip.height;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.chip,
        {
          height: h,
          paddingHorizontal: h * 0.32,
          gap: h * 0.18,
          backgroundColor: selected ? t.violetDeep : t.row,
          borderColor: selected ? '#7C5CF0' : t.rowBorder,
          backgroundImage: selected ? t.primaryGradient : undefined,
          boxShadow: selected ? 'inset 0 1px 1px rgba(255,255,255,0.3), 0 3px 0 #4A2BCB, 0 8px 16px rgba(91,57,227,0.25)' : t.rowShadow,
        },
      ]}>
      {selected ? (
        <CheckBadge size={h * 0.45} inverted />
      ) : icon === 'ring' ? (
        <RingIcon size={h * 0.5} color={t.icon} />
      ) : (
        <SymbolView name={icon} size={h * 0.45} tintColor={t.icon} />
      )}
      <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.chip.label, color: selected ? '#FFFFFF' : t.ink }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  rowLabel: { flex: 1, fontFamily: Fonts.bodyBold },
  // flexGrow: chips share a row's spare width, so each row reaches the edge.
  chip: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 999, borderWidth: 1.2 },
});
