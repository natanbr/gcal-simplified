// ============================================================
// Mission Control — Microbe Patrol's price: its Quick Game goal plus 1 bank coin
// ------------------------------------------------------------
// Owner, 2026-11-30: Microbe Patrol (game id `invaders`) costs more than the
// other quick games. The goal (1 game token) is redeemed as for any game; when
// the child then picks Microbe Patrol in the game picker, PAY_GAME_PRICE takes
// 1 coin from the bank. One decision (store/gamePrice.ts), asked by the reducer
// and by the log (bankLog.ts), so a refused payment takes nothing and writes no
// line. The picker's half (the game opens only once paid, the card says why it
// cannot) is hooks/useQuickGameSession.price.test.tsx and
// components/GameSelectorOverlay.test.tsx.
// ============================================================

import { afterEach, describe, it, expect } from 'vitest';
import { initialState, mcReducer } from '../mcReducer';
import { createLogEntry } from '../activityLog';
import { isRefusedByShieldLock, MISSED_LOCK_THRESHOLD } from '../missionStreak';
import { gameCoinPrice, gamePriceRefusal, type GamePriceRefusal } from '../gamePrice';
import { loadPersistedState, STORAGE_KEY } from '../useMCStore';
import { storeFileCalls } from './decisionCalls';
import { GAME_IDS, type GameId } from '../../skills/types';
import type { ActivityLogEntry, MCAction, MCState } from '../../types';

const TODAY = '2026-11-30';
const NOON = `${TODAY}T12:00:00`;

/**
 * A game session open between the missions (the goal redeemed, the picker up),
 * 3 coins in the bank. The mood anchor sits at the action's instant, so the
 * dispatch's own mood sync moves nothing: a refused payment returns the very
 * same state object, which is what "nothing changed" means here.
 */
function session(patch: Partial<MCState> = {}, at = NOON): MCState {
    return {
        ...initialState,
        bankCount: 3,
        lastCompletedOrFailedMorningDate: TODAY,
        moodLastResetDate: TODAY,
        behaviorLastUpdated: at,
        snakeGameActive: true,
        ...patch,
    };
}

/** What the picker dispatches when the child taps a game card. */
const pay = (game: GameId = 'invaders', timestamp = NOON): MCAction =>
    ({ type: 'PAY_GAME_PRICE', game, origin: 'local', timestamp });

/** Each action through the log and then the reducer, the way the dispatch interceptor does. */
function press(state: MCState, ...actions: MCAction[]): { state: MCState; lines: ActivityLogEntry[] } {
    const lines: ActivityLogEntry[] = [];
    for (const a of actions) {
        const entry = createLogEntry(a, state);
        if (entry) lines.push(entry);
        state = mcReducer(state, a);
    }
    return { state, lines };
}

afterEach(() => { localStorage.clear(); });

describe('paying for Microbe Patrol — happy path', () => {
    it('takes exactly 1 coin from the bank, and nothing else', () => {
        const before = session();
        const { state } = press(before, pay());
        expect(state.bankCount).toBe(2);
        expect(state.gameTokens).toBe(before.gameTokens);
        expect(state.cases).toEqual(before.cases);
        expect(state.snakeGameActive).toBe(true);
    });

    it('writes one line: the child, here, paid 1 coin, with the balance after (the 💰 Tokens filter shows reward lines)', () => {
        const { lines } = press(session(), pay());
        expect(lines).toHaveLength(1);
        expect(lines[0]).toMatchObject({
            icon: '🪙',
            message: '1 coin paid for **🦠 Microbe Patrol**',
            delta: -1,
            type: 'reward',
            colorKey: 'bank',
            source: 'local',
            bankTokens: 2,
            timestamp: NOON,
        });
        expect(lines[0].isRemote).toBeUndefined();
    });

    it('with exactly the price in the bank, the bank goes to 0', () => {
        expect(press(session({ bankCount: 1 }), pay()).state.bankCount).toBe(0);
    });

    it('prices Microbe Patrol only: 1 coin, and the other three games cost none', () => {
        expect(Object.fromEntries(GAME_IDS.map(g => [g, gameCoinPrice(g)])))
            .toEqual({ snake: 0, blocks: 0, fruits: 0, invaders: 1 });
    });

    it.each(['snake', 'blocks', 'fruits'] as const)('a payment naming %s (free) takes nothing and writes no line', (game) => {
        const before = session();
        const { state, lines } = press(before, pay(game));
        expect(state).toBe(before);
        expect(lines).toEqual([]);
    });

    it('is paid up to the second before the evening starts', () => {
        const at = `${TODAY}T18:59:59`;
        expect(press(session({}, at), pay('invaders', at)).state.bankCount).toBe(2);
    });
});

describe('a refused payment changes nothing and writes no line', () => {
    const EVENING = `${TODAY}T19:00:00`;
    const cases: Array<[string, MCState, string, GamePriceRefusal]> = [
        ['the bank is empty', session({ bankCount: 0 }), NOON, 'bank-short'],
        ['the bank holds a corrupt count', session({ bankCount: Number.NaN }), NOON, 'bank-short'],
        ['the shield is broken (spending is frozen)', session({ missedMissionStreak: MISSED_LOCK_THRESHOLD }), NOON, 'locked'],
        ['the evening has started (the window is shut)', session({}, EVENING), EVENING, 'window-closed'],
        ['the morning has not concluded (the window is shut)', session({ lastCompletedOrFailedMorningDate: null }), NOON, 'window-closed'],
        ['a mission is running', session({ activeMission: 'evening' }), NOON, 'window-closed'],
        ['no game session is open', session({ snakeGameActive: false }), NOON, 'no-session'],
    ];

    it.each(cases)('when %s', (_label, before, at, reason) => {
        const { state, lines } = press(before, pay('invaders', at));
        expect(state).toBe(before);
        expect(lines).toEqual([]);
        // The picker asks the same decision, so the card can say why.
        expect(gamePriceRefusal(before, 'invaders', at)).toBe(reason);
    });

    it('nothing to refuse in a session that can pay', () => {
        expect(gamePriceRefusal(session(), 'invaders', NOON)).toBeNull();
    });
});

describe('the shield lock freezes the payment like every other spend', () => {
    const locked = () => session({ missedMissionStreak: MISSED_LOCK_THRESHOLD });

    it('is refused by the shared lock predicate while the shield is broken, and only then', () => {
        expect(isRefusedByShieldLock(locked(), pay())).toBe(true);
        expect(isRefusedByShieldLock(session(), pay())).toBe(false);
    });

    it('a shield the parent gives back from the phone lets the child pay again', () => {
        const { state, lines } = press(
            locked(),
            { type: 'ADJUST_SHIELD', delta: 1, origin: 'remote', isRemote: true, timestamp: NOON },
            pay(),
        );
        expect(state.bankCount).toBe(2);
        expect(lines.filter(l => l.message.includes('coin paid'))).toHaveLength(1);
    });
});

describe('paying across the session’s life', () => {
    it('a mission starting under the paid game ends it and refunds nothing', () => {
        const start = `${TODAY}T19:00:00`;
        const { state } = press(
            session(),
            pay(),
            { type: 'SET_ACTIVE_MISSION', phase: 'evening', origin: 'scheduler', timestamp: start },
            { type: 'END_GAME', timestamp: start },
        );
        expect(state.activeMission).toBe('evening');
        expect(state.snakeGameActive).toBe(false);
        expect(state.bankCount).toBe(2);
    });

    it('a reload with the game open keeps the coin paid, opens no session, and charges nothing again', () => {
        const paid = press(session(), pay()).state;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(paid));
        const reloaded = loadPersistedState();

        expect(reloaded.snakeGameActive).toBe(false);
        expect(reloaded.bankCount).toBe(2);
        expect(gamePriceRefusal(reloaded, 'invaders', NOON)).toBe('no-session');
        const { state, lines } = press(reloaded, pay());
        expect(state.bankCount).toBe(2);
        expect(lines).toEqual([]);
    });

    it('the next session pays again: each pick of Microbe Patrol costs its coin', () => {
        const { state, lines } = press(
            session(),
            pay(),
            { type: 'END_GAME', timestamp: NOON },
            { type: 'START_GAME', timestamp: NOON },
            pay(),
        );
        expect(state.bankCount).toBe(1);
        expect(lines.filter(l => l.message.includes('coin paid'))).toHaveLength(2);
    });
});

describe('structural: one decision, asked by the reducer and by the log', () => {
    it.each(['mcReducer.ts', 'bankLog.ts'])('store/%s calls gamePriceCharge(state, action) in code', (file) => {
        expect(storeFileCalls(file, 'gamePriceCharge')).toBe(true);
    });
});
