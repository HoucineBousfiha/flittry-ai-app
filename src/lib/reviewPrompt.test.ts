import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '1.1.0' } } }));
vi.mock('expo-store-review', () => ({ isAvailableAsync: async () => true, requestReview: async () => {} }));
vi.mock('@/lib/settings', () => ({ Settings: { get: () => undefined, set: () => {} } }));

const { reviewIsDue } = await import('./reviewPrompt');
const DAY = 86_400_000;
const now = 100 * DAY;
const base = { moments: 5, onboardingDoneAt: now - 4 * DAY, askedVersion: null, version: '1.1.0', now };

describe('the App Store rating request (5.6.3)', () => {
  it('waits for real use: 5 good moments, 3 days after onboarding', () => {
    expect(reviewIsDue(base)).toBe(true);
    expect(reviewIsDue({ ...base, moments: 4 })).toBe(false);
    expect(reviewIsDue({ ...base, onboardingDoneAt: now - 2 * DAY })).toBe(false);
  });
  it('never before onboarding is done, and once per app version', () => {
    expect(reviewIsDue({ ...base, onboardingDoneAt: null })).toBe(false);
    expect(reviewIsDue({ ...base, askedVersion: '1.1.0' })).toBe(false);
    expect(reviewIsDue({ ...base, askedVersion: '1.0.0' })).toBe(true);
  });
});
