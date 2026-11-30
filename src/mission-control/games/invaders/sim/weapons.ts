// ============================================================
// Microbe Patrol (invaders) — the player's weapons. ALL auto-fire, all at
// once (design-v2-weapons.md 2.5 and 9, WP2). A weapon fires on the frames
// where (frame + its phase) is a multiple of its interval: no cooldown state
// to keep, the same frame always fires the same way, a pause (frame stopped)
// advances nothing, and a level-up takes effect on the next multiple.
//   cannon   1 + split bolts at full power (Q3), fanned SPLIT_FAN_DEG apart,
//            a volley every VOLLEY_INTERVAL[cannon - 1][parts - 1]; every
//            DRILL_PERIOD-th volley is a drill volley, its bolts pass through
//            the Drill level's invaders (see collisions.ts)
//   laser    1 + sub beams fanned LASER_FAN_DEG apart, each with the whole
//            pulse, every LASER_INTERVAL[beams - 1]; a beam stays where it
//            was fired and hurts every targetable invader in its strip
//   electric see electric.ts      missile  see missiles.ts
// The stages come from STAGE_MAIN / STAGE_SUB (preallocated.ts), the tables
// from config.ts.
// Per-tick code: no allocation here (sim-boundary.test.ts).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { FiringWeaponId, WeaponId, WeaponLevels, World } from '../types';
import { WEAPON_TRACK, WORLD_H, WORLD_W } from '../types';
import {
    BULLET_POWER, VOLLEY_INTERVAL, SPLIT_FAN_DEG, DRILL_PERIOD, SHOT_SPEED, SHOT_HALF_H, SHIP_NOSE_DY, MISSILE_HALF,
    MISSILE_INTERVAL, ELECTRIC_INTERVAL, LASER_INTERVAL, LASER_TTL, LASER_WIDTH, LASER_PULSE, LASER_FAN_DEG, FIRE_PHASE,
} from '../config';
import { spawnBeam, spawnShot } from './pools';
import { dischargeElectric } from './electric';
import { fireMissiles } from './missiles';
import { STAGE_MAIN, STAGE_SUB } from './preallocated';

const DEG = Math.PI / 180;
/** The missile's sub steps (WEAPON_TRACK): the first is Aim, the second Freeze. */
const MISSILE_AIM_SUB = 1;
const MISSILE_FREEZE_SUB = 2;

/** A stored weapon level read safely: a whole number 0..its track length, the cannon never below 1. */
export function weaponLevel(weapons: Readonly<WeaponLevels>, id: WeaponId): number {
    const raw = weapons[id];
    const whole = Number.isFinite(raw) ? Math.floor(raw) : 0;
    const floor = id === 'cannon' ? 1 : 0;
    const max = WEAPON_TRACK[id].length;
    return whole < floor ? floor : whole > max ? max : whole;
}

function firesNow(frame: number, interval: number, id: FiringWeaponId): boolean {
    return (frame + FIRE_PHASE[id]) % interval === 0;
}

/**
 * One volley of `parts` bolts at the cannon's power. `volley` counts the volleys of this interval
 * since frame 0: every DRILL_PERIOD-th one is a drill volley, whose bolts pass the Drill level's invaders.
 */
function fireCannon(world: World, main: number, parts: number, volley: number): void {
    const ship = world.ship;
    const noseY = ship.y + SHIP_NOSE_DY;
    const damage = BULLET_POWER[main - 1];
    const passes = volley % DRILL_PERIOD === 0 ? STAGE_MAIN.pierce[weaponLevel(world.weapons, 'pierce')] : 0;
    for (let i = 0; i < parts; i++) {
        const angle = (i - (parts - 1) / 2) * SPLIT_FAN_DEG * DEG;
        const k = spawnShot(world, 'bullet', ship.x, noseY, SHOT_SPEED * Math.sin(angle), -SHOT_SPEED * Math.cos(angle), damage);
        if (k < 0) return;
        world.shots[k].pierce = passes;
        world.shots[k].drill = passes > 0;
    }
}

/** One pulse of `beams` beams, each with the main step's whole width and pulse (B10). */
function fireLaser(world: World, main: number, beams: number): void {
    const width = LASER_WIDTH[main - 1];
    const damagePerFrame = LASER_PULSE[main - 1] / LASER_TTL;
    for (let i = 0; i < beams; i++) {
        const slope = Math.tan((i - (beams - 1) / 2) * LASER_FAN_DEG * DEG);
        if (spawnBeam(world, world.ship.x, slope, LASER_TTL, width, damagePerFrame) < 0) return;
    }
}

export function fireWeapons(world: World): void {
    const weapons = world.weapons;
    const frame = world.frame;

    const cannon = STAGE_MAIN.cannon[weaponLevel(weapons, 'cannon')];
    const parts = 1 + STAGE_MAIN.split[weaponLevel(weapons, 'split')];
    const volleyFrames = VOLLEY_INTERVAL[cannon - 1][parts - 1];
    if (firesNow(frame, volleyFrames, 'cannon')) fireCannon(world, cannon, parts, (frame + FIRE_PHASE.cannon) / volleyFrames);

    const laser = weaponLevel(weapons, 'laser');
    const beams = 1 + STAGE_SUB.laser[laser];
    if (laser > 0 && firesNow(frame, LASER_INTERVAL[beams - 1], 'laser')) fireLaser(world, STAGE_MAIN.laser[laser], beams);

    const electric = weaponLevel(weapons, 'electric');
    if (electric > 0 && firesNow(frame, ELECTRIC_INTERVAL, 'electric')) {
        dischargeElectric(world, STAGE_MAIN.electric[electric], STAGE_SUB.electric[electric]);
    }

    const missile = weaponLevel(weapons, 'missile');
    const rockets = STAGE_MAIN.missile[missile];
    if (missile > 0 && firesNow(frame, MISSILE_INTERVAL[rockets - 1], 'missile')) {
        const sub = STAGE_SUB.missile[missile];
        fireMissiles(world, rockets, sub >= MISSILE_AIM_SUB, sub >= MISSILE_FREEZE_SUB);
    }
}

/**
 * Each live beam loses a frame. A beam stays at the x it was fired from (5.7): a germ crossing
 * its strip is hurt only while inside it. `Beam.damage` is damage PER FRAME to each targetable
 * invader in the strip. Runs before firing, so a new beam keeps its full ttl on its first frame.
 */
export function updateBeams(world: World): void {
    for (let i = 0; i < world.beams.length; i++) {
        const beam = world.beams[i];
        if (!beam.active) continue;
        beam.ttl -= 1;
        if (beam.ttl <= 0) beam.active = false;
    }
}

/** Moves every shot; one that leaves the field frees its slot. */
export function moveShots(world: World): void {
    const margin = SHOT_HALF_H + MISSILE_HALF;
    for (let i = 0; i < world.shots.length; i++) {
        const s = world.shots[i];
        if (!s.active) continue;
        s.x += s.vx;
        s.y += s.vy;
        if (s.y < -margin || s.y > WORLD_H + margin || s.x < -margin || s.x > WORLD_W + margin) {
            s.active = false;
        }
    }
}
