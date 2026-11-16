import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { backgroundUri } from '@/lib/imagekit';
import { useTheme } from '@/theme';

type Props = {
  children: ReactNode;
  /** `hero` adds the center glow and orbit lines (big moments). */
  background?: 'soft' | 'hero';
  /** Horizontal padding in points. */
  gutterPt: number;
  /** Optional animated layer between the background image and the content. */
  backdrop?: ReactNode;
  /** Optional layer over the content (lets touches through where it has nothing). */
  overlay?: ReactNode;
};

/** Full-screen shell: themed background image from ImageKit + safe-area padding. */
export function Screen({ children, background = 'soft', gutterPt, backdrop, overlay }: Props) {
  const t = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.root, { backgroundColor: t.surfacePage }]}>
      <Image
        source={{ uri: backgroundUri(background, t.scheme) }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        cachePolicy="memory-disk"
      />
      {backdrop}
      <View style={[styles.content, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom - 22, 10), paddingHorizontal: gutterPt }]}>
        {children}
      </View>
      {overlay}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flex: 1 },
});
