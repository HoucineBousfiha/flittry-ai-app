import { route } from '@/server/http';
import { recapBody, writeRecap } from '@/server/onboardingAi';
import { onboardingAiRoute } from '@/server/onboardingAiRoute';

/**
 * "This is you, texting": the recap headline and lines, and a tagline per persona card, written by
 * the AI from the onboarding answers (never the name). 403 `ai_consent_required` without consent;
 * 502 when the AI fails or its answer isn't usable (the app keeps its own text).
 */
export const POST = route('/api/onboarding/recap', (request) => onboardingAiRoute(request, 'recap', recapBody, writeRecap));
