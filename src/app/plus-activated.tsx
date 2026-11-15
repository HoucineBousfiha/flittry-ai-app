import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { PlusSuccess } from '@/components/PlusSuccess';

/** "Subscription activated" on its own: after Settings → Restore purchases. Continue closes it. */
export default function PlusActivated() {
  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, []);
  return <PlusSuccess onContinue={() => (router.canGoBack() ? router.back() : router.replace('/home'))} />;
}
