import { useLocalSearchParams } from 'expo-router';

import { Paywall, type PaywallFrom } from '@/components/Paywall';

const FROM: PaywallFrom[] = ['settings', 'limit', 'tool', 'mood', 'keyboard', 'other'];

/**
 * Flittry Plus from inside the app: Settings → Upgrade, a Plus tool or mood, the free limit.
 * `from` says where it was opened (for analytics only). Closes back to where the user was.
 */
export default function AppPaywall() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  return <Paywall inApp from={FROM.includes(from as PaywallFrom) ? (from as PaywallFrom) : 'other'} />;
}
