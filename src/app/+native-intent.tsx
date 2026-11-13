import { isOnboardingDone } from '@/components/onboarding/answers';

/**
 * Links that open the app (`flittryaiapp://…`), before Expo Router routes them.
 * The keyboard opens `flittryaiapp://settings` (Settings tile) and `flittryaiapp://mood/new`
 * (Create, in its Moods panel). Someone who hasn't finished onboarding goes back to it instead of
 * any of these (`/` resumes where they left off).
 */
const KEYBOARD_LINKS = new Set(['settings', 'mood/new']);

export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    // "flittryaiapp://mood/new", "flittryaiapp:///mood/new" or "/mood/new" → "mood/new".
    const route = path
      .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
      .split(/[?#]/)[0]
      .replace(/^\/+|\/+$/g, '');
    if (KEYBOARD_LINKS.has(route) && !isOnboardingDone()) return '/';
    return path;
  } catch {
    return path;
  }
}
