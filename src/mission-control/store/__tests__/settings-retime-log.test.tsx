// ============================================================
// A settings save that keeps a run covering the occurrence ahead says so in the log
// ------------------------------------------------------------
// A Settings save that moves a start time after the mission ran keeps that run
// covering the occurrence of its own day and, when the run is nearer the new
// start than the window behind it, the occurrence ahead (retimeCoversDay, decided
// at the save: occurrenceHandled.ts). That occurrence then starts nothing,
// charges no miss and gets no "skipped" line. An evening run at 19:00 and moved
// at 20:00 to 06:00 skipped the next day's 06:00 evening with no trace at all
// (independent review, PR 209). Owner decision 2026-11-29: the rule stays, and
// the save writes one attributed line whenever it stores a covered day that was
// not in force before it, for an occurrence that has not closed and that no run
// handled (retimeCoverLog.ts), folded into the "ended" or "not started" line the
// same save writes: createLogEntry returns one entry per action.
// ============================================================

import { describe, it, expect, vi } from 'vitest';
import { initialState, mcReducer } from '../mcReducer';
import { createLogEntry } from '../activityLog';
import { occurrenceHandled } from '../occurrenceHandled';
import { occurrenceOn } from '../missionOccurrence';
import type { MCAction, MCSettings, MCState } from '../../types';

// The real reducer, wrapped so a test can count the passes the log line costs.
vi.mock('../mcReducer', async importOriginal => {
    const actual = await importOriginal<typeof import('../mcReducer')>();
    return { ...actual, mcReducer: vi.fn(actual.mcReducer) };
});
const reducerSpy = vi.mocked(mcReducer);

type Phase = 'morning' | 'evening';
/** Local clock times in December 2026 (the 1st is a Tuesday), passed as each action's instant: no real clock is read. */
const dec = (day: number, h: number, m: number, s = 0, ms = 0) => new Date(2026, 11, day, h, m, s, ms).toISOString();
const LONG_AGO = new Date(0).toISOString();
const save = (settings: Partial<MCSettings>, timestamp: string): MCAction => ({ type: 'SET_SETTINGS', settings, timestamp });

/** `state` after the scheduler started `phase` at `startedAt` for `day` and it was completed at `endedAt`. */
function ran(state: MCState, phase: Phase, day: string, startedAt: string, endedAt: string): MCState {
    const started = mcReducer(state, { type: 'SET_ACTIVE_MISSION', phase, origin: 'scheduler', occurrenceDate: day, timestamp: startedAt });
    const done = mcReducer(started, { type: 'COMPLETE_MISSION_ROUTINE', missionPhase: phase, bonusTokens: 0, origin: 'auto', timestamp: endedAt });
    return mcReducer(done, { type: 'SET_ACTIVE_MISSION', phase: 'none', origin: 'scheduler', timestamp: endedAt });
}

/** The 19:00 evening, run on the 1st from 19:00 to 19:30. */
const eveningRan = () => ran(initialState, 'evening', '2026-12-01', dec(1, 19, 0), dec(1, 19, 30));

/** `state` after each action, at its own instant. */
const play = (state: MCState, steps: [MCAction, string][]) => steps.reduce((s, [action, timestamp]) => mcReducer(s, { ...action, timestamp }), state);

/** The 06:00 morning, started by the scheduler and stopped at 06:10; then, after `between`, made up from the phone 21:00–21:20. */
function morningMadeUp(between: (s: MCState) => MCState = s => s): MCState {
    const stopped = play(initialState, [
        [{ type: 'SET_ACTIVE_MISSION', phase: 'morning', origin: 'scheduler', occurrenceDate: '2026-12-01' }, dec(1, 6, 0)],
        [{ type: 'CANCEL_MISSION', missionPhase: 'morning', origin: 'remote' }, dec(1, 6, 10)],
    ]);
    return play(between(stopped), [
        [{ type: 'SET_ACTIVE_MISSION', phase: 'morning', origin: 'remote' }, dec(1, 21, 0)],
        [{ type: 'CANCEL_MISSION', missionPhase: 'morning', origin: 'remote' }, dec(1, 21, 20)],
    ]);
}

const covered = (s: MCState, phase: Phase) => s.missions.find(m => m.phase === phase)?.retimeCoversDay;

describe('createLogEntry for a save that keeps a run covering the occurrence ahead', () => {
    it('an evening run at 19:00 and moved at 20:00 to 06:00: one attributed line naming the 06:00 window on 2 Dec', () => {
        const state = eveningRan();
        const action = save({ eveningStartsAt: '06:00' }, dec(1, 20, 0));
        expect(covered(mcReducer(state, action), 'evening'), 'precondition: the save covers the 2nd').toBe('2026-12-02');
        expect(createLogEntry(action, state)).toMatchObject({
            icon: '⏭️',
            message: 'Evening mission will not start its 06:00 window on 2 Dec: Settings moved its start after it ran (start it from the phone)',
            type: 'mission',
            colorKey: 'evening',
            source: 'local',
        });
    });

    it('a morning made up from the phone at 21:00 and moved at 21:30 to 06:15 names the morning', () => {
        const entry = createLogEntry(save({ morningStartsAt: '06:15' }, dec(1, 21, 30)), morningMadeUp());
        expect(entry?.message).toBe('Morning mission will not start its 06:15 window on 2 Dec: Settings moved its start after it ran (start it from the phone)');
        expect(entry?.colorKey).toBe('morning');
    });

    it('same night: an evening run at 23:30 and moved at 23:50 to 00:10 says that 00:10 starts nothing (it ran)', () => {
        const late = mcReducer(initialState, save({ eveningStartsAt: '23:30' }, LONG_AGO));
        const state = ran(late, 'evening', '2026-12-01', dec(1, 23, 30), dec(1, 23, 45));
        expect(createLogEntry(save({ eveningStartsAt: '00:10' }, dec(1, 23, 50)), state)?.message)
            .toBe('Evening mission will not start its 00:10 window on 2 Dec: Settings moved its start after it ran (start it from the phone)');
    });

    it('both phases moved by one save: one line naming both windows', () => {
        const state = morningMadeUp(s => ran(s, 'evening', '2026-12-01', dec(1, 19, 0), dec(1, 19, 30)));
        const entry = createLogEntry(save({ morningStartsAt: '06:15', eveningStartsAt: '06:00' }, dec(1, 21, 30)), state);
        expect(entry?.message).toBe('Morning and evening missions will not start their windows (morning 06:15 on 2 Dec, evening 06:00 on 2 Dec): Settings moved their starts after they ran (start them from the phone)');
        expect(entry?.colorKey).toBeUndefined();
    });

    it('a covered window that is also the one the save opened is named once, by this line', () => {
        // The evening run on the 1st, moved at 00:50 on the 2nd to 00:00: that window is open, and the run covers it.
        const entry = createLogEntry(save({ eveningStartsAt: '00:00' }, dec(2, 0, 50)), eveningRan());
        expect(entry?.message).toBe('Evening mission will not start its 00:00 window on 2 Dec: Settings moved its start after it ran (start it from the phone)');
    });

    describe('folded into the line the same save already writes', () => {
        it('the "ended" line: the running evening moved at 19:01 to 06:00', () => {
            const running = mcReducer(initialState, { type: 'SET_ACTIVE_MISSION', phase: 'evening', origin: 'scheduler', occurrenceDate: '2026-12-01', timestamp: dec(1, 19, 0) });
            const entry = createLogEntry(save({ eveningStartsAt: '06:00' }, dec(1, 19, 1)), running);
            expect(entry).toMatchObject({
                icon: '⏹️',
                message: 'Evening mission ended: its start time was changed in Settings — Evening mission will not start its 06:00 window on 2 Dec: Settings moved its start after it ran (start it from the phone)',
                colorKey: 'evening',
            });
        });

        it('the "not started" line of the other phase: one entry for both', () => {
            const entry = createLogEntry(save({ morningStartsAt: '19:50', eveningStartsAt: '06:00' }, dec(1, 20, 0)), eveningRan());
            expect(entry).toMatchObject({
                icon: '⏭️',
                message: 'Morning mission not started: its 19:50 window was open when Settings was saved (start it from the phone) — Evening mission will not start its 06:00 window on 2 Dec: Settings moved its start after it ran (start it from the phone)',
                colorKey: undefined,
            });
        });
    });

    it.each<[string, () => MCState, Partial<MCSettings>, string]>([
        ['a mission that never ran', () => initialState, { eveningStartsAt: '06:00' }, dec(1, 20, 0)],
        ['a run nearer the window behind than the new start (the save covers no day ahead)', eveningRan, { eveningStartsAt: '18:00' }, dec(1, 20, 0)],
        ["a move later the same day: the covered occurrence is the run's own day, which ran", eveningRan, { eveningStartsAt: '21:00' }, dec(1, 20, 0)],
        ['a save that changes no start time', eveningRan, { eveningDurationMins: 90 }, dec(1, 20, 0)],
        ['the same start time', eveningRan, { eveningStartsAt: '19:00' }, dec(1, 20, 0)],
        ['a start time that is not a time (the reducer keeps the stored one)', eveningRan, { eveningStartsAt: '99:00' }, dec(1, 20, 0)],
        ['the other phase, which never ran', eveningRan, { morningStartsAt: '06:15' }, dec(1, 20, 0)],
        ['a covered occurrence that closed before the save (it could not have started at its new time)', eveningRan, { eveningStartsAt: '06:00' }, dec(2, 8, 0)],
    ])('writes nothing for %s', (_label, state, settings, timestamp) => {
        expect(createLogEntry(save(settings, timestamp), state())).toBeNull();
    });

    it('writes nothing for a phone run that ended before the old window: the save keeps no run', () => {
        const state = play(initialState, [
            [{ type: 'SET_ACTIVE_MISSION', phase: 'evening', origin: 'remote' }, dec(1, 17, 0)],
            [{ type: 'CANCEL_MISSION', missionPhase: 'evening', origin: 'remote' }, dec(1, 17, 15)],
        ]);
        const action = save({ eveningStartsAt: '06:00' }, dec(1, 17, 20));
        expect(mcReducer(state, action).missions.find(m => m.phase === 'evening')?.startsAtChangedAt, 'precondition: no stamp').toBeUndefined();
        expect(createLogEntry(action, state)).toBeNull();
    });

    it('the same decision stored again writes nothing: a second move to another time on the covered day', () => {
        const once = mcReducer(eveningRan(), save({ eveningStartsAt: '06:00' }, dec(1, 20, 0)));
        const action = save({ eveningStartsAt: '06:15' }, dec(1, 20, 5));
        expect(covered(mcReducer(once, action), 'evening'), 'precondition: the 2nd again').toBe('2026-12-02');
        expect(createLogEntry(action, once)).toBeNull();
    });

    it('writes nothing when an outcome made under a clock a day ahead already handles the covered occurrence', () => {
        // Completed under a clock reading the 2nd (dated the 2nd); the clock put right, run from the phone 19:30–19:40 on the 1st.
        const state = play(ran(initialState, 'evening', '2026-12-02', dec(2, 19, 0), dec(2, 19, 20)), [
            [{ type: 'SET_ACTIVE_MISSION', phase: 'evening', origin: 'remote' }, dec(1, 19, 30)],
            [{ type: 'CANCEL_MISSION', missionPhase: 'evening', origin: 'remote' }, dec(1, 19, 40)],
        ]);
        const action = save({ eveningStartsAt: '06:00' }, dec(1, 20, 0));
        expect(covered(mcReducer(state, action), 'evening'), 'precondition: the save covers the 2nd').toBe('2026-12-02');
        expect(state.lastCompletedOrFailedEveningDate, 'precondition: the outcome already handles the 2nd').toBe('2026-12-02');
        expect(createLogEntry(action, state), 'the save holds nothing back: the outcome does').toBeNull();
    });

    it('a covered day released and covered again writes its line again', () => {
        const once = mcReducer(eveningRan(), save({ eveningStartsAt: '06:00' }, dec(1, 20, 0)));
        const back = mcReducer(once, save({ eveningStartsAt: '18:00' }, dec(1, 20, 5)));
        expect(covered(back, 'evening'), 'precondition: the move back covers nothing ahead').toBeNull();
        expect(createLogEntry(save({ eveningStartsAt: '06:00' }, dec(1, 20, 10)), back)?.message).toMatch(/^Evening mission will not start its 06:00 window on 2 Dec/);
    });

    it('a make-up run after a covered save is a new run: its own move writes its line, though the day is the same', () => {
        // Covered the 2nd at 20:00; the phone runs the evening 21:00–21:20, which the old stamp no longer covers.
        const once = mcReducer(eveningRan(), save({ eveningStartsAt: '06:00' }, dec(1, 20, 0)));
        const madeUp = play(once, [
            [{ type: 'SET_ACTIVE_MISSION', phase: 'evening', origin: 'remote' }, dec(1, 21, 0)],
            [{ type: 'CANCEL_MISSION', missionPhase: 'evening', origin: 'remote' }, dec(1, 21, 20)],
        ]);
        const action = save({ eveningStartsAt: '06:10' }, dec(1, 21, 30));
        expect(covered(mcReducer(madeUp, action), 'evening'), 'precondition: the 2nd, by the new run').toBe('2026-12-02');
        expect(createLogEntry(action, madeUp)?.message).toMatch(/^Evening mission will not start its 06:10 window on 2 Dec/);
    });

    describe('a save at the very end of the covered window', () => {
        // The evening run on the 1st, moved on the 2nd to 00:00: its 00:00–01:00 window is covered while open.
        it('1 ms before it closes: the line', () => {
            expect(createLogEntry(save({ eveningStartsAt: '00:00' }, dec(2, 0, 59, 59, 999)), eveningRan())).not.toBeNull();
        });
        it('as it closes: none, and no start was due', () => {
            const state = eveningRan();
            const action = save({ eveningStartsAt: '00:00' }, dec(2, 1, 0));
            const next = mcReducer(state, action);
            const evening = next.missions.find(m => m.phase === 'evening');
            const o = evening && occurrenceOn(evening, next.settings, new Date(dec(2, 12, 0)));
            if (!o) throw new Error('no evening occurrence on the 2nd');
            expect(createLogEntry(action, state)).toBeNull();
            expect(Date.parse(dec(2, 1, 0)), 'precondition: the window has ended').toBeGreaterThanOrEqual(o.endMs);
        });
    });

    describe('what the line says is what the scheduler does', () => {
        it('the covered occurrence starts nothing, and the one after it starts as normal', () => {
            const next = mcReducer(eveningRan(), save({ eveningStartsAt: '06:00' }, dec(1, 20, 0)));
            const evening = next.missions.find(m => m.phase === 'evening');
            if (!evening) throw new Error('no evening');
            const on = (day: number) => {
                const o = occurrenceOn(evening, next.settings, new Date(dec(day, 12, 0)));
                if (!o) throw new Error(`no occurrence on the ${day}`);
                return occurrenceHandled(next, 'evening', o, o.startMs + 60_000);
            };
            expect(on(2), 'the 2nd: held back, the line names it').toBe(true);
            expect(on(3), 'the 3rd: starts').toBe(false);
        });
    });

    describe('reducer passes', () => {
        it('a moved start of a mission that never ran costs none to decide', () => {
            reducerSpy.mockClear();
            expect(createLogEntry(save({ eveningStartsAt: '06:00' }, dec(1, 12, 0)), initialState)).toBeNull();
            expect(reducerSpy).not.toHaveBeenCalled();
        });

        it('a written line costs two: one to decide it, one for its snapshot', () => {
            const state = eveningRan();
            reducerSpy.mockClear();
            expect(createLogEntry(save({ eveningStartsAt: '06:00' }, dec(1, 20, 0)), state)).not.toBeNull();
            expect(reducerSpy).toHaveBeenCalledTimes(2);
        });

        it('a save that may write both kinds decides them in one pass: two in all', () => {
            const state = eveningRan();
            reducerSpy.mockClear();
            expect(createLogEntry(save({ morningStartsAt: '19:50', eveningStartsAt: '06:00' }, dec(1, 20, 0)), state)).not.toBeNull();
            expect(reducerSpy).toHaveBeenCalledTimes(2);
        });
    });
});
