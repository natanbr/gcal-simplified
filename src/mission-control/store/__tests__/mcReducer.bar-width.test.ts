// ============================================================
// Mission Control — the timer bar's full width (owner request 2026-12-11)
// ------------------------------------------------------------
// A minus press takes time off what is left and keeps the bar's full width:
// 45/45 −10 reads 35/45. Before, the width was the run's current length, so
// the same press read 35/35, a full bar. A plus press that takes the run past
// the longest it has been set to raises the width: 40 left of 45, +10, is 50
// of 55. The width is `peakDurationMins`, written by freshAttempt and by
// ADJUST_MISSION_END through adjustedMissionEnd (missionEndAdjust.ts).
// ============================================================

import { describe, it, expect } from 'vitest';
import { initialState, mcReducer } from '../mcReducer';
import { missionBarTotalMins } from '../missionEndAdjust';
import { SAVED_LONG_AGO } from '../../hooks/schedulerTestKit';
import type { MCAction, MCState } from '../../types';

const evening = (s: MCState) => {
    const m = s.missions.find(x => x.phase === 'evening');
    if (!m) throw new Error('no evening');
    return m;
};

/** A 45-min evening started at 19:00. */
function started45(): MCState {
    const configured = mcReducer(initialState, { type: 'SET_SETTINGS', settings: { eveningStartsAt: '19:00', eveningDurationMins: 45 }, timestamp: SAVED_LONG_AGO });
    return mcReducer(configured, { type: 'SET_ACTIVE_MISSION', phase: 'evening', timestamp: '2026-12-11T19:00:00' });
}

const adjust = (deltaMinutes: number, at = '2026-12-11T19:05:00'): MCAction =>
    ({ type: 'ADJUST_MISSION_END', missionPhase: 'evening', deltaMinutes, origin: 'remote', isRemote: true, timestamp: at });

describe('the timer bar keeps its width when time is taken off', () => {
    it('a start sets the width to the run’s length', () => {
        const m = evening(started45());
        expect(m.durationMins).toBe(45);
        expect(m.peakDurationMins).toBe(45);
    });

    it('45/45 −10 is 35 of 45', () => {
        const m = evening(mcReducer(started45(), adjust(-10, '2026-12-11T19:00:00')));
        expect(m.durationMins).toBe(35);
        expect(missionBarTotalMins(m)).toBe(45);
    });

    it('a plus press inside the width leaves the width alone', () => {
        const cut = mcReducer(started45(), adjust(-10));
        const m = evening(mcReducer(cut, adjust(5)));
        expect(m.durationMins).toBe(40);
        expect(missionBarTotalMins(m)).toBe(45);
    });

    it('40 left of 45, +10, is 50 of 55', () => {
        const m = evening(mcReducer(started45(), adjust(10))); // at 19:05, 5 min in
        expect(m.durationMins).toBe(55);
        expect(missionBarTotalMins(m)).toBe(55);
    });

    it('a plus press past the width after a cut raises it only past the longest length', () => {
        let s = mcReducer(started45(), adjust(-10)); // 35, width 45
        s = mcReducer(s, adjust(10));                // 45, width 45
        s = mcReducer(s, adjust(5));                 // 50, width 50
        expect(missionBarTotalMins(evening(s))).toBe(50);
        s = mcReducer(s, adjust(-10));               // 40, width 50
        expect(evening(s).durationMins).toBe(40);
        expect(missionBarTotalMins(evening(s))).toBe(50);
    });

    it('a refused press changes nothing (past the cap)', () => {
        const s = started45();
        const after = mcReducer(s, adjust(1e9));
        expect(evening(after)).toEqual(evening(s));
    });

    it('a full Reset starts the width over', () => {
        const grown = mcReducer(started45(), adjust(10)); // width 55
        const reset = mcReducer(grown, { type: 'RESET_MISSION_WITH_TIMER', missionPhase: 'evening', origin: 'remote', isRemote: true, timestamp: '2026-12-11T19:06:00' });
        expect(evening(reset).durationMins).toBe(45);
        expect(evening(reset).peakDurationMins).toBe(45);
    });

    it('a run saved before the field reads its own length', () => {
        expect(missionBarTotalMins({ durationMins: 30, peakDurationMins: undefined })).toBe(30);
        expect(missionBarTotalMins({ durationMins: undefined, peakDurationMins: 30 })).toBeNull();
    });
});
