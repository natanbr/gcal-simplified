// ============================================================
// Microbe Patrol (invaders) — missiles (design-v2-weapons.md D16).
// A volley of `count` rockets fans out from the nose. Without Aim they fly
// straight: no target, never a turn. With Aim each rocket of a volley takes
// its own invader at launch: the targetable ones within MISSILE_AIM_WINDOW_X
// of the ship's x, nearest to the nose first (rocket k takes the k-th, in
// turn when there are fewer). An aimed rocket turns toward its target a share
// (MISSILE_TURN) of the way each frame; when the target dies or stops being
// targetable it takes the targetable invader nearest to it inside the
// window round the ship's x, or flies straight on when there is none.
// The blast and Freeze are resolved in collisions.ts.
// Per-tick code: no allocation here (sim-boundary.test.ts).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { World } from '../types';
import {
    MISSILE_AIM_WINDOW_X, MISSILE_DAMAGE, MISSILE_LOCK_DIST, MISSILE_SPEED, MISSILE_SPREAD_VX, MISSILE_TURN,
    SHIP_NOSE_DY,
} from '../config';
import { AIM_SCRATCH } from './preallocated';
import { spawnShot } from './pools';
import { nearestTargetable } from './targeting';

const ANYWHERE = Number.POSITIVE_INFINITY;

/** One volley: `count` rockets (the main step, 1..MAX_MISSILES), MISSILE_DAMAGE each, with or without Aim and Freeze. */
export function fireMissiles(world: World, count: number, aim: boolean, freeze: boolean): void {
    const ship = world.ship;
    const noseY = ship.y + SHIP_NOSE_DY;
    const damage = MISSILE_DAMAGE;
    let found = 0;
    if (aim) {
        while (found < count) {
            const j = nearestTargetable(world, ship.x, noseY, ANYWHERE, ship.x, MISSILE_AIM_WINDOW_X, AIM_SCRATCH, found);
            if (j < 0) break;
            AIM_SCRATCH[found++] = j;
        }
    }
    for (let k = 0; k < count; k++) {
        // Fan a volley out evenly: 1 rocket straight up, the outer ones MISSILE_SPREAD_VX to either side.
        const vx = count === 1 ? 0 : MISSILE_SPREAD_VX * ((2 * k) / (count - 1) - 1);
        const i = spawnShot(world, 'missile', ship.x, noseY, vx, -MISSILE_SPEED, damage);
        if (i < 0) return;
        const s = world.shots[i];
        s.aimed = aim;
        s.freezes = freeze;
        s.target = found > 0 ? AIM_SCRATCH[k % found] : -1;
    }
}

export function steerMissiles(world: World): void {
    const shipX = world.ship.x;
    for (let i = 0; i < world.shots.length; i++) {
        const s = world.shots[i];
        if (!s.active || s.kind !== 'missile' || !s.aimed) continue;
        if (s.target >= 0) {
            const held = world.enemies[s.target];
            if (!held.active || !held.targetable) s.target = -1;
        }
        if (s.target < 0) {
            s.target = nearestTargetable(world, s.x, s.y, ANYWHERE, shipX, MISSILE_AIM_WINDOW_X, AIM_SCRATCH, 0);
        }
        if (s.target < 0) continue;
        const target = world.enemies[s.target];
        const dx = target.x - s.x;
        const dy = target.y - s.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 1e-6) continue;
        const wantVx = (dx / dist) * MISSILE_SPEED;
        const wantVy = (dy / dist) * MISSILE_SPEED;
        if (dist < MISSILE_LOCK_DIST) {
            // Close in: fly straight at it. A turn-limited missile could circle a target forever.
            s.vx = wantVx;
            s.vy = wantVy;
            continue;
        }
        s.vx += (wantVx - s.vx) * MISSILE_TURN;
        s.vy += (wantVy - s.vy) * MISSILE_TURN;
        const speed = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
        if (speed > 1e-6) {
            s.vx = (s.vx / speed) * MISSILE_SPEED;
            s.vy = (s.vy / speed) * MISSILE_SPEED;
        }
    }
}
