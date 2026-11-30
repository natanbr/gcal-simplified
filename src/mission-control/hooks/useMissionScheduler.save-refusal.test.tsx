// ============================================================
// Mission Control — a Settings save is no start on demand (scheduler, end to end)
// ------------------------------------------------------------
// Before: a never-run evening saved to start a few minutes ago, or a window that
// closed unseen lengthened open again, was started by the scheduler at once with a
// full timer. The save is now refused (store/settingsSaveRefusal.ts), so the
// scheduler has nothing new to start; a start still ahead and the phone's start
// work as before. Real reducer, real dispatch interceptor (schedulerTestKit.ts).
// ============================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { at, crossing, eveningOnlyAt, renderLiveScheduler, startLogs, step } from './schedulerTestKit';

beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); localStorage.clear(); });

describe('a save into an open window starts nothing', () => {
    it('a never-run evening moved to a start a few minutes ago', () => {
        vi.setSystemTime(at(19, 10));
        const h = renderLiveScheduler(eveningOnlyAt('21:00', 60));
        step(1000);
        h.dispatch({ type: 'SET_SETTINGS', settings: { eveningStartsAt: '19:05' } });
        step(5000);

        expect(h.live.state.activeMission, 'the save started the mission on demand').toBe('none');
        expect(h.live.state.settings.eveningStartsAt, 'the refused save kept the old time').toBe('21:00');
        expect(startLogs(h.live.state, 'evening')).toBe(0);
        h.unmount();
    });

    it('a length-only save that reopens a window that closed unseen', () => {
        vi.setSystemTime(at(19, 10));
        const h = renderLiveScheduler(eveningOnlyAt('18:00', 60));
        step(1000);
        h.dispatch({ type: 'SET_SETTINGS', settings: { eveningDurationMins: 90 } });
        step(5000);

        expect(h.live.state.activeMission).toBe('none');
        expect(h.live.state.settings.eveningDurationMins).toBe(60);
        h.unmount();
    });
});

describe('what still starts', () => {
    it('a start saved still ahead starts at its time', () => {
        vi.setSystemTime(at(19, 10));
        const h = renderLiveScheduler(eveningOnlyAt('21:00', 60));
        step(1000);
        h.dispatch({ type: 'SET_SETTINGS', settings: { eveningStartsAt: '19:30' } });
        step(1000);
        expect(h.live.state.activeMission, 'not before its time').toBe('none');

        crossing(at(19, 30));
        expect(h.live.state.activeMission).toBe('evening');
        h.unmount();
    });

    it('a window that was open at its own start before the save still starts (the scheduler\'s catch-up is untouched)', () => {
        vi.setSystemTime(at(19, 10));
        const h = renderLiveScheduler(eveningOnlyAt('19:00', 60));
        step(1000);
        expect(h.live.state.activeMission).toBe('evening');
        h.unmount();
    });

    it('the phone starts the evening a refused save could not', () => {
        vi.setSystemTime(at(19, 10));
        const h = renderLiveScheduler(eveningOnlyAt('21:00', 60));
        step(1000);
        h.dispatch({ type: 'SET_SETTINGS', settings: { eveningStartsAt: '19:05' } });
        h.dispatch({ type: 'SET_ACTIVE_MISSION', phase: 'evening' });
        step(1000);
        expect(h.live.state.activeMission).toBe('evening');
        h.unmount();
    });
});
