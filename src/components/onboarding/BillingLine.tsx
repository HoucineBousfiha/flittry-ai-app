import { View } from 'react-native';

import { useT } from '@/i18n';
import { paywallPrices, usePlan } from '@/lib/purchases';
import { Fonts, useTheme } from '@/theme';

import { useOB } from './tokens';
import { Text } from '@/components/AppText';

/**
 * What the user will pay, said plainly next to every button that leads to a purchase (App Store
 * 3.1.2(c): Flittry was rejected because the trial didn't make the renewing payment clear,
 * 2026-12-02). The billed amount, in the App Store's own price and currency, is the biggest price
 * on the line ("$19.99/year"); the free trial and the automatic renewal come under it, smaller.
 */
/**
 * `compact`: one line (the paywall, where the plan cards already show the prices big): the billed
 * amount in bold, then the trial and the renewal, smaller.
 */
export function BillingLine({ plan = 'yearly', compact = false }: { plan?: 'yearly' | 'weekly'; compact?: boolean }) {
  const t = useTheme();
  const ob = useOB();
  const tr = useT();
  const { packages } = usePlan();
  const prices = paywallPrices(packages);
  const p = tr.paywall;
  const billed = plan === 'yearly' ? p.billedYearly(prices.yearly) : p.billedPerWeek(prices.weekly);
  const then = plan === 'yearly' ? p.afterTrial : p.weeklyRenews;
  if (compact) {
    return (
      <Text numberOfLines={2} style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(13.5), lineHeight: ob.s(19), color: t.inkMuted, textAlign: 'center' }}>
        <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(16), color: t.ink }}>{billed}</Text>
        {`  ·  ${then}`}
      </Text>
    );
  }
  return (
    <View style={{ alignItems: 'center', gap: ob.s(2) }}>
      <Text style={{ fontFamily: Fonts.displayBold, fontSize: ob.s(19), lineHeight: ob.s(25), color: t.ink, textAlign: 'center' }}>
        {plan === 'yearly' ? p.billedYearly(prices.yearly) : p.billedPerWeek(prices.weekly)}
      </Text>
      <Text style={{ fontFamily: Fonts.bodySemi, fontSize: ob.s(13.5), lineHeight: ob.s(18), color: t.inkMuted, textAlign: 'center' }}>{plan === 'yearly' ? p.afterTrial : p.weeklyRenews}</Text>
    </View>
  );
}
