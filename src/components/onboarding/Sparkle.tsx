import { SymbolView } from 'expo-symbols';
import type { ViewStyle } from 'react-native';

type Props = { size: number; color: string; style?: ViewStyle };

/** The four-point AI sparkle (SF Symbol). */
export function Sparkle({ size, color, style }: Props) {
  return <SymbolView name="sparkle" size={size} tintColor={color} weight="bold" style={[{ width: size, height: size }, style]} />;
}
