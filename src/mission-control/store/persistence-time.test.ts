// ============================================================
// Mission Control — hydration repairs an unparseable mission time
// ------------------------------------------------------------
// Since v0.0.42 a cleared "Auto-trigger at" field could be saved as '' with a
// derived `endsAt: 'NaN:NaN'`, and that sits in real profiles now. Fixing the
// Save path does not fix what is already on disk: loadPersistedState repairs
// an invalid start time to the default and re-derives the mission's window
// (start + that phase's duration setting). A valid custom time is untouched.
// (Separate file: persistence-lifecycle.test.ts is already over 300 lines.)
// ============================================================

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { initialState } from './mcReducer';
import { loadPersistedState, STORAGE_KEY } from './useMCStore';
import { missionWindowEnd } from './hhmm';
import type { MCState, MissionPhase } from '../types';

/** Writes state the way MCStoreProvider's persist effect does, then reloads it. */
function restart(state: MCState): MCState {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return loadPersistedState();
}

function mission(state: MCState, phase: Exclude<MissionPhase, 'none'>) {
    const m = state.missions.find(x => x.phase === phase);
    if (!m) throw new Error(`no ${phase} mission`);
    return m;
}

function saved(
    phase: 'morning' | 'evening',
    setting: string,
    window: { startsAt: string; endsAt: string },
    extraSettings: Partial<MCState['settings']> = {},
): MCState {
    const key = phase === 'morning' ? 'morningStartsAt' : 'eveningStartsAt';
    return {
        ...initialState,
        settings: { ...initialState.settings, ...extraSettings, [key]: setting },
        missions: initialState.missions.map(m => (m.phase === phase ? { ...m, ...window } : m)),
    };
}

describe('hydration — an unparseable saved mission time', () => {
    beforeEach(() => { localStorage.removeItem(STORAGE_KEY); });
    afterEach(() => { localStorage.removeItem(STORAGE_KEY); });

    it('a cleared morning time loads as 06:00 with the 06:00–06:30 window', () => {
        const reloaded = restart(saved('morning', '', { startsAt: '', endsAt: 'NaN:NaN' }));

        expect(reloaded.settings.morningStartsAt).toBe('06:00');
        expect(mission(reloaded, 'morning').startsAt).toBe('06:00');
        expect(mission(reloaded, 'morning').endsAt).toBe('06:30');
    });

    it('a cleared evening time loads as 19:00 with a window from the saved duration', () => {
        const reloaded = restart(saved('evening', '', { startsAt: '', endsAt: 'NaN:NaN' }, { eveningDurationMins: 45 }));

        expect(reloaded.settings.eveningStartsAt).toBe('19:00');
        expect(mission(reloaded, 'evening').startsAt).toBe('19:00');
        expect(mission(reloaded, 'evening').endsAt).toBe('19:45');
    });

    it('a valid setting with a corrupt mission window gets the window re-derived', () => {
        // The setting survived but the mission copy did not (e.g. a '06' save).
        const reloaded = restart(saved('morning', '07:15', { startsAt: '07:15', endsAt: 'NaN:NaN' }));

        expect(reloaded.settings.morningStartsAt).toBe('07:15');
        expect(mission(reloaded, 'morning').startsAt).toBe('07:15');
        expect(mission(reloaded, 'morning').endsAt).toBe('07:45');
    });

    it('guard: a valid custom time survives a restart untouched', () => {
        const reloaded = restart(saved('morning', '07:15', { startsAt: '07:15', endsAt: '07:45' }));

        expect(reloaded.settings.morningStartsAt).toBe('07:15');
        expect(mission(reloaded, 'morning').startsAt).toBe('07:15');
        expect(mission(reloaded, 'morning').endsAt).toBe('07:45');
    });
});

// A duration that is not a real length (JSON writes NaN and Infinity as null)
// gave `endsAt: 'NaN:NaN'`. The window repair rebuilt it from the same bad
// duration, so it stayed broken, and a started mission's `durationMins` was NaN:
// `elapsedMins >= NaN` never ended it, and its 15 s expiry check ran on both
// views. Hydration now falls back to the default duration and derives the
// window from the repaired settings.
describe('hydration — a mission duration that is not a real length', () => {
    beforeEach(() => { localStorage.removeItem(STORAGE_KEY); });
    afterEach(() => { localStorage.removeItem(STORAGE_KEY); });

    /** Written as raw JSON: the saved value is not a number, which MCState cannot express. */
    function restartWithDuration(key: 'morningDurationMins' | 'eveningDurationMins', bad: unknown, endsAt: string): MCState {
        const phase = key === 'morningDurationMins' ? 'morning' : 'evening';
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            ...initialState,
            settings: { ...initialState.settings, [key]: bad },
            missions: initialState.missions.map(m => (m.phase === phase ? { ...m, endsAt } : m)),
        }));
        return loadPersistedState();
    }

    it.each([null, 'abc', -5, 1440, 1e9])('morningDurationMins %j loads as 30 with the 06:00–06:30 window', bad => {
        const reloaded = restartWithDuration('morningDurationMins', bad, 'NaN:NaN');

        expect(reloaded.settings.morningDurationMins).toBe(30);
        expect(mission(reloaded, 'morning').endsAt).toBe('06:30');
    });

    it('eveningDurationMins null loads as 60 with the 19:00–20:00 window', () => {
        const reloaded = restartWithDuration('eveningDurationMins', null, 'NaN:NaN');

        expect(reloaded.settings.eveningDurationMins).toBe(60);
        expect(mission(reloaded, 'evening').endsAt).toBe('20:00');
    });

    it('a zero duration with its readable 06:00–06:00 window is repaired too', () => {
        // '06:00' parses, so a repair that only looked for an unreadable end
        // kept a window that expires the moment the mission starts.
        const reloaded = restartWithDuration('morningDurationMins', 0, '06:00');

        expect(reloaded.settings.morningDurationMins).toBe(30);
        expect(mission(reloaded, 'morning').endsAt).toBe('06:30');
    });

    it('a mission saved running with no readable duration gets one, so it can end', () => {
        // JSON saved its NaN durationMins as null; the expiry check skips a null
        // duration, so it never ended, the +/- buttons ignored it, no other
        // mission could start, and the 15 s expiry check ran on both views.
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            ...initialState,
            activeMission: 'evening',
            missions: initialState.missions.map(m => (m.phase === 'evening'
                ? { ...m, active: true, startedAt: new Date(Date.now() - 3_600_000).toISOString(), durationMins: null, endsAt: 'NaN:NaN' }
                : m)),
        }));
        const reloaded = loadPersistedState();

        expect(reloaded.activeMission).toBe('evening');
        expect(mission(reloaded, 'evening').durationMins).toBe(60);
    });

    it('guard: the 10-second test duration survives a restart', () => {
        const endsAt = missionWindowEnd('06:00', 10 / 60) ?? '';
        const reloaded = restart({
            ...initialState,
            settings: { ...initialState.settings, morningDurationMins: 10 / 60 },
            missions: initialState.missions.map(m => (m.phase === 'morning' ? { ...m, endsAt } : m)),
        });

        expect(reloaded.settings.morningDurationMins).toBe(10 / 60);
        expect(mission(reloaded, 'morning').endsAt).toBe(endsAt);
    });
});

// A run stores the day it counts for and its length at start (2026-10-05), so
// they survive a restart mid-run; anything else in those fields is dropped, and
// the outcome and the +/- cap fall back to what they replaced.
describe('hydration — a running mission’s stored day and base length', () => {
    beforeEach(() => { localStorage.removeItem(STORAGE_KEY); });
    afterEach(() => { localStorage.removeItem(STORAGE_KEY); });

    function restartRunning(fields: Record<string, unknown>): MCState {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            ...initialState,
            activeMission: 'evening',
            missions: initialState.missions.map(m => (m.phase === 'evening'
                ? { ...m, active: true, startedAt: new Date(Date.now() - 600_000).toISOString(), durationMins: 70, ...fields }
                : m)),
        }));
        return loadPersistedState();
    }

    it('real ones survive a restart', () => {
        const reloaded = restartRunning({ occurrenceDate: '2026-10-04', baseDurationMins: 60 });
        expect(mission(reloaded, 'evening')).toMatchObject({ occurrenceDate: '2026-10-04', baseDurationMins: 60 });
    });

    it.each([
        [{ occurrenceDate: 'tomorrow', baseDurationMins: 0 }],
        [{ occurrenceDate: 20261004, baseDurationMins: null }],
        [{ occurrenceDate: '2026-10-4', baseDurationMins: 1440 }],
    ])('anything else is dropped: %j', (fields) => {
        const m = mission(restartRunning(fields), 'evening');
        expect(m.occurrenceDate).toBeUndefined();
        expect(m.baseDurationMins).toBeUndefined();
    });
});

// A save that moves a start time is stamped (2026-11-13) and the scheduler reads
// the stamp after a relaunch (useMissionScheduler.settings-retime.test.tsx), so a
// real one survives; one in the future (a clock set back since) or anything that
// is not an instant is dropped, as lastActiveAt is.
describe('hydration — when a start time was last moved', () => {
    beforeEach(() => { localStorage.removeItem(STORAGE_KEY); });
    afterEach(() => { localStorage.removeItem(STORAGE_KEY); });

    function restartWith(startsAtChangedAt: unknown): MCState {
        return restart({ ...initialState, missions: initialState.missions.map(m => (m.phase === 'evening' ? { ...m, startsAtChangedAt } as typeof m : m)) });
    }

    it('a past instant survives a restart', () => {
        const iso = new Date(Date.now() - 60_000).toISOString();
        expect(mission(restartWith(iso), 'evening').startsAtChangedAt).toBe(iso);
    });

    it.each([[new Date(Date.now() + 3_600_000).toISOString()], ['yesterday'], [12345], [null]])('anything else is dropped: %j', (value) => {
        expect(mission(restartWith(value), 'evening').startsAtChangedAt).toBeUndefined();
    });
});

/** Writes the morning with `fields` as a saved profile holds them, any value at all, and reloads it. */
function restartMorningWith(fields: Record<string, unknown>): MCState {
    const missions = initialState.missions.map(m => (m.phase === 'morning' ? { ...m, ...fields } : m));
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...initialState, missions }));
    return loadPersistedState();
}

// The decision the same save made about the occurrence ahead (retimeCoversDay)
// across a restart and the upgrade from PR 207: persistence-retime-decision.test.ts.

// Each window a save put under the clock is kept by its start (2026-11-15, by
// window 2026-11-27), and the scheduler reads them after a relaunch inside that
// window (useMissionScheduler.no-start-on-demand.test.tsx), so real ones survive;
// an entry saved in the future (a clock set back since), one whose window starts
// after its save, or anything that is not two instants is dropped.
describe('hydration — the windows a save put under the clock', () => {
    beforeEach(() => { localStorage.removeItem(STORAGE_KEY); });
    afterEach(() => { localStorage.removeItem(STORAGE_KEY); });

    const ago = (mins: number) => new Date(Date.now() - mins * 60_000).toISOString();

    it('real entries survive a restart, and a second one', () => {
        const windows = [{ savedAt: ago(1500), windowStart: ago(1510) }, { savedAt: ago(10), windowStart: ago(20) }];
        const once = restartMorningWith({ savedIntoWindows: windows });
        expect(mission(once, 'morning').savedIntoWindows).toEqual(windows);
        expect(mission(restart(once), 'morning').savedIntoWindows).toEqual(windows);
    });

    // Each bad entry has a start of its own: keptWindows keeps one entry per start,
    // so a bad entry that shared the good one's start would be hidden by it.
    it('a bad entry is dropped and the good ones kept', () => {
        const good = { savedAt: ago(10), windowStart: ago(20) };
        const bad = [
            { savedAt: new Date(Date.now() + 3_600_000).toISOString(), windowStart: ago(30) },
            { savedAt: ago(20), windowStart: ago(10) },
            { savedAt: 'yesterday', windowStart: ago(50) },
            { savedAt: ago(10) },
            12345,
            null,
        ];
        expect(mission(restartMorningWith({ savedIntoWindows: [...bad, good] }), 'morning').savedIntoWindows).toEqual([good]);
    });

    // One bad field and one good one per entry, so each check on an instant is
    // pinned alone: with both fields bad (or both checks weakened together), the
    // other field's check dropped the entry and hid a weakened one. The good
    // field is before March 2026 where the bad one is a rolled-over '2026-02-30',
    // which Date.parse reads as 2 March, or the order check would drop the entry.
    const future = new Date(Date.now() + 3_600_000).toISOString();
    it.each<[string, { savedAt: string; windowStart: string }]>([
        ['savedAt in the future', { savedAt: future, windowStart: ago(40) }],
        ['savedAt an impossible day (30 February)', { savedAt: '2026-02-30T06:05:00.000Z', windowStart: '2026-02-27T06:05:00.000Z' }],
        ['savedAt without milliseconds', { savedAt: '2026-02-27T06:05:00Z', windowStart: '2026-02-26T06:05:00.000Z' }],
        ['windowStart an impossible day (30 February)', { savedAt: ago(10), windowStart: '2026-02-30T06:05:00.000Z' }],
        ['windowStart without milliseconds', { savedAt: ago(10), windowStart: '2026-02-27T06:05:00Z' }],
    ])('an entry with one bad instant is dropped: %s', (_label, bad) => {
        const good = { savedAt: ago(10), windowStart: ago(20) };
        expect(mission(restartMorningWith({ savedIntoWindows: [bad, good] }), 'morning').savedIntoWindows).toEqual([good]);
    });

    it.each<[string, unknown]>([['a single instant (the stamp before 2026-11-27)', ago(10)], ['an empty list', []], ['a list of bad entries', [{ savedAt: 'x', windowStart: 'y' }]], ['null', null]])('none at all: %s', (_label, value) => {
        expect(mission(restartMorningWith({ savedIntoWindows: value }), 'morning').savedIntoWindows).toBeUndefined();
    });
});

// Every stamp is written by toISOString, so hydration keeps one only when it reads
// back as itself: Date.parse rolls an impossible day over ('2026-02-30' is read
// as 2 March) and reads other shapes too, so a damaged stamp was kept as some
// other instant (review of PR 209). All three stamps share the one check.
describe('hydration — a stamp is kept only in the exact form the app writes', () => {
    beforeEach(() => { localStorage.removeItem(STORAGE_KEY); });
    afterEach(() => { localStorage.removeItem(STORAGE_KEY); });

    const real = new Date(Date.now() - 60_000).toISOString();
    const kept = (value: string) => {
        const m = mission(restartMorningWith({
            lastActiveAt: value, startsAtChangedAt: value, savedIntoWindows: [{ savedAt: value, windowStart: value }],
        }), 'morning');
        return [m.lastActiveAt, m.startsAtChangedAt, m.savedIntoWindows?.[0]?.savedAt];
    };

    it('control: what toISOString wrote survives in all three', () => {
        expect(kept(real)).toEqual([real, real, real]);
    });

    it.each<[string, string]>([
        ['an impossible day (30 February)', '2026-02-30T06:05:00.000Z'],
        ['no milliseconds', '2026-02-27T06:05:00Z'],
        ['another offset', '2026-02-27T06:05:00.000+01:00'],
        ['a date alone', '2026-02-27'],
    ])('dropped from all three: %s', (_label, value) => {
        expect(kept(value)).toEqual([undefined, undefined, undefined]);
    });
});
