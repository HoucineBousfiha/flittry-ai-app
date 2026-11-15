import { describe, expect, it } from 'vitest';

import { trialReminderDate } from './trialReminder';

// Local times (new Date(y, m, d, h)), so the tests hold in any time zone.
const local = (day: number, hour: number, minute = 0) => new Date(2026, 10, day, hour, minute);

describe('trial reminder date', () => {
  it('is 48 hours before the trial ends, at the same time of day when that is a friendly hour', () => {
    expect(trialReminderDate(local(22, 15, 30))).toEqual(local(20, 15, 30));
  });

  it('never at night: a reminder that would land early in the morning moves to the evening before', () => {
    expect(trialReminderDate(local(22, 3, 10))).toEqual(local(19, 19));
  });

  it('a late-night one moves earlier the same evening (never later: at least two days to decide)', () => {
    expect(trialReminderDate(local(22, 23, 45))).toEqual(local(20, 19));
  });

  it('always leaves at least 48 hours before the trial ends', () => {
    for (let hour = 0; hour < 24; hour++) {
      const end = local(22, hour, 20);
      expect(end.getTime() - trialReminderDate(end).getTime()).toBeGreaterThanOrEqual(48 * 3_600_000);
    }
  });
});
