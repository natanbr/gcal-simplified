// ============================================================
// Microbe Patrol (invaders) — invader bombs (design-v2-weapons.md D20, D32).
// Throwers are formation ROWS (levelSpec.bomberRows): row 0 throws toxin
// from L5, row 1 drops from L7. Each live thrower counts its own
// bombCooldown down and, at 0, drops a bomb from below itself, then rolls
// its next wait in the level's [min, max] interval. From L10 a drop aims
// at the ship's x (vx, at most ±BOMB_AIM_MAX_VX); toxin always falls
// straight. A thrower must be targetable and not on the hook; during a
// hush nobody throws and no bomb timer counts down. A frozen invader
// (Freeze) counts `frozen` down, in a hush too, and its bomb timer waits.
// Bombs move by (vx, vy) and free their slot past the bottom.
// Per-tick code: no allocation here (sim-boundary.test.ts).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { BombKind, Enemy, Rng, World } from '../types';
import { WORLD_H } from '../types';
import type { LevelSpec } from '../levels';
import { BOMB_AIM_MAX_VX, BOMB_HALF, BOMB_SPAWN_DY, SHIP_Y } from '../config';
import { randInt } from '../rng';
import { firstFree } from './pools';

function spawnBomb(world: World, kind: BombKind, x: number, y: number, vx: number, vy: number): void {
    const i = firstFree(world.bombs);
    if (i < 0) return;
    const bomb = world.bombs[i];
    bomb.active = true;
    bomb.kind = kind;
    bomb.x = x;
    bomb.y = y;
    bomb.vx = vx;
    bomb.vy = vy;
}

/** Frames until a thrower's next bomb, rolled in the level's interval (0 when nothing throws). */
export function nextBombDelay(spec: LevelSpec, rng: Rng): number {
    if (spec.bombIntervalMax <= 0) return 0;
    return randInt(rng, spec.bombIntervalMin, spec.bombIntervalMax);
}

/** The bomb `row` throws at this level, or null (a row past the table never throws). */
export function bombOfRow(spec: LevelSpec, row: number): BombKind | null {
    return row >= 0 && row < spec.bomberRows.length ? spec.bomberRows[row] : null;
}

/** Targetable and not on the hook (D32, Q15: one flying a loop may throw). */
function mayThrow(e: Readonly<Enemy>): boolean {
    return e.targetable && !(e.flight === 'path' && e.path === 'hook');
}

/**
 * An aimed drop's sideways speed: (ship.x - x) × vy / (SHIP_Y - y), clamped to ±BOMB_AIM_MAX_VX.
 * A thrower at or below the ship's line has nothing to aim down at: it drops straight.
 */
function aimVx(world: World, x: number, y: number, vy: number): number {
    const dy = SHIP_Y - y;
    if (!(dy > 0)) return 0;
    const vx = ((world.ship.x - x) * vy) / dy;
    return vx > BOMB_AIM_MAX_VX ? BOMB_AIM_MAX_VX : vx < -BOMB_AIM_MAX_VX ? -BOMB_AIM_MAX_VX : vx;
}

export function dropBombs(world: World, spec: LevelSpec, rng: Rng): void {
    for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (!e.active) continue;
        if (e.frozen > 0) {
            e.frozen -= 1;
            continue;
        }
        if (world.hush || spec.bombIntervalMax <= 0) continue;
        const kind = bombOfRow(spec, e.row);
        if (kind === null || !mayThrow(e)) continue;
        e.bombCooldown -= 1;
        if (e.bombCooldown > 0) continue;
        const vx = kind === 'drop' && spec.aimedDrops ? aimVx(world, e.x, e.y, spec.bombSpeed) : 0;
        spawnBomb(world, kind, e.x, e.y + BOMB_SPAWN_DY, vx, spec.bombSpeed);
        e.bombCooldown = nextBombDelay(spec, rng);
    }
}

/** A bomb is in the air: a dive waits for it to go (G7), and so does a new wave (waves.ts). */
export function anyBombAlive(world: World): boolean {
    for (let i = 0; i < world.bombs.length; i++) if (world.bombs[i].active) return true;
    return false;
}

export function moveBombs(world: World): void {
    for (let i = 0; i < world.bombs.length; i++) {
        const b = world.bombs[i];
        if (!b.active) continue;
        b.x += b.vx;
        b.y += b.vy;
        if (b.y > WORLD_H + BOMB_HALF) b.active = false;
    }
}
