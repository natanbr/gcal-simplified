// ============================================================
// useQuickGameSession — picking a priced game, on the real store.
// ------------------------------------------------------------
// Microbe Patrol costs 1 bank coin on top of its Quick Game goal (owner,
// 2026-11-30). The hook's pickGame pays it (PAY_GAME_PRICE) before the game
// opens, after asking the reducer's own decision (store/gamePrice.ts), so a
// refused payment opens no game, and priceRefusals tells the picker why. The
// reducer and log half: store/__tests__/mcReducer.game-price.test.ts.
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

const invoke = vi.fn<(channel: string, payload?: unknown) => Promise<unknown>>((channel: string) => {
    if (channel === 'app:info') return Promise.resolve({ version: 'test' });
    if (channel === 'settings:get') return Promise.resolve({});
    return Promise.resolve(undefined);
});
const isEntry = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;
const PAID = /coin paid/;
const auditedPayments = () => invoke.mock.calls
    .filter(([channel]) => channel === 'audit:append')
    .flatMap(([, batch]) => (Array.isArray(batch) ? batch.filter(isEntry) : []))
    .filter(entry => PAID.test(String(entry.msg)));
const paidLines = () => (live.state?.activityLogs ?? []).filter(l => PAID.test(l.message));

/** Launches the store on what is saved (a relaunch), and lets its mount effects settle. */
async function launch() {
    render(<MCStoreProvider><Probe /></MCStoreProvider>);
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
}

/** Saves a profile between the missions with 3 coins in the bank, then launches. */
async function mount(patch: Partial<MCState> = {}) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
        ...initialState, bankCount: 3, lastCompletedOrFailedMorningDate: todayStr(), ...patch,
    }));
    await launch();
}

/** The goal is redeemed: the session opens and the picker is up. */
function openSession() {
    act(() => { live.session?.handleQuickGameOpen(); });
    expect(live.session?.gameShowing).toBe(true);
    expect(live.session?.activeGameType).toBeNull();
}

const pick = (game: Parameters<Session['pickGame']>[0]) => act(() => { live.session?.pickGame(game); });

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(new Date().setHours(12, 0, 0, 0)));
    invoke.mockClear();
    window.ipcRenderer = { invoke, on: vi.fn(() => vi.fn()) };
});
afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.useRealTimers();
    delete window.ipcRenderer;
});

describe('picking Microbe Patrol — happy path', () => {
    it('takes 1 coin, opens the game, and writes one line, the child’s, that reaches the audit trail', async () => {
        await mount();
        openSession();
        expect(live.session?.priceRefusals.invaders).toBeUndefined();

        pick('invaders');

        expect(live.session?.activeGameType).toBe('invaders');
        expect(live.state?.bankCount).toBe(2);
        expect(paidLines()).toHaveLength(1);
        expect(paidLines()[0]).toMatchObject({ source: 'local', delta: -1, bankTokens: 2, type: 'reward' });

        await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
        expect(auditedPayments()).toHaveLength(1);
        expect(auditedPayments()[0]).toMatchObject({ msg: '1 coin paid for 🦠 Microbe Patrol', src: 'local', d: -1, bank: 2 });
    });

    it.each(['snake', 'blocks', 'fruits'] as const)('%s opens as before, with no payment', async (game) => {
        await mount();
        openSession();
        pick(game);
        expect(live.session?.activeGameType).toBe(game);
        expect(live.state?.bankCount).toBe(3);
        expect(paidLines()).toEqual([]);
    });
});

describe('a refused payment opens nothing and the picker says why', () => {
    it('an empty bank: no coin moves, no line, the picker stays up', async () => {
        await mount({ bankCount: 0 });
        openSession();
        expect(live.session?.priceRefusals.invaders).toBe('bank-short');

        pick('invaders');

        expect(live.session?.activeGameType).toBeNull();
        expect(live.session?.gameShowing).toBe(true);
        expect(live.state?.bankCount).toBe(0);
        expect(paidLines()).toEqual([]);
    });

    it('the shield broken from the phone with the picker up: refused, while a free game still opens on the goal already paid', async () => {
        await mount();
        openSession();
        act(() => { live.dispatch?.({ type: 'ADJUST_SHIELD', delta: -6, origin: 'remote', isRemote: true }); });
        expect(live.session?.priceRefusals.invaders).toBe('locked');

        pick('invaders');
        expect(live.session?.activeGameType).toBeNull();
        expect(live.state?.bankCount).toBe(3);
        expect(paidLines()).toEqual([]);

        pick('snake');
        expect(live.session?.activeGameType).toBe('snake');
    });

    it('the window shuts with the picker up and no mission comes: the tap is refused, and the card is told why at once', async () => {
        vi.setSystemTime(new Date(new Date().setHours(18, 59, 30, 0)));
        await mount();
        openSession();
        expect(live.session?.priceRefusals.invaders).toBeUndefined();

        // The clock passes the evening start; nothing in the store changes, so nothing re-renders.
        vi.setSystemTime(new Date(new Date().setHours(19, 0, 5, 0)));
        pick('invaders');

        expect(live.session?.activeGameType).toBeNull();
        expect(live.state?.bankCount).toBe(3);
        expect(paidLines()).toEqual([]);
        expect(live.session?.priceRefusals.invaders).toBe('window-closed');
    });

    // Review of 0982653: pickGame judged the price on the last render's state, while the reducer and the log judge
    // the state the payment applies to. Phone actions that land in the same batch as the tap, before a render,
    // emptied the bank: the reducer refused the coin, no line was written, and the game opened anyway (free).
    it('the phone empties the bank in the same batch as the tap, before a render: refused, no free game', async () => {
        await mount();
        openSession();

        act(() => {
            for (let i = 0; i < 3; i++) live.dispatch?.({ type: 'REMOVE_TOKEN', origin: 'remote', isRemote: true });
            live.session?.pickGame('invaders');
        });

        expect(live.state?.bankCount).toBe(0);
        expect(live.session?.activeGameType).toBeNull();
        expect(live.session?.gameShowing).toBe(true);
        expect(paidLines()).toEqual([]);
        expect(live.session?.priceRefusals.invaders).toBe('bank-short');
    });

    it('no game session open: nothing is paid and nothing opens', async () => {
        await mount();
        pick('invaders');
        expect(live.session?.activeGameType).toBeNull();
        expect(live.state?.bankCount).toBe(3);
        expect(paidLines()).toEqual([]);
    });
});

describe('a paid game across the session’s life', () => {
    it('a mission starting under it ends it and refunds nothing', async () => {
        await mount();
        openSession();
        pick('invaders');

        act(() => { live.dispatch?.({ type: 'SET_ACTIVE_MISSION', phase: 'evening', origin: 'scheduler' }); });

        expect(live.state?.snakeGameActive).toBe(false);
        expect(live.session?.activeGameType).toBeNull();
        expect(live.session?.missionEndedGame).toBe(true);
        expect(live.state?.bankCount).toBe(2);
        expect(paidLines()).toHaveLength(1);
    });

    it('a reload with it open keeps the coin paid, opens no game, and charges nothing again', async () => {
        await mount();
        openSession();
        pick('invaders');
        await act(async () => { await vi.advanceTimersByTimeAsync(600); }); // the debounced save
        cleanup();

        await launch();

        expect(live.state?.bankCount).toBe(2);
        expect(live.state?.snakeGameActive).toBe(false);
        expect(live.session?.gameShowing).toBe(false);
        expect(live.session?.priceRefusals.invaders).toBe('no-session');
        pick('invaders');
        expect(live.session?.activeGameType).toBeNull();
        expect(live.state?.bankCount).toBe(2);
        expect(paidLines()).toHaveLength(1);
    });
});
