// ============================================================
// Microbe Patrol (invaders) — upgrade capsules come from carriers
// (design-v2-weapons.md D1-D7 and section 6).
//  * Hard invaders of a wave: its two toughest tiers present (by ENEMY_HP),
//    never A. A carrier wave marks one of them as the carrier (waves.ts
//    calls markCarrier when the wave spawns): a fixed slot, never a roll.
//  * A dead carrier, or a hard kill while `dropArmed`, queues a drop
//    (damageEnemy → dropOnKill); spawnDrops turns the queue into capsules
//    after the collisions of the same tick. A capsule holds what 3 right
//    gives (upgradePath capsuleKindOf): the cannon, then the path head, a
//    gold star once every weapon is maxed (Q8); refreshCapsules keeps the
//    falling ones up to date when a quiz changes the loadout (v4, 6.5).
//  * Nothing here reads the rng (owner, 2026-11-30): the same kills give the
//    same carriers and the same capsules, whatever the seed.
//  * Pity: a carrier targetable for PITY_FRAMES loses its mark and arms the
//    next hard kill. A capsule missed while none was caught arms one
//    replacement, once a level; one carried from the level before does not
//    (`carried`). Catching is in collisions.ts.
// Per-tick code: no allocation here (sim-boundary.test.ts).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { Enemy, EnemyTier, World } from '../types';
import { WORLD_H, WORLD_W } from '../types';
import {
    CARRIERS_EARLY, CARRIERS_LATE, CARRIERS_LATE_FROM_LEVEL, ENEMY_HP, FORMATION_COLS, PICKUP_HALF, PICKUP_SPEED,
    PITY_FRAMES,
} from '../config';
import { rungSpec } from '../levels';
import { capsuleKindOf } from '../upgradePath';
import { firstFree } from './pools';
import { waveRows } from './formation';

// ---- Hard invaders and carriers ----------------------------------------

/** True when `tier` is one of the two toughest tiers (by ENEMY_HP) of the wave on screen. Never A (6.1). */
export function isHardTier(world: World, tier: EnemyTier): boolean {
    if (tier === 'A') return false;
    const rows = waveRows(world);
    let first = 0;
    let second = 0;
    // A, the weakest tier, can only ever come second: the line above keeps it out.
    for (let r = 0; r < rows.length; r++) {
        const hp = ENEMY_HP[rows[r].tier];
        if (hp > first) {
            second = first;
            first = hp;
        } else if (hp < first && hp > second) {
            second = hp;
        }
    }
    const hp = ENEMY_HP[tier];
    return hp === first || hp === second;
}

/** Carriers a level has (6.2): CARRIERS_EARLY to L4, CARRIERS_LATE from L5, never more than its waves (one a wave). */
function carriersOf(world: World): number {
    const waves = rungSpec(world.rung).waves.length;
    const n = world.level < CARRIERS_LATE_FROM_LEVEL ? CARRIERS_EARLY : CARRIERS_LATE;
    return n < waves ? n : waves;
}

/** Carrier i (0-based) sits in wave floor(i × waves / carriers): 1 wave 0 · 2-3 waves 0, 1 · 4-5 waves 0, 2 · 6 waves 0, 3. */
function isCarrierWave(world: World): boolean {
    const waves = rungSpec(world.rung).waves.length;
    const n = carriersOf(world);
    for (let i = 0; i < n; i++) if (Math.floor((i * waves) / n) === world.wave) return true;
    return false;
}

/** The formation's middle column (2 of 0-4): the slot the ship starts under. */
const MIDDLE_COL = (FORMATION_COLS - 1) / 2;

function fromMiddle(col: number): number {
    return col > MIDDLE_COL ? col - MIDDLE_COL : MIDDLE_COL - col;
}

/** Carrier order: the tougher tier, then the lower row (nearer the ship), then the column nearer the middle, then the left one. */
function carriesBefore(e: Enemy, than: Enemy): boolean {
    const hp = ENEMY_HP[e.tier];
    const otherHp = ENEMY_HP[than.tier];
    if (hp !== otherHp) return hp > otherHp;
    if (e.row !== than.row) return e.row > than.row;
    const d = fromMiddle(e.col);
    const otherD = fromMiddle(than.col);
    return d !== otherD ? d < otherD : e.col < than.col;
}

/**
 * On a carrier wave, marks one live hard invader of it as the carrier (6.3): a fixed slot, no rng. The
 * toughest tier present, its lowest row, the middle column; a slot that is empty falls back along
 * carriesBefore (the nearest column, then the row above). Also when every weapon is maxed (its capsule
 * is then a star). Called once the wave's pool is filled. A carrier that stays out of reach is pity's.
 */
export function markCarrier(world: World): void {
    if (!isCarrierWave(world)) return;
    let best = -1;
    for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (!e.active || !isHardTier(world, e.tier)) continue;
        if (best < 0 || carriesBefore(e, world.enemies[best])) best = i;
    }
    if (best >= 0) world.enemies[best].carrier = true;
}

// ---- The drop -----------------------------------------------------------

function queueDrop(world: World, x: number, y: number): void {
    // A third qualifying kill in one tick cannot happen under these rules (6.8); it would be dropped.
    if (world.dropCount >= world.dropQueue.length) return;
    const slot = world.dropQueue[world.dropCount];
    slot.x = x;
    slot.y = y;
    world.dropCount += 1;
}

/**
 * Called by damageEnemy for every kill. A carrier queues its capsule and leaves `dropArmed` as it
 * was (6.8); otherwise a hard kill while `dropArmed` queues one and disarms.
 */
export function dropOnKill(world: World, e: Enemy): void {
    if (e.carrier) {
        e.carrier = false;
        queueDrop(world, e.x, e.y);
        return;
    }
    if (world.dropArmed && isHardTier(world, e.tier)) {
        world.dropArmed = false;
        queueDrop(world, e.x, e.y);
    }
}

/** Pity (6.6): counts the frames the live carrier is targetable; at PITY_FRAMES it loses its mark and the next hard kill drops. */
export function tickCarrier(world: World): void {
    for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (!e.active || !e.carrier) continue;
        if (!e.targetable) return;
        world.carrierWait += 1;
        if (world.carrierWait >= PITY_FRAMES) {
            e.carrier = false;
            world.dropArmed = true;
        }
        return;
    }
}

/** Every falling capsule holds what 3 right gives now: call it whenever the loadout changes (6.5, option A). */
export function refreshCapsules(world: World): void {
    for (let i = 0; i < world.pickups.length; i++) {
        const p = world.pickups[i];
        if (p.active) p.capsule = capsuleKindOf(world.weapons);
    }
}

/** Turns this tick's queued drops into falling capsules at their x (kept PICKUP_HALF inside the walls) and y (6.4). */
export function spawnDrops(world: World): void {
    for (let k = 0; k < world.dropCount; k++) {
        const slot = world.dropQueue[k];
        const i = firstFree(world.pickups);
        if (i < 0) continue;
        const p = world.pickups[i];
        p.active = true;
        p.carried = false; // the slot may have held a carried capsule
        p.capsule = capsuleKindOf(world.weapons);
        p.x = slot.x < PICKUP_HALF ? PICKUP_HALF : slot.x > WORLD_W - PICKUP_HALF ? WORLD_W - PICKUP_HALF : slot.x;
        p.y = slot.y;
    }
    world.dropCount = 0;
}

/**
 * Capsules fall; one past the bottom is missed (6.7): while none was caught this level, the spare arms the next hard
 * kill, once. A capsule carried over from the level before is not this level's to replace.
 */
export function moveCapsules(world: World): void {
    for (let i = 0; i < world.pickups.length; i++) {
        const p = world.pickups[i];
        if (!p.active) continue;
        p.y += PICKUP_SPEED;
        if (p.y <= WORLD_H + PICKUP_HALF) continue;
        p.active = false;
        if (!p.carried && world.caught === 0 && world.spareDrops > 0) {
            world.spareDrops -= 1;
            world.dropArmed = true;
        }
    }
}
