/**
 * Flittry's gentle local reminders, planned from what the app knows (no separate switch: they
 * follow the notifications permission the user gave in onboarding). Rebuilt each time the app opens, so they follow the user's language, time zone and use.
 * Never spam: few, at friendly hours, and they go quiet when the user isn't around.
 *
 * - keyboard: the Flittry keyboard (or its Full Access) isn't set up, 1 and 3 days after onboarding;
 * - comeback: 10 days without using Flittry (the app or the keyboard), once;
 * - weekly: a light, funny note every Saturday at 12:00, skipped when another reminder is within 3
 *   days, and none after the comeback (if they don't come back, Flittry stops talking).
 */

const DAY = 86_400_000;
const WEEK = 7 * DAY;
/** Friendly window, local time. */
const EARLIEST = 9;
const LATEST = 21;
/** Where an out-of-hours reminder moves to (later, the next friendly moment). */
const MORNING = 10;
const WEEKLY_DAY = 6; // Saturday
const WEEKLY_HOUR = 12;
/** Weekly notes planned ahead (rebuilt at each launch; they stop after a month away). */
const WEEKLY_AHEAD = 4;
/** No weekly note this close to another reminder. */
const SPACING = 3 * DAY;
export const KEYBOARD_NUDGE_DAYS = [1, 3];
export const COMEBACK_DAYS = 10;

export type Nudge = { id: string; kind: 'keyboard' | 'comeback' | 'weekly'; at: number; /** Which line (keyboard: 0/1; weekly: rotates). */ index: number };

export type NudgeInput = {
  now: number;
  /** When onboarding was finished; null before. */
  onboardingDoneAt: number | null;
  /** The keyboard is added with Full Access; null when this build can't tell. */
  keyboardReady: boolean | null;
  /** The last time the user used Flittry (the app came to the front, or the keyboard opened). */
  lastActiveAt: number;
  /** The trial reminder, if one is planned: weekly notes keep their distance from it. */
  trialReminderAt: number | null;
  /** How many weekly lines there are (they rotate). */
  weeklyLines: number;
};

/** Moves a time into the friendly window, never earlier (a reminder may wait, not jump ahead). */
export function friendlyLater(at: number) {
  const date = new Date(at);
  const hour = date.getHours();
  if (hour < EARLIEST) date.setHours(MORNING, 0, 0, 0);
  else if (hour >= LATEST) {
    date.setDate(date.getDate() + 1);
    date.setHours(MORNING, 0, 0, 0);
  }
  return date.getTime();
}

/** The next Saturdays at 12:00 after `now`. */
function nextWeekly(now: number, count: number) {
  const first = new Date(now);
  first.setHours(WEEKLY_HOUR, 0, 0, 0);
  first.setDate(first.getDate() + ((WEEKLY_DAY - first.getDay() + 7) % 7));
  if (first.getTime() <= now) first.setDate(first.getDate() + 7);
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(first);
    date.setDate(first.getDate() + i * 7);
    return date.getTime();
  });
}

export function planNudges(input: NudgeInput): Nudge[] {
  const { now } = input;
  const nudges: Nudge[] = [];

  if (input.keyboardReady === false && input.onboardingDoneAt) {
    KEYBOARD_NUDGE_DAYS.forEach((days, index) => {
      const at = friendlyLater(input.onboardingDoneAt! + days * DAY);
      if (at > now) nudges.push({ id: `nudge-keyboard-${index}`, kind: 'keyboard', at, index });
    });
  }

  const comeback = friendlyLater(input.lastActiveAt + COMEBACK_DAYS * DAY);
  if (comeback > now && input.onboardingDoneAt) nudges.push({ id: 'nudge-comeback', kind: 'comeback', at: comeback, index: 0 });

  if (input.onboardingDoneAt && input.weeklyLines > 0) {
    const others = [...nudges.map((n) => n.at), ...(input.trialReminderAt ? [input.trialReminderAt] : [])];
    nextWeekly(now, WEEKLY_AHEAD).forEach((at, i) => {
      if (at > comeback) return;
      if (others.some((other) => Math.abs(other - at) < SPACING)) return;
      nudges.push({ id: `nudge-weekly-${i}`, kind: 'weekly', at, index: Math.floor(at / WEEK) % input.weeklyLines });
    });
  }
  return nudges.sort((a, b) => a.at - b.at);
}

/** Every id this file can plan, so old ones are always cleared before planning again. */
export const ALL_NUDGE_IDS = [...KEYBOARD_NUDGE_DAYS.map((_, i) => `nudge-keyboard-${i}`), 'nudge-comeback', ...Array.from({ length: WEEKLY_AHEAD }, (_, i) => `nudge-weekly-${i}`)];
