// ============================================================
// Microbe Patrol (invaders) — hurting invaders and counting them.
// Every weapon goes through damageEnemy, so a hit always drains a bubble
// first, and a kill always scores, pops, frees its slot and hands its
// capsule on (drops.ts) the same way.
// Per-tick code: no allocation here (sim-boundary.test.ts).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { World } from '../types';
import { HIT_FLASH_FRAMES, HP_EPSILON, TIER_POINTS } from '../config';
import { levelSpec } from '../levels';
import { spawnPop } from './pools';
import { dropOnKill } from './drops';

/**
 * Takes `amount` off a live invader (D18): its bubble's shield first, the leftover off its HP. A hit
 * that bursts the bubble pops it. At 0 HP it dies, scores, pops and drops its capsule if it has one.
 * A dead one is never hurt.
 */
export function damageEnemy(world: World, index: number, amount: number): void {
    const e = world.enemies[index];
    if (!e.active || !(amount > 0)) return;
    e.hitFlash = HIT_FLASH_FRAMES;
    let rest = amount;
    if (e.shield > 0) {
        const absorbed = rest < e.shield ? rest : e.shield;
        e.shield -= absorbed;
        rest -= absorbed;
        if (e.shield <= HP_EPSILON) {
            e.shield = 0;
            spawnPop(world, e.x, e.y, 1);
        }
        if (!(rest > 0)) return;
    }
    e.hp -= rest;
    if (e.hp > HP_EPSILON) return;
    e.hp = 0;
    e.active = false;
    world.score += TIER_POINTS[e.tier] * levelSpec(world.level).level;
    spawnPop(world, e.x, e.y, 1);
    dropOnKill(world, e);
}

export function activeEnemyCount(world: World): number {
    let n = 0;
    for (let i = 0; i < world.enemies.length; i++) if (world.enemies[i].active) n++;
    return n;
}

/** y of the lowest live, holding invader, or -Infinity when none is left. A flying one never counts (D33). */
export function lowestEnemyY(world: World): number {
    let lowest = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (e.active && e.flight === 'hold' && e.y > lowest) lowest = e.y;
    }
    return lowest;
}
