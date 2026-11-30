// ============================================================
// Microbe Patrol (invaders) — ONE simulation tick (1/60 s).
//
// The hook calls step() up to 5 times per animation frame (fixed-step
// accumulator) and reads `world.signal` after. Contract:
//  * A pending signal PAUSES the world: step() does nothing until the hook
//    sets `world.signal = null`. A signal is therefore never overwritten.
//  * lives 0 = game over: step() does nothing (no movement, no fire). To
//    play another round the hook sets `lives` and clears the signal; the
//    ship was already reset with 2 s of invulnerability.
//  * The rung's LAST wave cleared = level clear, reported on every step
//    until the hook builds the next level's world (createWorld). An earlier
//    wave cleared only starts the next one (waves.ts).
//  * Several events in one step: pickup > level-clear > a lost life (see
//    step-order.test.ts). A condition left unreported this step is still
//    true on the next one, so a caught capsule is always reported; only a
//    hit in the very frame of the last kill is forgiven. A capsule still
//    falling when the level ends is not this file's: the next world copies
//    it (createWorld's `carry`), and one that falls past the ship is missed.
// The order of the phases is design-v2-weapons.md 9 (WP3, WP3b), pinned by
// step-order.test.ts: the flight phases run right after the formation, and
// invulnerability does not count down while a germ is in the ship's band
// (G8: a hook train takes at most one life).
// No allocation: every entity lives in a pool built by createWorld, every
// signal is preallocated (sim-boundary.test.ts scans this folder).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { Input, Rng, World } from '../types';
import { levelSpec } from '../levels';
import { POP_FRAMES, SCROLL_SPEED } from '../config';
import { LEVEL_CLEAR_SIGNAL } from './preallocated';
import { moveShip } from './ship';
import { moveFormation } from './formation';
import { movePaths } from './paths';
import { updateDives } from './dives';
import { fireWeapons, moveShots, updateBeams } from './weapons';
import { steerMissiles } from './missiles';
import { dropBombs, moveBombs } from './bombs';
import { moveCapsules, spawnDrops, tickCarrier } from './drops';
import { advanceWaves, levelCleared } from './waves';
import { catchPickup, resolveBeamHits, resolveShipHazards, resolveShotHits } from './collisions';

/** Timers that only count down: invulnerability (held while the band is busy), hit flashes, arcs and pops. */
function tickTimers(world: World): void {
    if (world.ship.invulnerable > 0 && !world.bandBusy) world.ship.invulnerable -= 1;
    for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (e.hitFlash > 0) e.hitFlash -= 1;
    }
    for (let i = 0; i < world.arcs.length; i++) {
        const a = world.arcs[i];
        if (!a.active) continue;
        a.ttl -= 1;
        if (a.ttl <= 0) a.active = false;
    }
    for (let i = 0; i < world.pops.length; i++) {
        const p = world.pops[i];
        if (!p.active) continue;
        p.age += 1;
        if (p.age >= POP_FRAMES) p.active = false;
    }
}

export function step(world: World, input: Input, rng: Rng): void {
    if (world.signal !== null || world.lives <= 0) return;
    if (levelCleared(world)) {
        world.signal = LEVEL_CLEAR_SIGNAL;
        return;
    }
    const spec = levelSpec(world.level);
    world.frame += 1;
    world.scroll += SCROLL_SPEED;

    // 1. Time, the ship, the beams, the next wave.
    tickTimers(world);
    moveShip(world.ship, input);
    updateBeams(world);
    advanceWaves(world, rng);
    // 2. The formation, then the flights and the dives.
    moveFormation(world, spec);
    movePaths(world);
    updateDives(world, rng, spec);
    // 3. Shots and bombs.
    fireWeapons(world);
    steerMissiles(world);
    moveShots(world);
    dropBombs(world, spec, rng);
    moveBombs(world);
    // 4. Capsules.
    tickCarrier(world);
    moveCapsules(world);
    // 5. Hits, then this tick's drops, then the catch.
    resolveShotHits(world);
    resolveBeamHits(world);
    spawnDrops(world, rng);
    if (catchPickup(world)) return;
    // 6. The level clear (after the last wave only), then the ship's hazards.
    if (levelCleared(world)) {
        world.signal = LEVEL_CLEAR_SIGNAL;
        return;
    }
    resolveShipHazards(world);
}
