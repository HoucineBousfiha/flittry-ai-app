import { Redirect } from 'expo-router';

import { isOnboardingDone } from '@/components/onboarding/answers';

export default function Index() {
  return <Redirect href={isOnboardingDone() ? '/home' : '/onboarding/get-started'} />;
}
