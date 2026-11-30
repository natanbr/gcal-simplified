// ============================================================
// Microbe Patrol weapon tests — a world with invaders placed by hand, and
// the weapon calls of step() played in step()'s order (tick).
// The weapon suites (sim/weapons, missiles, electric) aim at exact
// geometry, so they never let the formation, a wave or a flight path move
// a target: tick runs only updateBeams, fireWeapons, steerMissiles,
// moveShots, resolveShotHits and resolveBeamHits. Their lifecycle tests
// play the real step() instead.
// Test-only by location (__tests__/), see test-kit-boundary.test.ts.
// ============================================================

import type { Enemy, EnemyTier, Shot, WeaponLevels, World } from '../types';
import { createRng } from '../rng';
import { SHIP_NOSE_DY, SHIP_Y } from '../config';
import { createWorld } from '../sim/world';
import { fireWeapons, moveShots, updateBeams } from '../sim/weapons';
import { steerMissiles } from '../sim/missiles';
import { resolveBeamHits, resolveShotHits } from '../sim/collisions';

/** The start loadout: the cannon alone. */
export const NONE: WeaponLevels = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };
/** HP of a placed invader: nothing dies, so every hit shows in its hp. */
export const TOUGH = 1e6;
/** The ship's nose: where every shot, beam and bolt starts (y 660). */
export const NOSE_Y = SHIP_Y + SHIP_NOSE_DY;
export const DEG = Math.PI / 180;

/** A world for `level` with the loadout given (the rest as NONE) and no invader alive: the test places its own. */
export function emptyWorld(weapons: Partial<WeaponLevels>, level = 1): World {
    const world = createWorld(level, level, { ...NONE, ...weapons }, 3, 0, createRng(4));
    for (const e of world.enemies) e.active = false;
    return world;
}

/** A live, targetable, holding invader in pool slot `slot` at (x, y), TOUGH, no bubble. */
export function put(world: World, slot: number, x: number, y: number, tier: EnemyTier = 'A', row = 0): Enemy {
    const e = world.enemies[slot];
    e.active = true;
    e.tier = tier;
    e.row = row;
    e.col = 0;
    e.x = x;
    e.y = y;
    e.hp = TOUGH;
    e.maxHp = TOUGH;
    e.shield = 0;
    e.bubble = 0;
    e.hitFlash = 0;
    e.frozen = 0;
    e.carrier = false;
    e.flight = 'hold';
    e.targetable = true;
    return e;
}

/** Damage an invader placed by `put` has taken. */
export const taken = (e: Enemy): number => TOUGH - e.hp;

/** One tick of step()'s weapon calls, in step()'s order. `fire: false` lets only what is already out act. */
export function tick(world: World, fire = true): void {
    world.frame += 1;
    updateBeams(world);
    if (fire) fireWeapons(world);
    steerMissiles(world);
    moveShots(world);
    resolveShotHits(world);
    resolveBeamHits(world);
}

/** Jumps the clock to just before the next frame where (frame + phase) % interval === 0, then plays that tick. */
export function fireNext(world: World, interval: number, phase: number): void {
    let frame = world.frame + 1;
    while ((frame + phase) % interval !== 0) frame++;
    world.frame = frame - 1;
    tick(world);
}

/** The shots that became active during `run`, in pool order (the order they were fired in). */
export function spawnedDuring(world: World, run: () => void): Shot[] {
    const wasFree = world.shots.map(s => !s.active);
    run();
    return world.shots.filter((s, i) => s.active && wasFree[i]);
}

/** Removes every bullet in flight (a test about another weapon is then never touched by the cannon). */
export function dropBullets(world: World): void {
    for (const s of world.shots) if (s.kind === 'bullet') s.active = false;
}

/** A shot's heading in degrees: 0 straight up, positive to the right. */
export const headingDeg = (s: Shot): number => Math.atan2(s.vx, -s.vy) / DEG;
