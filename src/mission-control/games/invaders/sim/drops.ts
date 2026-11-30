// ============================================================
// Microbe Patrol (invaders) — upgrade capsules come from carriers
// (design-v2-weapons.md D1-D7 and section 6).
//  * Hard invaders of a wave: its two toughest tiers present (by ENEMY_HP),
//    never A. A carrier wave marks one of them, picked by the world's rng,
//    as the carrier (waves.ts calls markCarrier when the wave spawns).
//  * A dead carrier, or a hard kill while `dropArmed`, queues a drop
//    (damageEnemy → dropOnKill); spawnDrops turns the queue into capsules
//    after the collisions of the same tick, each rolled then: a weapon, or a
//    gold star once every weapon is maxed (Q8).
//  * Pity: a carrier targetable for PITY_FRAMES loses its mark and arms the
//    next hard kill. A capsule missed while none was caught arms one
//    replacement, once a level. Catching is in collisions.ts.
// Per-tick code: no allocation here (sim-boundary.test.ts).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { CapsuleKind, Enemy, EnemyTier, Rng, WeaponId, WeaponLevels, World } from '../types';
import { WEAPON_IDS, WEAPON_TRACK, WORLD_H, WORLD_W } from '../types';
import {
    CARRIERS_EARLY, CARRIERS_LATE, CARRIERS_LATE_FROM_LEVEL, ENEMY_HP, PICKUP_HALF, PICKUP_SPEED,
    PICKUP_WEIGHT_OWNED, PICKUP_WEIGHT_UNOWNED, PITY_FRAMES,
} from '../config';
import { rungSpec } from '../levels';
import { randInt } from '../rng';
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

/**
 * On a carrier wave, marks one live hard invader of it as the carrier, picked uniformly with the
 * world's rng (6.3); also when every weapon is maxed (its capsule is then a star). Called once the
 * wave's pool is filled.
 */
export function markCarrier(world: World, rng: Rng): void {
    if (!isCarrierWave(world)) return;
    let count = 0;
    for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (e.active && isHardTier(world, e.tier)) count++;
    }
    if (count === 0) return;
    let pick = randInt(rng, 0, count - 1);
    for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (!e.active || !isHardTier(world, e.tier)) continue;
        if (pick === 0) {
            e.carrier = true;
            return;
        }
        pick--;
    }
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

function rollWeight(weapons: Readonly<WeaponLevels>, id: WeaponId): number {
    const level = weapons[id];
    if (!(level > 0)) return PICKUP_WEIGHT_UNOWNED;
    return level >= WEAPON_TRACK[id].length ? 0 : PICKUP_WEIGHT_OWNED;
}

/** A capsule's content (6.5): weight 3 for a weapon not owned, 1 below its max, 0 at max; all 0 → the gold star. */
export function rollCapsule(weapons: Readonly<WeaponLevels>, rng: Rng): CapsuleKind {
    let total = 0;
    for (let i = 0; i < WEAPON_IDS.length; i++) total += rollWeight(weapons, WEAPON_IDS[i]);
    if (total <= 0) return 'star';
    let roll = rng() * total;
    for (let i = 0; i < WEAPON_IDS.length; i++) {
        const id = WEAPON_IDS[i];
        const weight = rollWeight(weapons, id);
        if (weight <= 0) continue;
        if (roll < weight) return id;
        roll -= weight;
    }
    // Rounding can leave `roll` a hair above the last weight: that is the last weapon that has one.
    for (let i = WEAPON_IDS.length - 1; i >= 0; i--) {
        if (rollWeight(weapons, WEAPON_IDS[i]) > 0) return WEAPON_IDS[i];
    }
    return 'star';
}

/** Turns this tick's queued drops into falling capsules at their x (kept PICKUP_HALF inside the walls) and y (6.4). */
export function spawnDrops(world: World, rng: Rng): void {
    for (let k = 0; k < world.dropCount; k++) {
        const slot = world.dropQueue[k];
        const i = firstFree(world.pickups);
        if (i < 0) continue;
        const p = world.pickups[i];
        p.active = true;
        p.capsule = rollCapsule(world.weapons, rng);
        p.x = slot.x < PICKUP_HALF ? PICKUP_HALF : slot.x > WORLD_W - PICKUP_HALF ? WORLD_W - PICKUP_HALF : slot.x;
        p.y = slot.y;
    }
    world.dropCount = 0;
}

/** Capsules fall; one past the bottom is missed (6.7): while none was caught this level, the spare arms the next hard kill, once. */
export function moveCapsules(world: World): void {
    for (let i = 0; i < world.pickups.length; i++) {
        const p = world.pickups[i];
        if (!p.active) continue;
        p.y += PICKUP_SPEED;
        if (p.y <= WORLD_H + PICKUP_HALF) continue;
        p.active = false;
        if (world.caught === 0 && world.spareDrops > 0) {
            world.spareDrops -= 1;
            world.dropArmed = true;
        }
    }
}
