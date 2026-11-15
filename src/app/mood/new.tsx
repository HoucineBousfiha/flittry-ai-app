import { Redirect } from 'expo-router';

import { MoodCreator } from '@/components/moods/MoodCreator';
import { usePlan } from '@/lib/purchases';

/**
 * The mood creator (Home's +, Your moods, the keyboard's Create). Custom moods are a Flittry Plus
 * feature: without it, the paywall opens instead. While the plan isn't known yet (offline), the
 * creator opens; saving is checked by the backend anyway.
 */
export default function NewMood() {
  const { plus, known } = usePlan();
  if (known && !plus) return <Redirect href="/paywall" />;
  return <MoodCreator />;
}
