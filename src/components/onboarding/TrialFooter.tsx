import { View } from 'react-native';

import { BillingLine } from './BillingLine';
import { PrimaryButton } from './Buttons';
import { useOB } from './tokens';

/**
 * Footer for the screens before the paywall ("You're all set", the trial reminder): what the
 * yearly plan costs after its free trial (the billed amount first, App Store 3.1.2(c)), then the
 * button. No "$0.00" anywhere: the button says Continue.
 */
export function TrialFooter({ onPress, label }: { onPress: () => void; label: string }) {
  const ob = useOB();
  return (
    <View>
      <View style={{ marginBottom: ob.space.sm }}>
        <BillingLine plan="yearly" />
      </View>
      <PrimaryButton label={label} onPress={onPress} />
    </View>
  );
}
