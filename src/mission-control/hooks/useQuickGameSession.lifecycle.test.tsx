// ============================================================
// useQuickGameSession — a mission starting under a game, on the real store.
// ------------------------------------------------------------
// useQuickGameSession.test.ts mocks the store and mounts with the mission
// already running, so it never sees the transition the bug is about (a game
// open, THEN the scheduler or the phone starts a mission), the reducer's
// END_GAME actually clearing snakeGameActive, or the second day's game being
// ended again (endedByMissionRef must reset between the two).
// ============================================================

import { render, act, cleanup } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MCStoreProvider } from '../store/MCStoreProvider';
import { STORAGE_KEY, useMCDispatch, useMCState } from '../store/useMCStore';
import { initialState } from '../store/mcReducer';
import { useQuickGameSession } from './useQuickGameSession';
import type { MCAction, MCState } from '../types';

function todayStr(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

type Session = ReturnType<typeof useQuickGameSession>;
const live: { state?: MCState; dispatch?: (a: MCAction) => void; session?: Session } = {};

function Probe() {
    live.state = useMCState();
    live.dispatch = useMCDispatch();
    live.session = useQuickGameSession();
    return null;
}

function mount() {
    render(<MCStoreProvider><Probe /></MCStoreProvider>);
}

const missionEndLines = () =>
    (live.state?.activityLogs ?? []).filter(l => l.message.startsWith('Quick Game ended — a mission started'));

function openSnake() {
    act(() => { live.session?.handleQuickGameOpen(); });
    act(() => { live.session?.setActiveGameType('snake'); });
    expect(live.state?.snakeGameActive).toBe(true);
    expect(live.session?.gameShowing).toBe(true);
}

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // Noon, the morning done: the game window is open.
    vi.setSystemTime(new Date(new Date().setHours(12, 0, 0, 0)));
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
        ...initialState, lastCompletedOrFailedMorningDate: todayStr(),
    }));
});
afterEach(() => { cleanup(); localStorage.clear(); vi.useRealTimers(); });

describe('a mission starting while a game is being played', () => {
    it('closes the game on the real store, writes one line and moves no token', () => {
        mount();
        openSnake();
        const before = live.state;

        act(() => { live.dispatch?.({ type: 'SET_ACTIVE_MISSION', phase: 'evening' }); });

        expect(live.state?.activeMission).toBe('evening');
        expect(live.state?.snakeGameActive).toBe(false);
        expect(live.session?.gameShowing).toBe(false);
        expect(live.session?.activeGameType).toBeNull();
        expect(live.session?.missionEndedGame).toBe(true);
        const lines = missionEndLines();
        expect(lines).toHaveLength(1);
        expect(lines[0].source).toBe('system');
        // No refund (owner decision 2026-11-27) and no other movement.
        expect(live.state?.gameTokens).toBe(before?.gameTokens);
        expect(live.state?.bankCount).toBe(before?.bankCount);
        expect(live.state?.cases).toEqual(before?.cases);
    });

    it('ends the next game too, when the next mission starts under it', () => {
        mount();
        openSnake();
        act(() => { live.dispatch?.({ type: 'SET_ACTIVE_MISSION', phase: 'evening' }); });
        act(() => { live.session?.dismissMissionEndedGame(); });
        act(() => {
            live.dispatch?.({ type: 'CANCEL_MISSION', missionPhase: 'evening', origin: 'remote', isRemote: true });
        });
        expect(live.state?.activeMission).toBe('none');

        openSnake();
        act(() => { live.dispatch?.({ type: 'SET_ACTIVE_MISSION', phase: 'evening' }); });

        expect(live.state?.snakeGameActive).toBe(false);
        expect(live.session?.missionEndedGame).toBe(true);
        expect(missionEndLines()).toHaveLength(2);
    });
});
