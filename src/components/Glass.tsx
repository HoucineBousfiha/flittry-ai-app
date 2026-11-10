import { GlassView } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';

import { LIQUID_GLASS } from '@/components/onboarding/tokens';
import { useTheme } from '@/theme';

/** Liquid Glass on iOS 26+, the frosted style before. */
export function Glass({ style, tint, interactive, children }: { style?: ViewStyle; tint?: string; interactive?: boolean; children?: ReactNode }) {
  const t = useTheme();
  if (LIQUID_GLASS) {
    return (
      <GlassView glassEffectStyle="regular" colorScheme={t.scheme} tintColor={tint} isInteractive={interactive} style={style}>
        {children}
      </GlassView>
    );
  }
  return <View style={[{ backgroundColor: tint ?? t.glass, borderWidth: 1.5, borderColor: t.glassBorder, boxShadow: t.glassShadow }, style]}>{children}</View>;
}
