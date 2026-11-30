// ============================================================
// Microbe Patrol (invaders) — who touches what.
// Boxes are axis-aligned and centred. The ship has two: the small HIT box
// (bombs and flying germs), well inside the sprite, and the big CATCH box
// (capsules). What costs a life: a bomb on the hit box, a germ flying a path
// on it (the hook, 5.5), or the formation reaching the ship's row
// (FORMATION_REACH_Y; only holding invaders count). Nothing costs a life
// while invulnerable.
// Per-tick code: no allocation here (sim-boundary.test.ts).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { Enemy, Shot, World } from '../types';
import {
    BOMB_HALF, ENEMY_HALF, FORMATION_REACH_Y, LASER_HIT_HALF, MISSILE_BLAST, MISSILE_FREEZE_FRAMES,
    MISSILE_HALF, MISSILE_SPLASH, PICKUP_HALF, PICKUP_POINTS, SHIP_CATCH_HALF_H, SHIP_CATCH_HALF_W,
    SHIP_HIT_HALF_H, SHIP_HIT_HALF_W, SHIP_NOSE_DY, SHOT_HALF_H, SHOT_HALF_W,
} from '../config';
import { levelSpec } from '../levels';
import { LIFE_LOST_SIGNALS, LIVES_OUT_SIGNAL, PICKUP_SIGNALS } from './preallocated';
import { damageEnemy, lowestEnemyY } from './combat';
import { spawnPop } from './pools';
import { resetShip } from './ship';
import { retreatFormation } from './formation';
import { bombOfRow } from './bombs';

function overlaps(
    ax: number, ay: number, aHalfW: number, aHalfH: number,
    bx: number, by: number, bHalfW: number, bHalfH: number,
): boolean {
    return Math.abs(ax - bx) < aHalfW + bHalfW && Math.abs(ay - by) < aHalfH + bHalfH;
}

/** A shot's box touches an invader's box. */
function touches(s: Readonly<Shot>, halfW: number, halfH: number, e: Readonly<Enemy>): boolean {
    const half = ENEMY_HALF[e.tier];
    return overlaps(s.x, s.y, halfW, halfH, e.x, e.y, half, half);
}

/** Freeze (D16): a live invader whose row throws at this level (bomberRows) stops throwing for MISSILE_FREEZE_FRAMES. */
function freezeThrower(world: World, index: number): void {
    const e = world.enemies[index];
    if (e.active && bombOfRow(levelSpec(world.level), e.row) !== null) e.frozen = MISSILE_FREEZE_FRAMES;
}

/** A missile's blast: every OTHER live, targetable invader within MISSILE_BLAST px of the struck one's centre. */
function blast(world: World, struck: number, cx: number, cy: number, damage: number, freezes: boolean): void {
    const r2 = MISSILE_BLAST * MISSILE_BLAST;
    for (let k = 0; k < world.enemies.length; k++) {
        const e = world.enemies[k];
        if (k === struck || !e.active || !e.targetable) continue;
        const dx = e.x - cx;
        const dy = e.y - cy;
        if (dx * dx + dy * dy > r2) continue;
        damageEnemy(world, k, damage * MISSILE_SPLASH);
        if (freezes) freezeThrower(world, k);
    }
}

/**
 * A bolt against the targetable invaders: at most one hit a tick. With passes left (`pierce`) it
 * flies on and never hits that invader again (`lastHit`); else it stops. While it is still inside
 * the box of the invader it hit last it hits nothing, so where two boxes overlap it passes them one
 * after the other and never hits one twice (lastHit alone would hit A, then B, then A again).
 */
function boltHits(world: World, s: Shot): void {
    const last = s.lastHit;
    if (last >= 0) {
        const passed = world.enemies[last];
        if (passed.active && touches(s, SHOT_HALF_W, SHOT_HALF_H, passed)) return;
    }
    for (let j = 0; j < world.enemies.length; j++) {
        const e = world.enemies[j];
        if (j === last || !e.active || !e.targetable || !touches(s, SHOT_HALF_W, SHOT_HALF_H, e)) continue;
        damageEnemy(world, j, s.damage);
        if (s.pierce > 0) {
            s.pierce -= 1;
            s.lastHit = j;
        } else {
            s.active = false;
        }
        return;
    }
}

/** A missile against the targetable invaders: it bursts on the first it touches, with its blast (and Freeze). */
function missileHits(world: World, s: Shot): void {
    for (let j = 0; j < world.enemies.length; j++) {
        const e = world.enemies[j];
        if (!e.active || !e.targetable || !touches(s, MISSILE_HALF, MISSILE_HALF, e)) continue;
        s.active = false;
        const cx = e.x;
        const cy = e.y;
        damageEnemy(world, j, s.damage);
        if (s.freezes) freezeThrower(world, j);
        blast(world, j, cx, cy, s.damage, s.freezes);
        spawnPop(world, cx, cy, 1);
        return;
    }
}

/** Bullets and missiles against live, targetable invaders. */
export function resolveShotHits(world: World): void {
    for (let i = 0; i < world.shots.length; i++) {
        const s = world.shots[i];
        if (!s.active) continue;
        if (s.kind === 'missile') missileHits(world, s);
        else boltHits(world, s);
    }
}

/**
 * Every live beam hurts, every frame it lives, each targetable invader in its strip: within
 * LASER_HIT_HALF + the invader's half of the beam's line, x + (noseY - y) × slope at the invader's height.
 */
export function resolveBeamHits(world: World): void {
    const noseY = world.ship.y + SHIP_NOSE_DY;
    for (let i = 0; i < world.beams.length; i++) {
        const beam = world.beams[i];
        if (!beam.active) continue;
        for (let j = 0; j < world.enemies.length; j++) {
            const e = world.enemies[j];
            if (!e.active || !e.targetable) continue;
            const lineX = beam.x + (noseY - e.y) * beam.slope;
            if (Math.abs(e.x - lineX) < LASER_HIT_HALF + ENEMY_HALF[e.tier]) damageEnemy(world, j, beam.damage);
        }
    }
}

/** A capsule touching the catch box: removed, scored, counted (no spare once one is caught) and signalled. Returns true when caught. */
export function catchPickup(world: World): boolean {
    const ship = world.ship;
    for (let i = 0; i < world.pickups.length; i++) {
        const p = world.pickups[i];
        if (!p.active) continue;
        if (!overlaps(ship.x, ship.y, SHIP_CATCH_HALF_W, SHIP_CATCH_HALF_H, p.x, p.y, PICKUP_HALF, PICKUP_HALF)) continue;
        p.active = false;
        world.score += PICKUP_POINTS;
        world.caught += 1;
        world.signal = PICKUP_SIGNALS[p.capsule];
        return true;
    }
    return false;
}

/**
 * One life off (never below 0), and the signal for it. The ship is reset
 * either way, so after lives-out the hook can give lives back and clear the
 * signal to play on in the same world (the formation keeps its damage).
 */
function loseLife(world: World, formationReached: boolean): void {
    const ship = world.ship;
    spawnPop(world, ship.x, ship.y, 2);
    world.lives = world.lives > 1 ? world.lives - 1 : 0;
    if (world.lives === 0) {
        world.signal = LIVES_OUT_SIGNAL;
    } else {
        const last = LIFE_LOST_SIGNALS.length - 1;
        world.signal = LIFE_LOST_SIGNALS[world.lives < last ? world.lives : last];
    }
    resetShip(world);
    if (formationReached) retreatFormation(world);
}

/**
 * Bombs on the hit box, then a germ flying a path on the hull (5.5: it is not hurt and flies on),
 * then the formation's holding invaders on the ship's row (lowestEnemyY). At most one life per step.
 */
export function resolveShipHazards(world: World): void {
    const ship = world.ship;
    if (ship.invulnerable > 0) return;
    for (let i = 0; i < world.bombs.length; i++) {
        const b = world.bombs[i];
        if (!b.active) continue;
        if (!overlaps(ship.x, ship.y, SHIP_HIT_HALF_W, SHIP_HIT_HALF_H, b.x, b.y, BOMB_HALF, BOMB_HALF)) continue;
        b.active = false;
        loseLife(world, false);
        return;
    }
    for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (!e.active || e.flight !== 'path') continue;
        const half = ENEMY_HALF[e.tier];
        if (!overlaps(ship.x, ship.y, SHIP_HIT_HALF_W, SHIP_HIT_HALF_H, e.x, e.y, half, half)) continue;
        loseLife(world, false);
        return;
    }
    if (lowestEnemyY(world) >= FORMATION_REACH_Y) loseLife(world, true);
}
