// The formation: sway, descent and the reach rule (design-v2-weapons.md D22, D33).
// Bombs moved to bombs.test.ts (WP3: throwers by row).
import { describe, it, expect } from 'vitest';
import type { Input, WeaponLevels, World } from '../types';
import { createRng } from '../rng';
import { levelSpec } from '../levels';
import { SWAY_RANGE, FORMATION_RETREAT, FORMATION_REACH_Y } from '../config';
import { PATHS, PATH_STEP } from '../pathLibrary';
import { landWave } from '../__tests__/flightRig';
import { createWorld } from './world';
import { step } from './step';
import { placeFormation, retreatFormation } from './formation';
import { lowestEnemyY } from './combat';

const BASE: WeaponLevels = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };
const IDLE: Input = { left: false, right: false };
const rng = createRng(31);

function makeWorld(level: number): World {
    // Played at rung = level (the typical loadout's plan): the rung's wave 0 is what spawns.
    const world = createWorld(level, level, BASE, 9, 0, createRng(8));
    for (const e of world.enemies) { e.hp = 1e9; e.maxHp = 1e9; }
    // An untouchable ship: no bomb or descent ends these tests with a lost life.
    world.ship.invulnerable = 1e9;
    return world;
}

/** Steps until the sway has turned round `turns` times (or 3000 frames); returns the turns seen. */
function playTurns(world: World, turns: number): number {
    let dir = world.formation.dir;
    let seen = 0;
    for (let i = 0; i < 3000 && seen < turns; i++) {
        step(world, IDLE, rng);
        world.signal = null;
        if (world.formation.dir !== dir) { seen++; dir = world.formation.dir; }
    }
    return seen;
}

describe('formation movement', () => {
    it('L3 sways slowly within its range, turns round at both ends, never descends', () => {
        const world = makeWorld(3);
        const speed = levelSpec(3).swaySpeed;
        let turns = 0;
        let dir = world.formation.dir;
        let last = world.formation.offsetX;
        for (let i = 0; i < 2000; i++) {
            step(world, IDLE, rng);
            const f = world.formation;
            expect(Math.abs(f.offsetX)).toBeLessThanOrEqual(SWAY_RANGE);
            expect(Math.abs(f.offsetX - last)).toBeLessThanOrEqual(speed + 1e-9);
            expect(f.offsetY).toBe(0);
            if (f.dir !== dir) { turns++; dir = f.dir; }
            last = f.offsetX;
        }
        expect(turns).toBeGreaterThanOrEqual(2);
    });

    it('moves every live invader with the formation offset', () => {
        const world = makeWorld(4);
        landWave(world);
        for (let i = 0; i < 90; i++) step(world, IDLE, rng);
        const { offsetX, offsetY } = world.formation;
        for (const e of world.enemies.filter(x => x.active)) {
            expect(e.x).toBeCloseTo(130 + e.col * 85 + offsetX);
            expect(e.y).toBeCloseTo(170 + e.row * 85 + offsetY);
        }
    });

    it('L6 steps down by its descend step each time the sway turns round', () => {
        const world = makeWorld(6);
        landWave(world);
        const { descendStep } = levelSpec(6);
        let dir = world.formation.dir;
        let turns = 0;
        for (let i = 0; i < 1500 && world.lives === 9; i++) {
            step(world, IDLE, rng);
            world.signal = null;
            if (world.formation.dir !== dir) {
                turns++;
                dir = world.formation.dir;
                expect(world.formation.offsetY).toBeCloseTo(turns * descendStep);
            }
        }
        expect(turns).toBeGreaterThanOrEqual(2);
    });

    it('no descent step while a wave is still flying in (entering); the sway goes on (negative)', () => {
        const world = makeWorld(8);
        world.entering = true;
        expect(playTurns(world, 3)).toBe(3);
        expect(world.formation.offsetY).toBe(0);
        world.entering = false;
        expect(playTurns(world, 1)).toBe(1);
        expect(world.formation.offsetY).toBe(levelSpec(8).descendStep);
    });

    it('places only holding invaders: one flying, settling or leaving keeps its own position (D33)', () => {
        const world = makeWorld(4);
        landWave(world);
        const live = world.enemies.filter(e => e.active);
        const modes = ['path', 'settle', 'leave'] as const;
        modes.forEach((mode, k) => { live[k].flight = mode; live[k].x = 11 + k; live[k].y = 22 + k; });
        world.formation.offsetX = 30;
        world.formation.offsetY = 40;
        placeFormation(world);
        modes.forEach((_, k) => expect([live[k].x, live[k].y]).toEqual([11 + k, 22 + k]));
        for (const e of live.slice(modes.length)) expect([e.x, e.y]).toEqual([130 + e.col * 85 + 30, 170 + e.row * 85 + 40]);
    });

    it('counts only live invaders when deciding the formation has reached the ship', () => {
        const world = makeWorld(6);
        landWave(world);
        world.ship.invulnerable = 0;
        for (const e of world.enemies) if (e.row === 3) e.active = false;
        // The dead bottom row would be on the ship's row; the live row 2 is 85 px higher.
        world.formation.offsetY = 640 - 425;
        step(world, IDLE, rng);
        expect(world.lives).toBe(9);
    });

    it('the reach rule counts only holding invaders: one flying low past the ship costs nothing (D33, negative)', () => {
        const world = makeWorld(6);
        landWave(world);
        world.ship.invulnerable = 0;
        const low = world.enemies.filter(e => e.active && e.row === 3);
        // Parked on the right wall's hook where it runs along the ship's row, far from the ship at x 300.
        const run = PATHS.hook.ys.findIndex((y, i) => y === 700 && PATHS.hook.xs[i] >= 110);
        for (const e of low) Object.assign(e, { flight: 'path', path: 'hook', pathSign: -1, pathPos: run * PATH_STEP, pathSpeed: 0 });
        expect(lowestEnemyY(world)).toBeLessThan(FORMATION_REACH_Y);
        step(world, IDLE, rng);
        expect(world.lives).toBe(9);
        for (const e of low) e.flight = 'hold';
        expect(lowestEnemyY(world)).toBe(700);
    });

    it('a retreat backs off two rows but never lifts the formation above home', () => {
        const world = makeWorld(6);
        landWave(world);
        world.formation.offsetY = FORMATION_RETREAT + 30;
        retreatFormation(world);
        expect(world.formation.offsetY).toBe(30);
        world.formation.offsetY = FORMATION_RETREAT - 30;
        retreatFormation(world);
        expect(world.formation.offsetY).toBe(0);
        expect(Math.min(...world.enemies.filter(e => e.active).map(e => e.y))).toBe(170);
    });
});
