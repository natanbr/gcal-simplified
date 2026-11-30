// ============================================================
// Microbe Patrol (invaders) — where randomness comes from.
// The simulation never calls Math.random: it is handed an `Rng`, so a
// seeded one makes a whole game replayable (balance.test.ts relies on it).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { Rng } from './types';

/**
 * mulberry32: the same seed always rolls the same sequence in [0, 1).
 * Build one per game (or per test run), never per tick: the returned
 * function is a closure over its state.
 */
export function createRng(seed: number): Rng {
    let state = Number.isFinite(seed) ? Math.floor(seed) >>> 0 : 0;
    return function next(): number {
        state = (state + 0x6D2B79F5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), state | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** A whole number in [min, max], both ends included. A reversed range gives `min`. */
export function randInt(rng: Rng, min: number, max: number): number {
    if (max <= min) return min;
    return min + Math.floor(rng() * (max - min + 1));
}
