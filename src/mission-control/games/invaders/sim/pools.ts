// ============================================================
// Microbe Patrol (invaders) — taking a free slot from a preallocated pool.
// A full pool drops the newcomer: nothing throws, nothing grows. A dropped
// shot or pop is invisible at 60 fps; a growing array is a GC stall.
// Per-tick code: no allocation here (sim-boundary.test.ts).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { ShotKind, World } from '../types';

interface Slot {
    active: boolean;
}

/** Index of the first free slot, or -1 when the pool is full. */
export function firstFree(pool: readonly Slot[]): number {
    for (let i = 0; i < pool.length; i++) {
        if (!pool[i].active) return i;
    }
    return -1;
}

/** Starts a pop animation; size 1 = an invader, 2 = the ship. */
export function spawnPop(world: World, x: number, y: number, size: 1 | 2): void {
    const i = firstFree(world.pops);
    if (i < 0) return;
    const pop = world.pops[i];
    pop.active = true;
    pop.x = x;
    pop.y = y;
    pop.age = 0;
    pop.size = size;
}

/**
 * Fires one player shot (bullet or missile) as a plain one: no pierce, no drill, no last hit, no
 * target, no Aim, no Freeze, whatever the slot held before. The caller sets those it needs on the slot.
 * Returns its index, or -1 when the pool is full.
 */
export function spawnShot(
    world: World, kind: ShotKind, x: number, y: number, vx: number, vy: number, damage: number,
): number {
    const i = firstFree(world.shots);
    if (i < 0) return -1;
    const shot = world.shots[i];
    shot.active = true;
    shot.kind = kind;
    shot.x = x;
    shot.y = y;
    shot.vx = vx;
    shot.vy = vy;
    shot.damage = damage;
    shot.pierce = 0;
    shot.drill = false;
    shot.lastHit = -1;
    shot.target = -1;
    shot.aimed = false;
    shot.freezes = false;
    return i;
}

/** Starts one laser beam at x (the ship's nose when fired), tilted by `slope`. Returns its index, or -1 when the pool is full. */
export function spawnBeam(
    world: World, x: number, slope: number, ttl: number, width: number, damage: number,
): number {
    const i = firstFree(world.beams);
    if (i < 0) return -1;
    const beam = world.beams[i];
    beam.active = true;
    beam.x = x;
    beam.slope = slope;
    beam.ttl = ttl;
    beam.width = width;
    beam.damage = damage;
    return i;
}
