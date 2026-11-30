// ============================================================
// Microbe Patrol (invaders) — the waves of a rung (design-v2-weapons.md
// D21, D22, G7). One wave is on screen at a time, its rows top first as
// the ladder lists them, every invader at ENEMY_HP of its tier plus its
// bubble's shield (the hits rule). WAVE_ENTRY_FRAMES after a wave is
// cleared the next one comes, but never while a bomb is still falling: the
// delay holds at 1 until the last one is gone. A new wave settles at the
// formation's offset of that moment (sway and descent carry); from
// FLIGHT_FIRST_LEVEL it flies in along paths first (launchEntry, paths.ts).
// The level is clear only once the last wave is.
// Per-tick code: no allocation here (sim-boundary.test.ts). createWorld
// (world.ts) calls spawnWave for wave 0; advanceWaves, every tick, for the rest.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { Rng, World } from '../types';
import { levelSpec, rungSpec } from '../levels';
import { BUBBLE_HP, ENEMY_HP, FORMATION_COLS, WAVE_ENTRY_FRAMES } from '../config';
import { activeEnemyCount } from './combat';
import { anyBombAlive, bombOfRow, nextBombDelay } from './bombs';
import { placeFormation, waveRows } from './formation';
import { markCarrier } from './drops';
import { launchEntry } from './paths';

/** True when the rung's last wave is on screen and no invader of it is left: the level is clear. */
export function levelCleared(world: World): boolean {
    return world.wave >= rungSpec(world.rung).waves.length - 1 && world.waveDelay <= 0 && activeEnemyCount(world) === 0;
}

/**
 * Fills the pool with wave `world.wave` of the rung: FORMATION_COLS invaders per row, rows top
 * first, each at ENEMY_HP of its tier with its bubble's full shield, holding its slot and
 * targetable, each thrower's first bomb staggered inside the level's interval; the wave's
 * flight state starts afresh and the formation offset is kept (D22). A flying level then sets the
 * wave off along its paths (launchEntry), and a carrier wave marks its carrier (drops.ts). Every
 * field is written one by one: nothing is allocated.
 */
export function spawnWave(world: World, rng: Rng): void {
    const spec = levelSpec(world.level);
    const rows = waveRows(world);
    for (let i = 0; i < world.enemies.length; i++) world.enemies[i].active = false;
    let i = 0;
    for (let row = 0; row < rows.length; row++) {
        const tier = rows[row].tier;
        const bubble = rows[row].bubble;
        const throws = bombOfRow(spec, row) !== null;
        for (let col = 0; col < FORMATION_COLS && i < world.enemies.length; col++) {
            const e = world.enemies[i++];
            e.active = true;
            e.tier = tier;
            e.col = col;
            e.row = row;
            e.maxHp = ENEMY_HP[tier];
            e.hp = e.maxHp;
            e.bubble = bubble;
            e.shield = BUBBLE_HP[bubble];
            e.hitFlash = 0;
            e.bombCooldown = throws ? nextBombDelay(spec, rng) : 0;
            e.frozen = 0;
            e.carrier = false;
            e.flight = 'hold';
            e.path = 'circle';
            e.pathPos = 0;
            e.pathSpeed = 0;
            e.pathSign = 1;
            e.loopsLeft = 0;
            e.flightT = 0;
            e.fromX = 0;
            e.fromY = 0;
            e.targetable = true;
            // x and y: placeFormation below.
        }
    }
    world.waveDelay = 0;
    world.carrierWait = 0;
    world.waveAge = 0;
    world.waveLoop = null;
    world.entering = false;
    world.hook.active = false;
    world.diveTimer = 0;
    world.hush = false;
    placeFormation(world);
    if (spec.flight !== null) launchEntry(world, rng, spec.flight);
    markCarrier(world, rng);
}

/**
 * Once the wave on screen is cleared and waves remain: WAVE_ENTRY_FRAMES of delay, held at 1
 * while any bomb is alive (G7), then the next wave spawns. The last wave leaves nothing pending.
 */
export function advanceWaves(world: World, rng: Rng): void {
    if (world.waveDelay <= 0) {
        if (world.wave >= rungSpec(world.rung).waves.length - 1 || activeEnemyCount(world) > 0) return;
        world.waveDelay = WAVE_ENTRY_FRAMES;
    }
    if (world.waveDelay > 1 || !anyBombAlive(world)) world.waveDelay -= 1;
    if (world.waveDelay > 0) return;
    world.wave += 1;
    spawnWave(world, rng);
}
