import { describe, expect, it } from 'vitest';

import { friendlyLater, planNudges, type NudgeInput } from './nudges';

// Local times, so the tests hold in any time zone. 2026-11-16 is a Monday.
const local = (day: number, hour: number, minute = 0) => new Date(2026, 10, day, hour, minute).getTime();
const DAY = 86_400_000;

const base = (over: Partial<NudgeInput> = {}): NudgeInput => ({
  now: local(16, 15),
  onboardingDoneAt: local(16, 14),
  keyboardReady: true,
  lastActiveAt: local(16, 15),
  trialReminderAt: null,
  weeklyLines: 8,
  ...over,
});
const hours = (at: number) => new Date(at).getHours();

describe('friendly hours', () => {
  it('moves night-time reminders to the next morning, never earlier', () => {
    expect(friendlyLater(local(20, 23))).toBe(local(21, 10));
    expect(friendlyLater(local(20, 6))).toBe(local(20, 10));
    expect(friendlyLater(local(20, 15, 30))).toBe(local(20, 15, 30));
  });
});

describe('planned reminders', () => {
  it('a set-up, active user: Saturday at 12:00, and a comeback 10 days out that each launch pushes back', () => {
    const plan = planNudges(base());
    expect(plan.map((n) => [n.kind, n.at])).toEqual([
      ['weekly', local(21, 12)],
      ['comeback', local(26, 15)],
    ]);
    expect(plan.every((n) => hours(n.at) >= 9 && hours(n.at) < 21)).toBe(true);
    // Opening the app a day later moves the comeback with it: an active user never gets it.
    expect(planNudges(base({ now: local(17, 9), lastActiveAt: local(17, 9) })).find((n) => n.kind === 'comeback')?.at).toBe(local(27, 9));
  });

  it('no keyboard: a reminder 1 and 3 days after onboarding, and no weekly note too close to them', () => {
    const plan = planNudges(base({ keyboardReady: false }));
    const keyboard = plan.filter((n) => n.kind === 'keyboard');
    expect(keyboard.map((n) => n.at)).toEqual([local(17, 14), local(19, 14)]);
    expect(plan.some((n) => n.kind === 'weekly' && Math.abs(n.at - local(19, 14)) < 3 * DAY)).toBe(false);
  });

  it('comes back once after 10 days without use, and goes quiet after that', () => {
    const plan = planNudges(base({ lastActiveAt: local(16, 15) }));
    const comeback = local(26, 15);
    expect(planNudges(base()).find((n) => n.kind === 'comeback')?.at ?? comeback).toBe(comeback);
    expect(plan.filter((n) => n.at > comeback)).toEqual([]);
  });

  it('keeps 3 days from the trial reminder', () => {
    const plan = planNudges(base({ trialReminderAt: local(20, 10) }));
    expect(plan.some((n) => n.kind === 'weekly' && n.at === local(21, 12))).toBe(false);
  });

  it('nothing before onboarding is finished', () => {
    expect(planNudges(base({ onboardingDoneAt: null, keyboardReady: false }))).toEqual([]);
  });

  it('never two reminders within 3 days, apart from the keyboard pair', () => {
    for (const ready of [true, false]) {
      const plan = planNudges(base({ keyboardReady: ready })).filter((n) => n.kind !== 'keyboard');
      for (let i = 1; i < plan.length; i++) expect(plan[i].at - plan[i - 1].at).toBeGreaterThanOrEqual(3 * DAY);
    }
  });
});
