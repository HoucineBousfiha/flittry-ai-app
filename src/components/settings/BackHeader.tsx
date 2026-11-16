import { SymbolView } from 'expo-symbols';
import { Pressable, View } from 'react-native';

import { Glass } from '@/components/Glass';
import { useOB } from '@/components/onboarding/tokens';
import { isRTL, useT } from '@/i18n';
import { Fonts, useTheme } from '@/theme';
import { Text } from '@/components/AppText';

/** A screen's top bar: the round back button and the title, centered (Settings' inner screens). */
export function BackHeader({ title, onBack }: { title: string; onBack: () => void }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const size = ob.s(42);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: ob.space.sm }}>
      <Pressable accessibilityRole="button" accessibilityLabel={tr.common.back} onPress={onBack} hitSlop={8}>
        <Glass interactive style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
          <SymbolView name={isRTL ? 'chevron.right' : 'chevron.left'} size={ob.s(17)} weight="semibold" tintColor={t.ink} />
        </Glass>
      </Pressable>
      <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, textAlign: 'center', fontFamily: Fonts.displayBold, fontSize: ob.s(24), color: t.ink }}>
        {title}
      </Text>
      <View style={{ width: size }} />
    </View>
  );
}
