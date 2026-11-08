import { Image } from 'expo-image';
import { View, type ViewStyle } from 'react-native';

import { wordmarkUri } from '@/lib/imagekit';
import { useTheme } from '@/theme';

/**
 * 3D glossy "Flittry" wordmark with its sparkle, one file per theme
 * (design/Flittry Logo Kit/wordmark → ImageKit /flittry/brand/wordmark-3d[-dark].png).
 * The files have 41 px of empty margin; ImageKit trims it so `width` is the visible logo.
 */
const ASPECT = 1886 / 575;
/**
 * The sparkle sits on the right, so the letters are 3.3% left of the box center
 * (letters span 10–1752 of 1886 px). We shift by that so the word itself is centered.
 */
const OPTICAL_SHIFT = (1886 / 2 - (10 + 1752) / 2) / 1886;

type Props = {
  /** Visible logo width in points (sparkle included). */
  width: number;
  style?: ViewStyle;
};

/**
 * The Flittry text logo, never tinted (tinting would flatten the 3D shading).
 */
export function Wordmark({ width, style }: Props) {
  const t = useTheme();
  const height = width / ASPECT;
  return (
    <View
      style={[{ width, height, transform: [{ translateX: width * OPTICAL_SHIFT }] }, style]}
      accessibilityRole="image"
      accessibilityLabel="Flittry">
      <Image source={{ uri: wordmarkUri(t.scheme) }} style={{ width, height }} contentFit="contain" cachePolicy="memory-disk" />
    </View>
  );
}
