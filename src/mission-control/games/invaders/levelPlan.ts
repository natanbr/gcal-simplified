// ============================================================
// Microbe Patrol — which rung of the ladder a level is played at (pure)
// The rule of design-v2-weapons.md 4.4. A loadout as strong as the
// typical child's at the start of level L (FP_REF, 4.2) plays rung L.
// A stronger one plays a rung whose HP grows with the square root of
// its lead, at most MAX_SURCHARGE rungs up; a much weaker one (below
// WEAK_RATIO of the reference) gets at most MAX_DISCOUNT rungs off.
// Only the HP and the count follow the loadout: bombs, sway, descent and
// paths come from the level alone, and a tier's HP never changes.
// The session plans once, at level start (invadersSession.ts).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { LEVEL_CAP } from './config';
import { LADDER_LENGTH, rungSpec } from './levels';

/** Median FP at the start of level L (index L - 1) over 1,500 seeded runs of the "typical child" (4.2). */
export const FP_REF: readonly number[] = [
    3.3, 5.2, 6.9, 8.8, 10.8, 14.5, 18.5, 23, 27.7, 32.4, 37.6, 43.6, 51.1, 59.1, 69.8, 77, 85.5, 93.6, 100.1, 104.5,
];
/** The rung's HP budget grows as (fp / FP_REF) ^ SURCHARGE_ALPHA. */
export const SURCHARGE_ALPHA = 0.5;
export const MAX_SURCHARGE = 6;
/** Below this share of FP_REF a loadout gets the discount (Q7). */
export const WEAK_RATIO = 0.6;
export const MAX_DISCOUNT = 2;

/** The highest rung in lo..hi whose HP fits the budget, or `fallback` when none does. */
function highestWithin(lo: number, hi: number, budget: number, fallback: number): number {
    let best = fallback;
    for (let r = lo; r <= hi; r++) if (rungSpec(r).hp <= budget) best = r;
    return best;
}

/**
 * The rung `level` is played at by a loadout of firepower `fp`. Levels past LEVEL_CAP plan as
 * LEVEL_CAP, below 1 (or not a number) as 1. An fp that is not a positive number plays the level.
 */
export function planRung(level: number, fp: number): number {
    const whole = Number.isFinite(level) ? Math.floor(level) : 1;
    const base = whole < 1 ? 1 : whole > LEVEL_CAP ? LEVEL_CAP : whole;
    const ratio = fp / FP_REF[base - 1];
    if (!(ratio > 0)) return base;
    const hp = rungSpec(base).hp;
    if (ratio > 1) {
        const top = Math.min(LADDER_LENGTH, base + MAX_SURCHARGE);
        return highestWithin(base, top, hp * ratio ** SURCHARGE_ALPHA, base);
    }
    if (ratio < WEAK_RATIO) {
        const lo = Math.max(1, base - MAX_DISCOUNT);
        return highestWithin(lo, base, hp * (ratio / WEAK_RATIO) ** SURCHARGE_ALPHA, lo);
    }
    return base;
}
