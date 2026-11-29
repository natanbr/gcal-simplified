// ============================================================
// A Settings save that would open a window for a mission that has not run is refused
// ------------------------------------------------------------
// Only the phone manually starts a mission (owner rule 2026-11-10). A save that
// moved a never-run mission's start a minute into the past, or lengthened a
// window that had closed unseen, opened that window, and the scheduler started
// it at once with a full timer: a start on demand from the desktop. The save is
// refused whole (the reducer returns the same state and the log writes no line)
// rather than recorded and worked around later, so nothing new is stored and no
// clock or reload can release it. A save that opens no new window, or opens one
// the mission already ran in, goes through as before.
// ============================================================

import { describe, it, expect } from 'vitest';
import { initialState, mcReducer, refusedSettingsSave } from '../mcReducer';
import { createLogEntry } from '../activityLog';
import { getLocalDateString } from '../behaviorSync';
import type { MCAction, MCSettings, MCState } from '../../types';

/** A fixed local day: 18 Nov 2026, a Wednesday, far from any DST change. */
const at = (h: number, m: number, days = 0) => new Date(2026, 10, 18 + days, h, m, 0, 0);
const iso = (h: number, m: number, days = 0) => at(h, m, days).toISOString();

const save = (settings: Partial<MCSettings>, h: number, m: number, days = 0): MCAction =>
    ({ type: 'SET_SETTINGS', settings, timestamp: iso(h, m, days) });

/** The defaults: morning 06:00 for 30 min, evening 19:00 for 60 min, neither run. */
const fresh: MCState = initialState;

function expectRefused(state: MCState, action: MCAction, phases: string[]) {
    expect(refusedSettingsSave(state, action), 'the predicate names the windows').toEqual(phases);
    expect(mcReducer(state, action), 'the reducer keeps the state as it was').toBe(state);
    expect(createLogEntry(action, state), 'a refused save writes no line').toBeNull();
}

function expectAllowed(state: MCState, action: MCAction) {
    expect(refusedSettingsSave(state, action)).toEqual([]);
    expect(mcReducer(state, action)).not.toBe(state);
}

describe('refused: the save would open a window for a mission that has not run', () => {
    it('a never-run evening moved to a start a few minutes ago', () => {
        expectRefused(fresh, save({ eveningStartsAt: '19:05' }, 19, 10), ['evening']);
    });

    it('a never-run morning moved to the minute just past', () => {
        expectRefused(fresh, save({ morningStartsAt: '07:59' }, 8, 0), ['morning']);
    });

    it('the save at the very instant the new start begins', () => {
        expectRefused(fresh, save({ eveningStartsAt: '19:10' }, 19, 10), ['evening']);
    });

    it('a length-only save that reopens a window that closed unseen', () => {
        // 19:00 for 60 min closed at 20:00; 90 min opens it again at 20:10.
        expectRefused(fresh, save({ eveningDurationMins: 90 }, 20, 10), ['evening']);
    });

    it('an overnight window saved after midnight (last night\'s 23:30 is still open at 00:10)', () => {
        expectRefused(fresh, save({ eveningStartsAt: '23:30' }, 0, 10, 1), ['evening']);
    });

    it('both phases in one save', () => {
        expectRefused(fresh, save({ morningStartsAt: '12:00', eveningStartsAt: '12:05' }, 12, 10), ['morning', 'evening']);
    });

    it('a save that ends the running evening and opens the morning in the same go: the whole save, evening still running', () => {
        const running = mcReducer(fresh, { type: 'SET_ACTIVE_MISSION', phase: 'evening', timestamp: iso(19, 2) });
        expect(running.activeMission, 'fixture').toBe('evening');
        const action = save({ eveningStartsAt: '19:05', morningStartsAt: '19:08' }, 19, 10);
        expectRefused(running, action, ['morning']);
        expect(mcReducer(running, action).activeMission).toBe('evening');
    });

});

describe('allowed: the save opens no new window for a mission that has not run', () => {
    it('a start still ahead', () => {
        expectAllowed(fresh, save({ eveningStartsAt: '19:30' }, 19, 10));
    });

    it('a start saved hours before its window', () => {
        expectAllowed(fresh, save({ eveningStartsAt: '18:00' }, 12, 0));
    });

    it('a window that is still closed after the save (shortened)', () => {
        expectAllowed(fresh, save({ eveningDurationMins: 30 }, 20, 10));
    });

    it('a save that changes no mission time, inside a window', () => {
        expectAllowed(fresh, save({ creamTaskEnabled: !fresh.settings.creamTaskEnabled }, 19, 10));
    });

    it('lengthening a window that was already open at the same start (the scheduler would start it anyway)', () => {
        expectAllowed(fresh, save({ eveningDurationMins: 90 }, 19, 10));
    });

    it('the evening already concluded today, moved into an open window', () => {
        const done: MCState = { ...fresh, lastCompletedOrFailedEveningDate: getLocalDateString(at(19, 0)) };
        expectAllowed(done, save({ eveningStartsAt: '19:05' }, 19, 10));
    });

    it('the running evening given a new start that is already open: it ends, as before, and writes its line', () => {
        const running = mcReducer(fresh, { type: 'SET_ACTIVE_MISSION', phase: 'evening', timestamp: iso(19, 2) });
        const action = save({ eveningStartsAt: '19:05' }, 19, 10);
        expectAllowed(running, action);
        expect(mcReducer(running, action).activeMission).toBe('none');
        expect(createLogEntry(action, running)?.message).toBe('Evening mission ended: its start time was changed in Settings — Evening start changed 19:00 → 19:05');
    });

    it('a stopped evening moved to a later start the same evening: the stop still covers it (PR 207), so nothing is opened', () => {
        const started = mcReducer(fresh, { type: 'SET_ACTIVE_MISSION', phase: 'evening', timestamp: iso(19, 1) });
        const stopped = mcReducer(started, { type: 'CANCEL_MISSION', missionPhase: 'evening', timestamp: iso(19, 5) });
        expect(stopped.activeMission, 'fixture').toBe('none');
        expectAllowed(stopped, save({ eveningStartsAt: '19:08' }, 19, 10));
    });

    it('an earlier start whose window has already closed (the scheduler reports it skipped, as before)', () => {
        expectAllowed(fresh, save({ eveningStartsAt: '17:00' }, 19, 10));
    });
});
