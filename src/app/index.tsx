import { Redirect } from 'expo-router';

import { isOnboardingDone } from '@/components/onboarding/answers';
import { resumeScreen } from '@/components/onboarding/steps';

export default function Index() {
  return <Redirect href={isOnboardingDone() ? '/home' : resumeScreen()} />;
}
