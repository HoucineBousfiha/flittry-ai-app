import { route } from '@/server/http';
import { glowUpBody, writeGlowUp } from '@/server/onboardingAi';
import { onboardingAiRoute } from '@/server/onboardingAiRoute';

/**
 * The glow-up screen's sample texts, rewritten by the AI in each mood, in the user's language and
 * grammar. 403 `ai_consent_required` without consent; 502 when the AI fails (the app keeps its own).
 */
export const POST = route('/api/onboarding/glow-up', (request) => onboardingAiRoute(request, 'glow-up', glowUpBody, writeGlowUp));
