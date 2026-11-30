import { describe, it, expect } from 'vitest';
import type { Input, WeaponId, WeaponLevels, World } from '../types';
import { WORLD_W } from '../types';
import { createRng } from '../rng';
import {
    SHIP_MAX_X, SHIP_Y, SHIP_HIT_HALF_W, BOMB_HALF, SHIP_SPRITE_HALF_W, INVULNERABLE_FRAMES,
    SCROLL_SPEED, FORMATION_REACH_Y, FORMATION_RETREAT, PICKUP_POINTS,
} from '../config';
import { PATHS, PATH_STEP } from '../pathLibrary';
import { landWave } from '../__tests__/flightRig';
import { createWorld } from './world';
import { step } from './step';

const BASE: WeaponLevels = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };
const IDLE: Input = { left: false, right: false };
const RIGHT: Input = { left: false, right: true };
const rng = createRng(11);

function makeWorld(level = 1, lives = 3): World {
    return createWorld(level, level, BASE, lives, 0, createRng(3));
}

/** Every invader so tough nothing dies during the test. */
function toughen(world: World): void {
    for (const e of world.enemies) { e.hp = 1e9; e.maxHp = 1e9; }
}

function bombOnShip(world: World, dx = 0): void {
    const b = world.bombs[0];
    b.active = true; b.kind = 'toxin'; b.x = world.ship.x + dx; b.y = world.ship.y; b.vy = 0;
}

function capsuleOnShip(world: World, weapon: WeaponId): void {
    const p = world.pickups[0];
    p.active = true; p.capsule = weapon; p.x = world.ship.x; p.y = world.ship.y;
}

function run(world: World, frames: number, input: Input = IDLE): void {
    for (let i = 0; i < frames; i++) step(world, input, rng);
}

describe('step — the play loop', () => {
    it('auto-fires the cannon with no input at all', () => {
        const world = makeWorld();
        run(world, 30);
        expect(world.shots.some(s => s.active && s.kind === 'bullet')).toBe(true);
    });

    it('moves the ship only sideways, clamped to the field, tilted the way it goes', () => {
        const world = makeWorld();
        toughen(world);
        run(world, 200, RIGHT);
        expect(world.ship.x).toBe(SHIP_MAX_X);
        expect(world.ship.y).toBe(SHIP_Y);
        expect(world.ship.heading).toBe(1);
        const x = world.ship.x;
        run(world, 5, { left: true, right: true });
        expect(world.ship.x).toBe(x);
        expect(world.ship.heading).toBe(0);
    });

    it('keeps L1 static: the formation never moves and nothing throws a bomb', () => {
        const world = makeWorld(1);
        toughen(world);
        const before = world.enemies.map(e => [e.x, e.y]);
        for (let i = 0; i < 600; i++) {
            step(world, IDLE, rng);
            expect(world.bombs.some(b => b.active)).toBe(false);
        }
        expect(world.enemies.map(e => [e.x, e.y])).toEqual(before);
    });

    it('counts frames and scrolls the background every step', () => {
        const world = makeWorld();
        toughen(world);
        run(world, 40);
        expect(world.frame).toBe(40);
        expect(world.scroll).toBeCloseTo(40 * SCROLL_SPEED);
    });
});

describe('step — lives and signals', () => {
    it('a bomb on the hull costs one life, says so, recentres the ship and protects it', () => {
        const world = makeWorld();
        toughen(world);
        world.ship.x = 120;
        bombOnShip(world);
        step(world, IDLE, rng);
        expect(world.lives).toBe(2);
        expect(world.signal).toEqual({ type: 'life-lost', livesLeft: 2 });
        expect(world.ship.x).toBe(WORLD_W / 2);
        expect(world.ship.invulnerable).toBe(INVULNERABLE_FRAMES);
        expect(world.bombs[0].active).toBe(false);
        expect(world.pops.some(p => p.active && p.size === 2)).toBe(true);
    });

    it('a bomb that only grazes a wing is a near miss (hitbox smaller than the sprite)', () => {
        const world = makeWorld();
        toughen(world);
        const graze = SHIP_HIT_HALF_W + BOMB_HALF + 2;
        expect(graze).toBeLessThan(SHIP_SPRITE_HALF_W);
        bombOnShip(world, graze);
        step(world, IDLE, rng);
        expect(world.lives).toBe(3);
        expect(world.signal).toBeNull();
    });

    it('stops while a signal waits: nothing moves until the hook clears it', () => {
        const world = makeWorld();
        toughen(world);
        bombOnShip(world);
        step(world, IDLE, rng);
        const frame = world.frame;
        run(world, 10, RIGHT);
        expect(world.frame).toBe(frame);
        expect(world.ship.x).toBe(WORLD_W / 2);
        world.signal = null;
        run(world, 1, RIGHT);
        expect(world.frame).toBe(frame + 1);
        expect(world.ship.x).toBeGreaterThan(WORLD_W / 2);
    });

    it('invulnerability blocks hits while it lasts and runs out after 2 s', () => {
        const world = makeWorld();
        toughen(world);
        bombOnShip(world);
        step(world, IDLE, rng);
        world.signal = null;
        for (let i = 1; i < INVULNERABLE_FRAMES; i++) {
            bombOnShip(world);
            step(world, IDLE, rng);
            expect(world.lives).toBe(2);
        }
        bombOnShip(world);
        step(world, IDLE, rng);
        expect(world.lives).toBe(1);
    });

    it('the last life says lives-out; lives never go negative; a finished game fires nothing', () => {
        const world = makeWorld(1, 1);
        toughen(world);
        bombOnShip(world);
        step(world, IDLE, rng);
        expect(world.lives).toBe(0);
        expect(world.signal).toEqual({ type: 'lives-out' });
        world.signal = null;
        for (const s of world.shots) s.active = false;
        const frame = world.frame;
        run(world, 120, RIGHT);
        expect(world.lives).toBe(0);
        expect(world.frame).toBe(frame);
        expect(world.shots.some(s => s.active)).toBe(false);
        expect(world.signal).toBeNull();
    });

    it('a world built with no lives does nothing at all', () => {
        const world = makeWorld(1, 0);
        run(world, 60);
        expect(world.frame).toBe(0);
        expect(world.shots.some(s => s.active)).toBe(false);
    });

    it('a new round after lives-out resumes the same world once the hook gives lives back', () => {
        const world = makeWorld(1, 1);
        toughen(world);
        bombOnShip(world);
        step(world, IDLE, rng);
        world.signal = null;
        world.lives = 3;
        run(world, 1);
        expect(world.frame).toBeGreaterThan(0);
        expect(world.ship.invulnerable).toBe(INVULNERABLE_FRAMES - 1);
    });

    it('the formation reaching the ship row costs a life and backs the formation off two rows', () => {
        const world = makeWorld(6);
        toughen(world);
        landWave(world);
        const lowest = (): number => Math.max(...world.enemies.filter(e => e.active).map(e => e.y));
        const lowestHome = lowest();
        const reached = FORMATION_REACH_Y - lowestHome;
        expect(reached).toBeGreaterThan(FORMATION_RETREAT);
        world.formation.offsetY = reached;
        step(world, IDLE, rng);
        expect(world.lives).toBe(2);
        expect(world.signal).toEqual({ type: 'life-lost', livesLeft: 2 });
        expect(world.formation.offsetY).toBe(reached - FORMATION_RETREAT);
        expect(lowest()).toBe(lowestHome + reached - FORMATION_RETREAT);
    });

    it('clearing the last invader says level-clear, and a cleared world stays put', () => {
        const world = makeWorld(1);
        // Only the bottom-centre invader (x 300, straight above the ship) is left.
        for (const e of world.enemies) e.active = e.active && e.col === 2 && e.row === 3;
        expect(world.enemies.filter(e => e.active)).toHaveLength(1);
        let guard = 0;
        while (world.signal === null && guard++ < 600) step(world, IDLE, rng);
        expect(world.signal).toEqual({ type: 'level-clear' });
        expect(world.score).toBeGreaterThan(0);
        world.signal = null;
        const frame = world.frame;
        step(world, RIGHT, rng);
        expect(world.signal).toEqual({ type: 'level-clear' });
        expect(world.frame).toBe(frame);
    });

    it('a caught capsule says pickup with its capsule kind, is removed and scores', () => {
        const world = makeWorld();
        toughen(world);
        capsuleOnShip(world, 'laser');
        step(world, IDLE, rng);
        expect(world.signal).toEqual({ type: 'pickup', capsule: 'laser' });
        expect(world.pickups[0].active).toBe(false);
        expect(world.score).toBe(PICKUP_POINTS);
    });
});

describe('step — a flying germ on the hull (WP3b, design-v2-weapons.md 5.5)', () => {
    /** An L3 world in its slots with one germ of the bottom row flying the left hook at the ship's row, x `x`. */
    function hookGerm(x: number): World {
        const world = makeWorld(3);
        landWave(world);
        const hook = PATHS.hook;
        let best = hook.bandIn;
        for (let i = hook.bandIn; i <= hook.bandOut; i++) {
            if (hook.ys[i] === SHIP_Y && Math.abs(hook.xs[i] - x) < Math.abs(hook.xs[best] - x)) best = i;
        }
        const e = world.enemies.find(g => g.active && g.row === 3 && g.col === 0);
        if (e === undefined) throw new Error('no bottom-row germ');
        Object.assign(e, { flight: 'path', path: 'hook', pathSign: 1, pathPos: best * PATH_STEP, pathSpeed: 3, targetable: false });
        Object.assign(world.hook, { active: true, side: 1, row: 3 });
        world.hush = true;
        world.bandBusy = true;
        return world;
    }

    it('a hook germ on the hull costs one life through the same signal as a bomb, and flies on unhurt', () => {
        const world = hookGerm(200);
        world.ship.x = 200;
        const e = world.enemies.find(g => g.flight === 'path');
        const hp = [e?.hp, e?.maxHp, e?.shield];
        step(world, IDLE, rng);
        expect(world.signal).toEqual({ type: 'life-lost', livesLeft: 2 });
        expect([e?.active, e?.flight, e?.hp, e?.maxHp, e?.shield]).toEqual([true, 'path', ...hp]);
        expect(world.ship.invulnerable).toBe(INVULNERABLE_FRAMES);
    });

    it('invulnerability does not count down while a germ is in the band (G8), and runs again once it is clear', () => {
        const world = hookGerm(150);
        world.ship.x = 500;
        world.ship.invulnerable = 50;
        run(world, 10);
        expect([world.ship.invulnerable, world.bandBusy, world.signal]).toEqual([50, true, null]);
        landWave(world);
        run(world, 10);
        expect(world.ship.invulnerable).toBeGreaterThanOrEqual(40);
        expect(world.ship.invulnerable).toBeLessThan(50);
    });
});
