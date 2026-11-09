import { Redirect, type Href } from 'expo-router';
import { useState } from 'react';

import { isOnboardingDone } from '@/components/onboarding/answers';
import { resumeScreen } from '@/components/onboarding/steps';
import { consumeReopenSettings } from '@/i18n';

export default function Index() {
  // Decided once per launch.
  const [target] = useState<Href>(() => {
    if (!isOnboardingDone()) return resumeScreen();
    return consumeReopenSettings() ? ('/settings' as Href) : '/home';
  });
  return <Redirect href={target} />;
}
