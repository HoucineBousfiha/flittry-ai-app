import { Paywall } from '@/components/Paywall';

/**
 * Flittry Plus from inside the app: Settings → Upgrade, a Plus tool or mood, the keyboard
 * (`flittryaiapp://paywall`). Closes back to where the user was.
 */
export default function AppPaywall() {
  return <Paywall inApp />;
}
