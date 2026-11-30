// ============================================================
// Microbe Patrol (invaders) — what a weapon may aim at.
// One search for the lightning (strike and jumps) and the missiles (Aim at
// launch, a new target in flight). It sees only TARGETABLE invaders (D31:
// on the field and above the ship's nose), and can be held to a sideways
// window round an x, so a weapon reaches only what is above the ship
// (D16, D17: a child must move, not stand still and hit the whole field).
// Per-tick code: no allocation here (sim-boundary.test.ts).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { World } from '../types';

/**
 * The targetable invader nearest to (x, y), at most `maxDist` away (inclusive) and with
 * |e.x - centreX| <= halfWindow, skipping the first `excludeLen` indices in `exclude`.
 * -1 when there is none. Ties go to the lower index, so the answer is deterministic.
 * Pass Number.POSITIVE_INFINITY for no distance limit or no window.
 */
export function nearestTargetable(
    world: World, x: number, y: number, maxDist: number,
    centreX: number, halfWindow: number, exclude: Int16Array, excludeLen: number,
): number {
    let best = -1;
    let bestD2 = maxDist * maxDist;
    for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (!e.active || !e.targetable || Math.abs(e.x - centreX) > halfWindow) continue;
        let skip = false;
        for (let k = 0; k < excludeLen; k++) {
            if (exclude[k] === i) { skip = true; break; }
        }
        if (skip) continue;
        const dx = e.x - x;
        const dy = e.y - y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2 || (best < 0 && d2 === bestD2)) {
            best = i;
            bestD2 = d2;
        }
    }
    return best;
}
