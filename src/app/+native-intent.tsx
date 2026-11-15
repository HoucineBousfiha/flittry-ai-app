import { isOnboardingDone } from '@/components/onboarding/answers';
import { getPlan } from '@/lib/purchases';

/**
 * Links that open the app (`flittryaiapp://…`), before Expo Router routes them.
 * The keyboard opens `flittryaiapp://settings` (Settings tile), `flittryaiapp://mood/new`
 * (Create, in its Moods panel), `flittryaiapp://paywall` (a Plus tool, or the free replies used up)
 * and `flittryaiapp://home?report=translation…` (Translate → Report →
 * Something else: Home opens the report sheet). Someone who hasn't finished onboarding goes back to it instead of
 * any of these (`/` resumes where they left off).
 */
const KEYBOARD_LINKS = new Set(['settings', 'mood/new', 'home', 'paywall']);

export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    // "flittryaiapp://mood/new", "flittryaiapp:///mood/new" or "/mood/new" → "mood/new".
    const route = path
      .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
      .split(/[?#]/)[0]
      .replace(/^\/+|\/+$/g, '');
    if (KEYBOARD_LINKS.has(route) && !isOnboardingDone()) return '/';
    // The keyboard's Create: a free user goes straight to the paywall (no empty creator first).
    const plan = getPlan();
    if (route === 'mood/new' && plan.known && !plan.plus) return '/paywall';
    return path;
  } catch {
    return path;
  }
}
