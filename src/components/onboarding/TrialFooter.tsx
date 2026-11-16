import { SymbolView } from 'expo-symbols';
import { View } from 'react-native';

import { useT } from '@/i18n';
import { Fonts, useTheme } from '@/theme';

import { PrimaryButton } from './Buttons';
import { useOB } from './tokens';
import { YEARLY_PRICE } from '@/lib/plans';
import { Text } from '@/components/AppText';

/** Footer for the trial screens: "No payment due now", the button, and the yearly price. */
export function TrialFooter({ onPress, label }: { onPress: () => void; label: string }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  return (
    <View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: ob.s(5), marginBottom: ob.space.sm }}>
        <SymbolView name="checkmark" size={ob.s(12)} weight="bold" tintColor={t.accent} />
        <Text style={{ fontFamily: Fonts.bodyBold, fontSize: ob.caption.size + 0.5, color: t.accent }}>{tr.trial.noPayment}</Text>
      </View>
      <PrimaryButton label={label} onPress={onPress} />
      <Text style={{ marginTop: ob.space.sm, fontFamily: Fonts.body, fontSize: ob.caption.size, color: t.inkMuted, textAlign: 'center' }}>{tr.trial.yearlyPrice('$' + YEARLY_PRICE)}</Text>
    </View>
  );
}
