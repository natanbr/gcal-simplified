// ============================================================
// Test kit: the Settings saves that do, and do not, put a window under the clock
// ------------------------------------------------------------
// One table for the two suites that read the same question from two sides, so
// the rows cannot drift apart: saveIntoWindow.test.ts asks the stamp
// (savedIntoWindows, missionActivity.ts) and settings-covers-window-log.test.tsx
// asks the log line (savedIntoWindowLog.ts), on a profile where nothing ran.
// A save is a row of settings and the moment it is made at, on the initial
// profile (morning 06:00 for 30 min, evening 19:00 for 60 min). Moments are
// local clock times counted in days from a base day each suite chooses (dateOn),
// so neither suite reads the real clock.
// ⚠️  Test support only: listed in TEST_SUPPORT (src/__tests__/test-kit-boundary.test.ts).
// ============================================================

import type { MCSettings } from '../types';

/** A local clock time: [days after the base day, hour, minute, second, millisecond]. */
export type Moment = [day: number, hour: number, minute: number, second?: number, millisecond?: number];

/** `moment` on the day `baseDay` of November 2026, local time. */
export const dateOn = (baseDay: number, [day, hour, minute, second = 0, millisecond = 0]: Moment): Date =>
    new Date(2026, 10, baseDay + day, hour, minute, second, millisecond);

export interface SaveRow {
    label: string;
    settings: Partial<MCSettings>;
    saveAt: Moment;
}

/** A save that puts a window under the clock, and the start of the window it records. */
export interface CoveringSave extends SaveRow {
    windowStart: Moment;
}

export const COVERING_SAVES: CoveringSave[] = [
    { label: 'a start time a minute in the past (06:00 → 06:59 at 07:00)', settings: { morningStartsAt: '06:59' }, saveAt: [0, 7, 0], windowStart: [0, 6, 59] },
    { label: 'a start time at the very instant of the save (the tie)', settings: { morningStartsAt: '07:00' }, saveAt: [0, 7, 0], windowStart: [0, 7, 0] },
    { label: 'a longer duration that reopens a closed window (30 → 90 min at 07:00)', settings: { morningDurationMins: 90 }, saveAt: [0, 7, 0], windowStart: [0, 6, 0] },
    { label: "past midnight, onto last night's window (evening 19:00 → 23:30 at 00:10)", settings: { eveningStartsAt: '23:30' }, saveAt: [1, 0, 10], windowStart: [0, 23, 30] },
    { label: 'a start moved within the open window it was in (06:00 → 06:05 at 06:10): another occurrence', settings: { morningStartsAt: '06:05' }, saveAt: [0, 6, 10], windowStart: [0, 6, 5] },
];

/** A save that puts no window under the clock: no stamp, no line. */
export const NON_COVERING_SAVES: SaveRow[] = [
    { label: 'a start still ahead (06:00 → 07:10 at 07:00)', settings: { morningStartsAt: '07:10' }, saveAt: [0, 7, 0] },
    { label: 'a start 1 ms ahead', settings: { morningStartsAt: '07:00' }, saveAt: [0, 6, 59, 59, 999] },
    { label: 'a longer duration for the window already open (30 → 60 min at 06:10)', settings: { morningDurationMins: 60 }, saveAt: [0, 6, 10] },
    { label: 'a shorter duration that closes the open window', settings: { morningDurationMins: 5 }, saveAt: [0, 6, 10] },
    { label: 'a duration that leaves the window closed (30 → 45 min at 07:00)', settings: { morningDurationMins: 45 }, saveAt: [0, 7, 0] },
    { label: 'a save that changes no window (the Cream task)', settings: { creamTaskEnabled: true }, saveAt: [0, 6, 10] },
    { label: 'a refused start time (a cleared field)', settings: { morningStartsAt: '' }, saveAt: [0, 6, 10] },
    { label: 'the same start time', settings: { morningStartsAt: '06:00' }, saveAt: [0, 6, 10] },
];
