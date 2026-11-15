/**
 * When to remind the user that their free trial is ending: 48 hours before it ends (the message says
 * "ends in 2 days"), moved to a friendly hour in their time zone, never at night. Earlier rather than
 * later, so they always have at least two days to decide.
 */
const HOURS_BEFORE = 48;
/** The friendly window, local time: from 9:00, until 21:00. */
const EARLIEST = 9;
const LATEST = 21;
/** Where a night-time reminder moves to: the evening before. */
const EVENING = 19;

export function trialReminderDate(trialEndsAt: number | Date) {
  const date = new Date(new Date(trialEndsAt).getTime() - HOURS_BEFORE * 3_600_000);
  const hour = date.getHours();
  if (hour < EARLIEST) {
    // Early morning: the evening before instead.
    date.setDate(date.getDate() - 1);
    date.setHours(EVENING, 0, 0, 0);
  } else if (hour >= LATEST) {
    date.setHours(EVENING, 0, 0, 0);
  }
  return date;
}
