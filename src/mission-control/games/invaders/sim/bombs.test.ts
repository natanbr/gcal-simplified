// Weapons v2, WP3: bombs come from rows (design-v2-weapons.md D20, D32 and 9).
// Row 0 throws toxin from L5 and row 1 drops from L7; from L10 the drops aim
// at the ship's x. A thrower must be targetable and not on the hook; during a
// hush nobody throws and every bomb timer waits; a frozen thrower (Freeze)
// counts its freeze down and its bomb timer waits.
import { describe, it, expect } from 'vitest';
import type { Bomb, Enemy, Input, WeaponLevels, World } from '../types';
import { WORLD_H } from '../types';
import { createRng } from '../rng';
import { levelSpec } from '../levels';
import { BOMB_AIM_MAX_VX, BOMB_SPAWN_DY, SHIP_Y } from '../config';
import { PATHS, PATH_STEP } from '../pathLibrary';
import { flightOf, landWave } from '../__tests__/flightRig';
import { createWorld } from './world';
import { step } from './step';
import { dropBombs, moveBombs } from './bombs';

const BASE: WeaponLevels = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };
const IDLE: Input = { left: false, right: false };
const rng = createRng(37);

/** A world at rung = level whose invaders never die and whose ship nothing can hurt. */
function makeWorld(level: number): World {
    const world = createWorld(level, level, BASE, 9, 0, createRng(level + 3));
    for (const e of world.enemies) { e.hp = 1e9; e.maxHp = 1e9; }
    world.ship.invulnerable = 1e9;
    return world;
}

const throwers = (world: World, row: number): Enemy[] => world.enemies.filter(e => e.active && e.row === row);

/** The live invader a bomb left from: its centre + BOMB_SPAWN_DY, moved one step by the bomb's own speed. */
function throwerOf(world: World, b: Bomb): Enemy | undefined {
    return world.enemies.find(e => e.active
        && Math.abs(e.x + b.vx - b.x) < 1e-9 && Math.abs(e.y + BOMB_SPAWN_DY + b.vy - b.y) < 1e-9);
}

interface Thrown { kind: Bomb['kind']; vx: number; vy: number; thrower: Enemy | undefined }

/** Plays `frames` steps and returns every bomb thrown meanwhile, read at the end of its first step (with its thrower). */
function thrown(world: World, frames: number): Thrown[] {
    const out: Thrown[] = [];
    for (let i = 0; i < frames; i++) {
        const free = world.bombs.map(b => !b.active);
        step(world, IDLE, rng);
        world.signal = null;
        world.bombs.forEach((b, k) => {
            if (b.active && free[k]) out.push({ kind: b.kind, vx: b.vx, vy: b.vy, thrower: throwerOf(world, b) });
        });
    }
    return out;
}

describe('bombs by row (D20)', () => {
    it('L1 to L4 never throw a bomb', () => {
        for (const level of [1, 2, 3, 4]) expect(thrown(makeWorld(level), 1200), `L${level}`).toEqual([]);
    });

    it('L5-L6: row 0 throws toxin straight down from below itself, at the level\'s speed; no other row throws', () => {
        for (const level of [5, 6]) {
            const world = makeWorld(level);
            const bombs = thrown(world, 1500);
            expect(bombs.length, `L${level}`).toBeGreaterThan(5);
            for (const b of bombs) {
                expect([b.kind, b.vx, b.vy]).toEqual(['toxin', 0, levelSpec(level).bombSpeed]);
                expect(b.thrower?.row, `L${level}`).toBe(0);
            }
        }
    });

    it('L7-L9: row 1 drips drops too, still straight down; rows 2-4 never throw', () => {
        for (const level of [7, 8, 9]) {
            const world = makeWorld(level);
            const bombs = thrown(world, 1500);
            expect(new Set(bombs.map(b => b.kind)), `L${level}`).toEqual(new Set(['toxin', 'drop']));
            for (const b of bombs) {
                expect(b.vx, `L${level}: no bomb moves sideways before L10`).toBe(0);
                expect(b.thrower?.row).toBe(b.kind === 'toxin' ? 0 : 1);
            }
        }
    });

    it('with rows 0 and 1 gone, the rows below never throw, even at L20 (negative)', () => {
        const world = makeWorld(20);
        for (const e of world.enemies) if (e.row <= 1) e.active = false;
        expect(world.enemies.filter(e => e.active).length).toBe(15);
        expect(thrown(world, 1200)).toEqual([]);
    });

    it('from L10 a drop aims at the ship: vx = (ship.x - x) × vy / (SHIP_Y - y), at most ±BOMB_AIM_MAX_VX; toxin still falls straight', () => {
        const spec = levelSpec(10);
        expect(spec.aimedDrops).toBe(true);
        const world = makeWorld(10);
        landWave(world);
        for (const e of world.enemies) e.active = false;
        const place = (slot: number, row: number, x: number): Enemy => {
            const e = world.enemies[slot];
            Object.assign(e, { active: true, row, x, y: 300, bombCooldown: 1, frozen: 0, targetable: true, flight: 'hold' });
            return e;
        };
        world.ship.x = 340;
        place(0, 1, 300);
        place(1, 1, 130);
        place(2, 0, 130);
        dropBombs(world, spec, rng);
        const out = world.bombs.filter(b => b.active);
        expect(out.map(b => b.kind)).toEqual(['drop', 'drop', 'toxin']);
        expect(out[0].vx).toBeCloseTo((40 * spec.bombSpeed) / (SHIP_Y - 300), 12);
        expect(out[1].vx).toBe(BOMB_AIM_MAX_VX);
        expect(out[2].vx).toBe(0);
        world.ship.x = 44;
        for (const b of world.bombs) b.active = false;
        for (const e of world.enemies) e.bombCooldown = 1;
        world.enemies[1].x = 500;
        dropBombs(world, spec, rng);
        expect(world.bombs.filter(b => b.active).map(b => b.vx)).toEqual([-BOMB_AIM_MAX_VX, -BOMB_AIM_MAX_VX, 0]);
    });

    it('moveBombs moves a bomb by its vx and vy, and one past the bottom frees its slot', () => {
        const world = makeWorld(1);
        const b = world.bombs[0];
        Object.assign(b, { active: true, kind: 'drop', x: 100, y: 200, vx: 1.5, vy: 2 });
        moveBombs(world);
        expect([b.x, b.y]).toEqual([101.5, 202]);
        Object.assign(b, { y: WORLD_H - 5, vx: 0, vy: 3 });
        for (let i = 0; i < 20; i++) step(world, IDLE, rng);
        expect(b.active).toBe(false);
    });
});

describe('who may throw (D20, D32)', () => {
    it('during a hush nobody throws and every bomb timer waits; when it lifts the bombs come again', () => {
        const world = makeWorld(7);
        landWave(world);
        // A hush on a held wave is a dive that is due: it starts at once and lasts until its hook leaves the band.
        world.hush = true;
        const before = world.enemies.map(e => e.bombCooldown);
        expect(thrown(world, 300)).toEqual([]);
        expect([world.hush, world.enemies.map(e => e.bombCooldown)]).toEqual([true, before]);
        world.hush = false;
        expect(thrown(world, levelSpec(7).bombIntervalMax + 1).length).toBeGreaterThan(0);
    });

    it('an untargetable thrower never throws and its timer waits; nor does one on the hook (negative)', () => {
        const world = makeWorld(7);
        landWave(world);
        const rows = [...throwers(world, 0), ...throwers(world, 1)];
        // Queued off the field at a loop's first sample (x -50): untargetable.
        for (const e of rows) Object.assign(e, { flight: 'path', path: 'circle', pathPos: -1, pathSpeed: 0, pathSign: 1 });
        const before = rows.map(e => e.bombCooldown);
        expect(thrown(world, 800)).toEqual([]);
        expect(rows.map(e => e.bombCooldown)).toEqual(before);
        // On the hook, down the wall at y 340: on the field and targetable, but a hook germ never throws.
        for (const e of rows) Object.assign(e, { path: 'hook', pathPos: 400 });
        step(world, IDLE, rng);
        expect(rows.every(e => e.targetable)).toBe(true);
        expect(thrown(world, 800)).toEqual([]);
    });

    it('a thrower flying a loop throws while it is targetable (Q15)', () => {
        const world = makeWorld(7);
        landWave(world);
        const lap = PATHS.circle.loopStart * PATH_STEP;
        for (const e of [...throwers(world, 0), ...throwers(world, 1)]) {
            Object.assign(e, { flight: 'path', path: 'circle', pathPos: lap + e.col * 64, pathSpeed: flightOf(7).pathSpeed, loopsLeft: 99 });
        }
        const bombs = thrown(world, levelSpec(7).bombIntervalMax + 1);
        expect(bombs.length).toBeGreaterThan(0);
        expect(bombs.every(b => b.thrower?.flight === 'path' && b.thrower.path === 'circle')).toBe(true);
    });

    it('a frozen thrower counts its freeze down, even in a hush, and its bomb timer waits meanwhile', () => {
        const world = makeWorld(5);
        const [e, ...others] = throwers(world, 0);
        for (const o of others) o.active = false;
        e.frozen = 100;
        e.bombCooldown = 5;
        world.hush = true;
        expect(thrown(world, 40)).toEqual([]);
        expect([e.frozen, e.bombCooldown]).toEqual([60, 5]);
        world.hush = false;
        expect(thrown(world, 60)).toEqual([]);
        expect([e.frozen, e.bombCooldown]).toEqual([0, 5]);
        expect(thrown(world, 4)).toEqual([]);
        const bombs = thrown(world, 1);
        expect(bombs).toHaveLength(1);
        expect(bombs[0].thrower).toBe(e);
    });

    it('a dead thrower throws nothing', () => {
        const world = makeWorld(7);
        for (const e of world.enemies) if (e.row <= 1) e.active = false;
        expect(thrown(world, 1200)).toEqual([]);
    });
});
