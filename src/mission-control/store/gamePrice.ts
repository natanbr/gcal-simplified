// ============================================================
// Mission Control — a quick game's price in bank coins
// ------------------------------------------------------------
// Every quick game costs its Quick Game goal (one game token, redeemed before
// the picker opens). Microbe Patrol costs one coin from the bank on top (owner,
// 2026-11-30), paid when the child picks it in the picker: PAY_GAME_PRICE.
//
// One decision, asked by the reducer, by the log (bankLog.ts) and by the
// picker's hook before it opens the game, so a refused payment takes nothing,
// writes no line and opens no game, and the card can say why. Refused: no game
// session open, the shield broken (the action is in LOCKED_WHILE_SHIELD_BROKEN
// too), the quick-game window shut, a bank short of the price. The price comes
// from here, never from the action. What the child paid is not refunded when a
// mission ends the game or the app restarts (owner decision 2026-11-27).
// Guarded by store/__tests__/mcReducer.game-price.test.ts.
// ⚠️  Internal to src/mission-control/ only.
// ============================================================

import type { MCAction, MCState } from '../types';
import { GAME_IDS, type GameId } from '../skills/types';
import { isEconomyLocked } from './missionStreak';
import { isQuickGameWindowOpen } from './gameWindow';

/** Bank coins a game costs on top of its goal. A game not named here costs none. */
const COIN_PRICE: Readonly<Partial<Record<GameId, { coins: number; logName: string }>>> = {
    invaders: { coins: 1, logName: '🦠 Microbe Patrol' },
};

export function gameCoinPrice(game: GameId): number {
    return COIN_PRICE[game]?.coins ?? 0;
}

/** The game's name in its payment's log line. */
export function gamePriceLogName(game: GameId): string {
    return COIN_PRICE[game]?.logName ?? game;
}

export type GamePriceRefusal = 'no-session' | 'locked' | 'window-closed' | 'bank-short';

/** Why the child cannot pay `game`'s coins at `nowIso`, or null when they can (or it costs none). */
export function gamePriceRefusal(state: MCState, game: GameId, nowIso: string): GamePriceRefusal | null {
    const coins = gameCoinPrice(game);
    if (coins <= 0) return null;
    if (!state.snakeGameActive) return 'no-session';
    if (isEconomyLocked(state)) return 'locked';
    if (!isQuickGameWindowOpen(state, nowIso)) return 'window-closed';
    // Written so a corrupt (NaN) count is short too: every comparison with NaN is false.
    if (!(state.bankCount >= coins)) return 'bank-short';
    return null;
}

/** The refusal of every priced game at `nowIso`: what the picker greys out, and why. */
export function gamePriceRefusals(state: MCState, nowIso: string): Partial<Record<GameId, GamePriceRefusal>> {
    const refusals: Partial<Record<GameId, GamePriceRefusal>> = {};
    for (const game of GAME_IDS) {
        const refusal = gamePriceRefusal(state, game, nowIso);
        if (refusal !== null) refusals[game] = refusal;
    }
    return refusals;
}

/** The coins PAY_GAME_PRICE takes from the bank, or null when it takes none (refused, or a free game). */
export function gamePriceCharge(state: MCState, action: Extract<MCAction, { type: 'PAY_GAME_PRICE' }>): number | null {
    const coins = gameCoinPrice(action.game);
    if (coins <= 0) return null;
    // The action's own instant, as the reducer's other window checks read it.
    const at = action.timestamp ?? new Date().toISOString();
    return gamePriceRefusal(state, action.game, at) === null ? coins : null;
}
