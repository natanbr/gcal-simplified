// ============================================================
// Microbe Patrol — which rung of the ladder a level is played at (pure)
// The rule of design-v2-weapons.md 4.4. A loadout as strong as the
// typical child's at the start of level L (FP_REF, 4.2) plays rung L.
// That typical child is the v4 reward rule's (a wrong first answer ended
// the quiz, 3 right the +1, 4 right the pick): FP_REF is not refitted to
// the owner's rule of 2026-12-01, which earns more per capsule (4.12).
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

/**
 * Median FP at the start of level L (index L - 1) over 1,500 seeded runs of the "typical child" (4.2),
 * v4: the v4 weapons, the v4 reward rule and the upgrade path, one carrier a level (design 4.11). Not refitted
 * to the 2026-12-01 rule (all 4 asked, 1 right the base step, 3 right the pick): under it that child earns about
 * 1.7 times the steps a capsule, so its FP runs above these numbers (design 4.12; the refit waits for the play test).
 */
export const FP_REF: readonly number[] = [
    3.3, 4, 5.3, 6.7, 7.7, 8.7, 10, 11.5, 13.6, 14.7, 15.6, 16.7, 17.6, 18, 18.9, 20, 22.8, 23.3, 23.9, 24.8,
];
/** The rung's HP budget grows as (fp / FP_REF) ^ SURCHARGE_ALPHA. */
export const SURCHARGE_ALPHA = 0.5;
/** A stronger loadout plays at most this many rungs above its level (v4: 4, v3: 6). */
export const MAX_SURCHARGE = 4;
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
