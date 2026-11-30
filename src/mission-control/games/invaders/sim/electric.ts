// ============================================================
// Microbe Patrol (invaders) — the electric chain (design-v2-weapons.md D17).
// A bolt leaves the ship's nose for the nearest targetable invader within
// ELECTRIC_REACH_X of the ship's x (never one off to the side, however
// near), then jumps on to the nearest targetable invader it has not struck
// yet, at most ELECTRIC_CHAIN_RANGE away, `jumps` times or until nothing is
// in range. Jumps are not held to the window. Every invader struck takes the
// strength of the main step at once; arcs are drawn for ARC_TTL frames.
// Per-tick code: no allocation here (sim-boundary.test.ts).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { World } from '../types';
import {
    ARC_TTL, ELECTRIC_CHAIN_RANGE, ELECTRIC_REACH_X, ELECTRIC_STRENGTH, MAX_CHAIN, SHIP_NOSE_DY,
} from '../config';
import { CHAIN_SCRATCH } from './preallocated';
import { firstFree } from './pools';
import { damageEnemy } from './combat';
import { nearestTargetable } from './targeting';

const ANYWHERE = Number.POSITIVE_INFINITY;

function spawnArc(world: World, x0: number, y0: number, x1: number, y1: number): void {
    const i = firstFree(world.arcs);
    if (i < 0) return;
    const arc = world.arcs[i];
    arc.active = true;
    arc.x0 = x0;
    arc.y0 = y0;
    arc.x1 = x1;
    arc.y1 = y1;
    arc.ttl = ARC_TTL;
}

/** One discharge: `main` = the main step (1..5, the strength), `jumps` = the sub step (0..5). */
export function dischargeElectric(world: World, main: number, jumps: number): void {
    const strength = ELECTRIC_STRENGTH[main - 1];
    const chain = 1 + jumps < MAX_CHAIN ? 1 + jumps : MAX_CHAIN;
    const shipX = world.ship.x;
    let fromX = shipX;
    let fromY = world.ship.y + SHIP_NOSE_DY;
    for (let struck = 0; struck < chain; struck++) {
        const j = struck === 0
            ? nearestTargetable(world, fromX, fromY, ANYWHERE, shipX, ELECTRIC_REACH_X, CHAIN_SCRATCH, 0)
            : nearestTargetable(world, fromX, fromY, ELECTRIC_CHAIN_RANGE, shipX, ANYWHERE, CHAIN_SCRATCH, struck);
        if (j < 0) return;
        CHAIN_SCRATCH[struck] = j;
        const target = world.enemies[j];
        const toX = target.x;
        const toY = target.y;
        spawnArc(world, fromX, fromY, toX, toY);
        damageEnemy(world, j, strength);
        fromX = toX;
        fromY = toY;
    }
}
