// ============================================================
// Microbe Patrol (invaders) — building a world.
// The ONLY sim file that allocates (with preallocated.ts): every pool is
// built here at full size, once per level. Nothing here runs per tick:
// sim-boundary.test.ts forbids the per-tick files to import this one.
// A world is a level played at a rung of the ladder (levelPlan.planRung,
// chosen by the session): the level gives bombs, sway and flight, the
// rung the waves. Every invader spawns at ENEMY_HP of its tier plus its
// bubble (the hits rule). createWorld spawns wave 0 (waves.ts spawnWave,
// with its carrier); advanceWaves brings the rest, one at a time.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { Arc, Beam, Bomb, DropSlot, Enemy, Pickup, Pop, Rng, Shot, WeaponLevels, World } from '../types';
import { WEAPON_IDS, WORLD_W } from '../types';
import { rungSpec } from '../levels';
import { MAX_DROPS_PER_TICK, MAX_LIVES, POOL_SIZES, SHIP_Y, SPARE_DROPS_PER_LEVEL } from '../config';
import { spawnWave } from './waves';
import { refreshCapsules } from './drops';
import { weaponLevel } from './weapons';

export { resetShip } from './ship';

/**
 * What may carry over from the level before (all optional; nonsense is ignored). The carrier,
 * pity, spare and caught state never carries: a new world starts them afresh (6.10).
 */
export interface WorldCarry {
    /** Background scroll, so the background does not jump at a level change. */
    scroll?: number;
    /**
     * The level before's capsule pool: those still falling are copied, so one in the air is not lost. Each copy is
     * marked `carried` whatever the source says (its miss arms no spare in the new world).
     */
    pickups?: readonly Readonly<CarriedPickup>[];
}

/** What a carried capsule is read for: not its `carried` mark (a save from before the mark has none). */
type CarriedPickup = Omit<Pickup, 'carried'>;

/** A capsule kind this game has: a weapon or the star (an old save's 'spread' is not). */
function isCapsuleKind(kind: Pickup['capsule']): boolean {
    return kind === 'star' || WEAPON_IDS.includes(kind);
}

/** Copies the carried capsules still falling into the new pool (as many as it holds); nonsense is dropped. */
function carryPickups(into: Pickup[], from: readonly Readonly<CarriedPickup>[] | undefined): void {
    if (from === undefined) return;
    let slot = 0;
    for (const p of from) {
        if (slot >= into.length) return;
        if (!p.active || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !isCapsuleKind(p.capsule)) continue;
        const own = into[slot++];
        own.active = true;
        own.carried = true;
        own.capsule = p.capsule;
        own.x = p.x;
        own.y = p.y;
    }
}

function pool<T>(size: number, make: () => T): T[] {
    const out: T[] = [];
    for (let i = 0; i < size; i++) out.push(make());
    return out;
}

const newEnemy = (): Enemy => ({
    active: false, tier: 'A', col: 0, row: 0, x: 0, y: 0, hp: 0, maxHp: 0, shield: 0, bubble: 0,
    hitFlash: 0, bombCooldown: 0, frozen: 0, carrier: false, flight: 'hold', path: 'circle',
    pathPos: 0, pathSpeed: 0, pathSign: 1, loopsLeft: 0, flightT: 0, fromX: 0, fromY: 0, targetable: false,
});
const newShot = (): Shot => ({
    active: false, kind: 'bullet', x: 0, y: 0, vx: 0, vy: 0, damage: 0, pierce: 0, drill: false, lastHit: -1,
    target: -1, aimed: false, freezes: false,
});
const newBomb = (): Bomb => ({ active: false, kind: 'toxin', x: 0, y: 0, vx: 0, vy: 0 });
const newPickup = (): Pickup => ({ active: false, capsule: 'cannon', x: 0, y: 0, carried: false });
const newBeam = (): Beam => ({ active: false, x: 0, slope: 0, ttl: 0, width: 0, damage: 0 });
const newArc = (): Arc => ({ active: false, x0: 0, y0: 0, x1: 0, y1: 0, ttl: 0 });
const newPop = (): Pop => ({ active: false, x: 0, y: 0, age: 0, size: 1 });
const newDropSlot = (): DropSlot => ({ x: 0, y: 0 });

function wholeIn(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) return min;
    const whole = Math.floor(value);
    return whole < min ? min : whole > max ? max : whole;
}

function ownWeapons(weapons: Readonly<WeaponLevels>): WeaponLevels {
    const own: WeaponLevels = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };
    for (const id of WEAPON_IDS) own[id] = weaponLevel(weapons, id);
    return own;
}

/**
 * A fresh world for `level` played at `rung`: pools at full size, wave 0 in place (its carrier marked), the ship
 * centred. `weapons` is copied (the world owns and mutates its copy); levels, the rung and
 * lives are clamped to what the game can hold. For the next level pass the finished world's
 * weapons, lives and score (and `carry`), with the rung planned for the next level.
 */
export function createWorld(
    level: number, rung: number, weapons: Readonly<WeaponLevels>, lives: number, score: number, rng: Rng,
    carry?: WorldCarry,
): World {
    const scroll = carry?.scroll;
    const world: World = {
        level: wholeIn(level, 1, Number.MAX_SAFE_INTEGER),
        rung: rungSpec(rung).rung,
        wave: 0,
        waveDelay: 0,
        frame: 0,
        lives: wholeIn(lives, 0, MAX_LIVES),
        score: Number.isFinite(score) && score > 0 ? score : 0,
        weapons: ownWeapons(weapons),
        ship: { x: WORLD_W / 2, y: SHIP_Y, invulnerable: 0, heading: 0 },
        formation: { offsetX: 0, offsetY: 0, dir: 1 },
        enemies: pool(POOL_SIZES.enemies, newEnemy),
        shots: pool(POOL_SIZES.shots, newShot),
        bombs: pool(POOL_SIZES.bombs, newBomb),
        pickups: pool(POOL_SIZES.pickups, newPickup),
        beams: pool(POOL_SIZES.beams, newBeam),
        arcs: pool(POOL_SIZES.arcs, newArc),
        pops: pool(POOL_SIZES.pops, newPop),
        signal: null,
        carrierWait: 0,
        dropArmed: false,
        spareDrops: SPARE_DROPS_PER_LEVEL,
        caught: 0,
        dropQueue: pool(MAX_DROPS_PER_TICK, newDropSlot),
        dropCount: 0,
        scroll: scroll !== undefined && Number.isFinite(scroll) ? scroll : 0,
        entering: false,
        waveAge: 0,
        waveLoop: null,
        hook: { active: false, side: 1, row: 0 },
        diveTimer: 0,
        hush: false,
        bandBusy: false,
    };
    carryPickups(world.pickups, carry?.pickups);
    refreshCapsules(world);
    spawnWave(world, rng);
    return world;
}
