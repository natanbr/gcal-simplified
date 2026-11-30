// ============================================================
// Microbe Patrol (invaders) — dives (design-v2-weapons.md 5.4 "Dives",
// 5.5 G1, G3, G7). Once a flying level's wave holds its slots, it counts
// diveFrames of calm hold; then a dive is due: the hush starts (nobody
// throws, bomb timers wait) and, as soon as no bomb is in the air, one row
// that still has a live germ leaves its slots for the hook down the wall
// nearer the ship. Never while a hook is in play, so there is one at a
// time, and its side is locked when it starts. movePaths (paths.ts) ends
// the hook, and lifts the hush, once the row has left the ship's band.
// Per-tick code: no allocation here (sim-boundary.test.ts).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { Rng, World } from '../types';
import { WORLD_W } from '../types';
import type { FlightSpec, LevelSpec } from '../levels';
import { MAX_FORMATION_ROWS, TRAIN_GAP } from '../config';
import { randInt } from '../rng';
import { anyBombAlive } from './bombs';

/** One row with a live germ, picked uniformly with the world's rng over a row bitmask (no array); -1 = none. */
function pickRow(world: World, rng: Rng): number {
    let mask = 0;
    let count = 0;
    for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (!e.active || (mask & (1 << e.row)) !== 0) continue;
        mask |= 1 << e.row;
        count += 1;
    }
    if (count === 0) return -1;
    let pick = randInt(rng, 0, count - 1);
    for (let row = 0; row < MAX_FORMATION_ROWS; row++) {
        if ((mask & (1 << row)) === 0) continue;
        if (pick === 0) return row;
        pick -= 1;
    }
    return -1;
}

/** The row's live germs leave their slots for the hook on the wall nearer the ship (G3: locked from here on). */
function startDive(world: World, row: number, flight: FlightSpec): void {
    const side = world.ship.x <= WORLD_W / 2 ? 1 : -1;
    for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (!e.active || e.row !== row) continue;
        e.flight = 'leave';
        e.flightT = 0;
        e.fromX = e.x;
        e.fromY = e.y;
        e.pathSign = side;
        // What it flies once it reaches the wall (movePaths puts it on the hook then).
        e.path = 'hook';
        e.pathPos = 0 - e.col * TRAIN_GAP;
        e.pathSpeed = flight.hookSpeed;
    }
    world.hook.active = true;
    world.hook.side = side;
    world.hook.row = row;
}

/** After movePaths: counts the calm hold, makes a dive due (hush), and starts it once no bomb is in the air. */
export function updateDives(world: World, rng: Rng, spec: LevelSpec): void {
    const flight = spec.flight;
    if (flight === null || world.hook.active) return;
    if (world.hush) {
        if (anyBombAlive(world)) return;
        const row = pickRow(world, rng);
        if (row < 0) world.hush = false;
        else startDive(world, row, flight);
        return;
    }
    let live = 0;
    for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (!e.active) continue;
        if (e.flight !== 'hold') return;
        live += 1;
    }
    if (live === 0) return;
    world.diveTimer += 1;
    if (world.diveTimer < flight.diveFrames) return;
    world.diveTimer = 0;
    world.hush = true;
}
