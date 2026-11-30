// ============================================================
// Microbe Patrol (invaders) — the player's nano-ship.
// Left/right only; holding both (or neither) keeps it still.
// Per-tick code: no allocation here (sim-boundary.test.ts).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { Input, Ship, World } from '../types';
import { WORLD_W } from '../types';
import { INVULNERABLE_FRAMES, SHIP_MAX_X, SHIP_MIN_X, SHIP_SPEED, SHIP_Y } from '../config';

export function moveShip(ship: Ship, input: Input): void {
    const dir: -1 | 0 | 1 = input.left === input.right ? 0 : input.left ? -1 : 1;
    ship.heading = dir;
    const x = ship.x + dir * SHIP_SPEED;
    ship.x = x < SHIP_MIN_X ? SHIP_MIN_X : x > SHIP_MAX_X ? SHIP_MAX_X : x;
}

/**
 * Puts the ship back in the middle of its row, level, and protected for
 * `invulnerableFrames` (2 s by default): after a lost life, and for a new round.
 */
export function resetShip(world: World, invulnerableFrames = INVULNERABLE_FRAMES): void {
    const ship = world.ship;
    ship.x = WORLD_W / 2;
    ship.y = SHIP_Y;
    ship.heading = 0;
    ship.invulnerable = invulnerableFrames;
}
