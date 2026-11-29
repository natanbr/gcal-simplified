// ============================================================
// The retime line through the real scheduler, dispatch interceptor and reload
// ------------------------------------------------------------
// The reference case of the independent review (PR 209): the evening runs at
// 19:00 on the 1st and is completed; at 20:00 the child saves its start as
// 06:00. The run keeps covering the 2nd's 06:00 occurrence (retimeCoversDay,
// store/occurrenceHandled.ts): nothing starts, no miss is charged, no
// "skipped" line is written. Owner decision 2026-11-29: the rule is unchanged,
// and the save writes the line that says so (store/retimeCoverLog.ts), so the
// skip has a trace. The 3rd starts as normal. Real reducer, real dispatch
// interceptor (which writes the line), real reload (schedulerTestKit.ts).
// ============================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { crossing, eveningOnlyAt, jumpTo, loadEveningOnly, renderLiveScheduler, saveAndClose, skippedLines, startLogs } from './schedulerTestKit';
import type { MCState } from '../types';

/** Local times in December 2026 (fixed, so a test that passes midnight names its days plainly). */
const dec = (day: number, h: number, m: number, s = 0) => new Date(2026, 11, day, h, m, s);
const COVERED = 'Evening mission will not start its 06:00 window on 2 Dec: Settings moved its start after it ran (start it from the phone)';
const coveredLines = (s: MCState) => s.activityLogs.filter(l => l.message.includes(COVERED));

/** 19:00 on the 1st: the scheduler starts the 19:00 evening (60 min). */
function eveningStarted() {
    vi.setSystemTime(dec(1, 18, 59));
    const h = renderLiveScheduler(eveningOnlyAt('19:00', 60));
    crossing(dec(1, 19, 0));
    expect(h.live.state.activeMission, 'precondition: the scheduler started the evening').toBe('evening');
    return h;
}

/** The evening completed at 19:30, then at 20:00 Settings → Save moves it to 06:00. */
function ranThenMovedTo0600() {
    const h = eveningStarted();
    jumpTo(dec(1, 19, 30));
    h.dispatch({ type: 'COMPLETE_MISSION_ROUTINE', missionPhase: 'evening', bonusTokens: 0, origin: 'auto' });
    h.dispatch({ type: 'SET_ACTIVE_MISSION', phase: 'none', origin: 'scheduler' });
    jumpTo(dec(1, 20, 0));
    h.dispatch({ type: 'SET_SETTINGS', settings: { eveningStartsAt: '06:00' }, timestamp: dec(1, 20, 0).toISOString() });
    return h;
}

describe('a save that keeps the run covering the next occurrence writes its line, and the scheduler does what it says', () => {
    beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); });
    afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); localStorage.clear(); });

    it('the line at the save; the 2nd starts nothing and writes no "skipped" line; the 3rd starts as normal', () => {
        const h = ranThenMovedTo0600();
        expect(coveredLines(h.live.state), 'exactly one line, at the save').toHaveLength(1);
        expect(coveredLines(h.live.state)[0]).toMatchObject({ icon: '⏭️', type: 'mission', colorKey: 'evening', source: 'local', timestamp: dec(1, 20, 0).toISOString() });
        const missed = h.live.state.missedMissionStreak;

        crossing(dec(2, 6, 0));
        expect(h.live.state.activeMission, 'the 2nd: held back, as the line says').toBe('none');
        crossing(dec(2, 7, 1));
        expect(startLogs(h.live.state, 'evening'), "the 1st's start only").toBe(1);
        expect(skippedLines(h.live.state, 'evening'), 'no "skipped" line: the save line is the trace').toBe(0);
        expect(h.live.state.missedMissionStreak, 'no miss charged').toBe(missed);

        crossing(dec(3, 6, 0));
        expect(h.live.state.activeMission, 'the 3rd: a new occurrence').toBe('evening');
        expect(startLogs(h.live.state, 'evening')).toBe(2);
        expect(coveredLines(h.live.state), 'no second line').toHaveLength(1);
        h.unmount();
    });

    it('the running evening moved at 19:01 to 06:00: one entry, the "ended" line with the covered window folded in', () => {
        const h = eveningStarted();
        jumpTo(dec(1, 19, 1));
        h.dispatch({ type: 'SET_SETTINGS', settings: { eveningStartsAt: '06:00' }, timestamp: dec(1, 19, 1).toISOString() });
        expect(h.live.state.activeMission, 'precondition: the save ended the run').toBe('none');
        const lines = h.live.state.activityLogs.filter(l => l.timestamp === dec(1, 19, 1).toISOString());
        expect(lines.map(l => l.message)).toEqual([`Evening mission ended: its start time was changed in Settings — ${COVERED}`]);

        crossing(dec(2, 6, 0));
        expect(h.live.state.activeMission, 'the 2nd: held back').toBe('none');
        crossing(dec(3, 6, 0));
        expect(h.live.state.activeMission, 'the 3rd starts').toBe('evening');
        h.unmount();
    });

    it('the line survives a relaunch, and a relaunch inside the covered window starts nothing and logs no "skipped" line', () => {
        saveAndClose(ranThenMovedTo0600());

        vi.setSystemTime(dec(2, 6, 10));
        const next = renderLiveScheduler(loadEveningOnly());
        crossing(dec(2, 6, 12));
        expect(next.live.state.activeMission).toBe('none');
        expect(skippedLines(next.live.state, 'evening')).toBe(0);
        expect(coveredLines(next.live.state), 'the log entry was saved with the state').toHaveLength(1);
        next.unmount();
    });

    it('a relaunch after the covered window has closed writes no "skipped" line for it', () => {
        saveAndClose(ranThenMovedTo0600());

        vi.setSystemTime(dec(2, 9, 0));
        const next = renderLiveScheduler(loadEveningOnly());
        crossing(dec(2, 9, 2));
        expect(next.live.state.activeMission).toBe('none');
        expect(skippedLines(next.live.state, 'evening')).toBe(0);
        next.unmount();
    });
});
