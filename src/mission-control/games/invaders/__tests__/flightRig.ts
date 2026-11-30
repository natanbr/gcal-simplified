// ============================================================
// Microbe Patrol flight tests — staging a flying world.
// From FLIGHT_FIRST_LEVEL every wave flies in along paths (design-v2-
// weapons.md section 5), so a test about something else (layout,
// bombs, drops) lands the wave first: landWave puts every live invader
// in its slot, holding and targetable, with no hook, hush or preview.
// The flight suites themselves step the real sim with `quiet`: nothing
// dies (shots are removed) and nothing else hurts (bombs are removed).
// Test-only by location (__tests__/), see test-kit-boundary.test.ts.
// ============================================================

import type { Enemy, Input, Rng, WeaponLevels, World } from '../types';
import { START_LIVES } from '../types';
import { PREVIEW_FRAMES } from '../config';
import { levelSpec, type FlightSpec } from '../levels';
import { createRng } from '../rng';
import { homeX, homeY, moveFormation, placeFormation } from '../sim/formation';
import { movePaths } from '../sim/paths';
import { updateDives } from '../sim/dives';
import { step } from '../sim/step';
import { createWorld } from '../sim/world';

export const BASE: WeaponLevels = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };
export const IDLE: Input = { left: false, right: false };

/** The flight spec of a flying level; throws for L1-L2, so a test cannot silently run static. */
export function flightOf(level: number): FlightSpec {
    const flight = levelSpec(level).flight;
    if (flight === null) throw new Error(`L${level} does not fly`);
    return flight;
}

export const live = (world: World): Enemy[] => world.enemies.filter(e => e.active);

/** A fresh world at `level` played at `rung` with the base cannon: from L3 its wave is already flying in. */
export const flying = (level: number, rung = level, seed = 1): World =>
    createWorld(level, rung, BASE, START_LIVES, 0, createRng(seed));

/** The flight phases of one step, in step order: the formation, the paths, the dives. */
export function flightTick(world: World, rng: Rng): void {
    const spec = levelSpec(world.level);
    moveFormation(world, spec);
    movePaths(world);
    updateDives(world, rng, spec);
}

export function germ(world: World, row: number, col: number): Enemy {
    const e = world.enemies.find(x => x.active && x.row === row && x.col === col);
    if (e === undefined) throw new Error(`no live germ at row ${row}, col ${col}`);
    return e;
}

/** Exactly in its slot: its grid home plus the formation offset of this tick. */
export const atSlot = (world: World, e: Enemy): boolean =>
    e.x === homeX(e.col) + world.formation.offsetX && e.y === homeY(world, e.row) + world.formation.offsetY;

/** Every live invader in its slot, holding and targetable; the wave arrived, no hook, hush or preview. */
export function landWave(world: World): void {
    for (const e of world.enemies) {
        if (!e.active) continue;
        e.flight = 'hold';
        e.flightT = 0;
        e.targetable = true;
    }
    world.entering = false;
    world.hook.active = false;
    world.hush = false;
    world.bandBusy = false;
    world.diveTimer = 0;
    world.waveAge = PREVIEW_FRAMES;
    placeFormation(world);
}

/** One step in which nothing dies and nothing but a germ can hurt: shots and bombs are removed after it. */
export function quiet(world: World, input: Input, rng: Rng, keepBombs = false): void {
    step(world, input, rng);
    for (const s of world.shots) s.active = false;
    if (!keepBombs) for (const b of world.bombs) b.active = false;
}

/** The x a dodging child heads for: the far side's free lane while a hook is in play, else stays put. */
export function dodgeInput(world: World, laneCentreLeftHook: number, out: Input): void {
    let want = world.ship.x;
    if (world.hook.active) want = world.hook.side > 0 ? laneCentreLeftHook : 600 - laneCentreLeftHook;
    const dx = want - world.ship.x;
    out.left = dx < -3;
    out.right = dx > 3;
}
