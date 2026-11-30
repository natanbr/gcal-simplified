// Weapons v2, WP2: missiles (design-v2-weapons.md D16 and 9). Rockets fly
// straight in a fan until Aim (missile level 3); Aim homes only on targetable
// invaders within ±150 px of the ship's x, one invader per rocket; Freeze
// (level 5) stops a bomb thrower it hits. Numbers are the design's (2.2, 2.5).
// Freeze reads "throws" from the level spec: at L5 row 0 (tier D) throws and
// rows 1-3 do not, under the tier rule today and the row rule of WP3 alike.
import { describe, it, expect } from 'vitest';
import type { Enemy, Shot, World } from '../types';
import { FIRE_PHASE, MISSILE_INTERVAL } from '../config';
import { spawnShot } from './pools';
import { NOSE_Y, dropBullets, emptyWorld, fireNext, put, spawnedDuring, taken, tick } from '../__tests__/weaponRig';

const ROCKETS = [1, 2, 2, 3, 3, 4, 5];           // missile level 1-7 (table 2.5)
const AIM = [false, false, true, true, true, true, true];
const FREEZE = [false, false, false, false, true, true, true];
const DAMAGE = [2, 1.9, 1.8, 1.7, 1.6];          // MISSILE_DAMAGE by rockets in the volley
const SPEED = 7;                                 // MISSILE_SPEED
const SPREAD_VX = 2;                             // MISSILE_SPREAD_VX
const FREEZE_FRAMES = 240;                       // MISSILE_FREEZE_FRAMES (4 s)

/** Plays up to the next volley; returns its rockets in firing order. */
function volley(world: World): Shot[] {
    const rockets = spawnedDuring(world, () => fireNext(world, MISSILE_INTERVAL, FIRE_PHASE.missile))
        .filter(s => s.kind === 'missile');
    dropBullets(world);
    return rockets;
}

const indexOf = (world: World, e: Enemy): number => world.enemies.indexOf(e);

describe('missile volleys (D16)', () => {
    it('fires `main` rockets every 90 frames, fanned, at MISSILE_DAMAGE of the volley, Aim from level 3, Freeze from 5', () => {
        for (let level = 1; level <= 7; level++) {
            const world = emptyWorld({ missile: level });
            const rockets = volley(world);
            const n = ROCKETS[level - 1];
            expect(rockets, `missile ${level}`).toHaveLength(n);
            expect(world.frame).toBe(87);
            rockets.forEach((s, k) => {
                expect(s.damage).toBe(DAMAGE[n - 1]);
                expect(s.vx).toBeCloseTo(n === 1 ? 0 : SPREAD_VX * ((2 * k) / (n - 1) - 1), 12);
                expect(s.vy).toBe(-SPEED);
                expect([s.x - s.vx, s.y - s.vy]).toEqual([300, NOSE_Y]);
                expect([s.aimed, s.freezes, s.target, s.pierce]).toEqual([AIM[level - 1], FREEZE[level - 1], -1, 0]);
            });
            expect(volley(world)).toHaveLength(n);
            expect(world.frame).toBe(177);
        }
    });

    it('without Aim a rocket flies straight and never turns, even past invaders beside its line', () => {
        const world = emptyWorld({ missile: 2 });
        const beside = [put(world, 0, 130, 400), put(world, 1, 470, 400), put(world, 2, 300, 200)];
        const rockets = volley(world);
        const headings = rockets.map(s => [s.vx, s.vy]);
        for (let i = 0; i < 120; i++) {
            tick(world, false);
            rockets.forEach((s, k) => { if (s.active) expect([s.vx, s.vy, s.target]).toEqual([...headings[k], -1]); });
        }
        expect(beside.map(taken)).toEqual([0, 0, 0]);
    });

    it('without Aim a rocket hits what is in its way; its blast gives the targetable invaders within 90 px half', () => {
        const world = emptyWorld({ missile: 1 });
        const ghost = put(world, 0, 300, 480);
        ghost.targetable = false;
        const hit = put(world, 1, 300, 400);
        const near = put(world, 2, 385, 400);
        const far = put(world, 3, 209, 400);
        volley(world);
        for (let i = 0; i < 60; i++) tick(world, false);
        expect([ghost, hit, near, far].map(taken)).toEqual([0, 2, 1, 0]);
        expect(world.shots.some(s => s.active)).toBe(false);
    });
});

describe('Aim (missile level 3+)', () => {
    it('gives each rocket of a volley a different invader: the nearest ones to the nose inside ±150 px, nearest first', () => {
        const world = emptyWorld({ missile: 7 });
        const inside = [[300, 600], [380, 560], [220, 520], [300, 450], [430, 600], [170, 300], [300, 200]]
            .map(([x, y], i) => put(world, i, x, y));
        put(world, 7, 460, 640);                    // nearer than most, but 160 px to the side
        const targets = volley(world).map(s => s.target);
        expect(targets).toEqual([0, 1, 4, 2, 3].map(i => indexOf(world, inside[i])));
        expect(new Set(targets).size).toBe(5);
    });

    it('homes on its target and hits it', () => {
        const world = emptyWorld({ missile: 3 });
        const target = put(world, 0, 200, 250);
        volley(world);
        for (let i = 0; i < 120; i++) tick(world, false);
        expect(taken(target)).toBeCloseTo(2 * DAMAGE[1], 9);
    });

    it('shares fewer invaders than rockets in turn: rocket k takes target k mod count', () => {
        const world = emptyWorld({ missile: 7 });
        const near = put(world, 0, 300, 600);
        const far = put(world, 1, 300, 300);
        const [a, b] = [indexOf(world, near), indexOf(world, far)];
        expect(volley(world).map(s => s.target)).toEqual([a, b, a, b, a]);
    });

    it('never takes a target outside ±150 px of the ship\'s x; with none inside, the rockets fly straight', () => {
        const world = emptyWorld({ missile: 3 });
        const outside = [put(world, 0, 451, 640), put(world, 1, 149, 640)];
        const rockets = volley(world);
        const headings = rockets.map(s => [s.vx, s.vy]);
        for (let i = 0; i < 100; i++) {
            tick(world, false);
            rockets.forEach((s, k) => { if (s.active) expect([s.vx, s.vy, s.target]).toEqual([...headings[k], -1]); });
        }
        expect(outside.map(taken)).toEqual([0, 0]);
        const edge = emptyWorld({ missile: 3 });
        const at150 = put(edge, 0, 450, 300);
        expect(volley(edge).map(s => s.target)).toEqual([0, 0]);
        for (let i = 0; i < 120; i++) tick(edge, false);
        expect(taken(at150)).toBeGreaterThan(0);
    });

    it('a rocket whose target dies takes the nearest targetable invader in the window, or flies straight when none is left', () => {
        const world = emptyWorld({ missile: 3 });
        const first = put(world, 0, 300, 200);
        const rockets = volley(world);
        for (let i = 0; i < 3; i++) tick(world, false);
        first.active = false;
        const next = put(world, 1, 420, 300);
        put(world, 2, 460, 560);                    // nearer to the rockets, but outside the window
        tick(world, false);
        expect(rockets.map(s => s.target)).toEqual([1, 1]);
        next.active = false;
        tick(world, false);
        expect(rockets.map(s => s.target)).toEqual([-1, -1]);
        const headings = rockets.map(s => [s.vx, s.vy]);
        for (let i = 0; i < 20; i++) {
            tick(world, false);
            rockets.forEach((s, k) => { if (s.active) expect([s.vx, s.vy]).toEqual(headings[k]); });
        }
        expect(taken(world.enemies[2])).toBe(0);
    });

    it('the window for a new target is round the ship\'s x when the old one is lost, not round the rocket (D16)', () => {
        const world = emptyWorld({ missile: 3 });
        const first = put(world, 0, 300, 200);
        const rockets = volley(world);
        tick(world, false);
        world.ship.x = 100;
        first.active = false;
        const besideRocket = put(world, 1, 400, 300);   // 100 px from the rockets, 300 px from the ship
        const overShip = put(world, 2, 120, 250);
        tick(world, false);
        expect(rockets.map(s => s.target)).toEqual([2, 2].map(() => indexOf(world, overShip)));
        expect(taken(besideRocket)).toBe(0);
    });

    it('a rocket whose target stops being targetable drops it, and flies through it without a hit', () => {
        const world = emptyWorld({ missile: 3 });
        const target = put(world, 0, 300, 400);
        const rockets = volley(world);
        for (let i = 0; i < 3; i++) tick(world, false);
        target.targetable = false;
        tick(world, false);
        expect(rockets.map(s => s.target)).toEqual([-1, -1]);
        for (let i = 0; i < 120; i++) tick(world, false);
        expect(taken(target)).toBe(0);
    });
});

describe('Freeze (missile level 5+)', () => {
    /** A level-5 world: row 0 (D) throws toxin, rows 1-2 throw nothing. A rocket by hand, right under `hit`. */
    function blastAt(level: number, freezes: boolean): Enemy[] {
        const world = emptyWorld({}, level);
        const hit = put(world, 0, 300, 300, 'D', 0);
        const thrower = put(world, 1, 380, 300, 'D', 0);
        const quiet = put(world, 2, 300, 215, 'C', 1);
        const quieter = put(world, 3, 230, 300, 'B', 2);
        const i = spawnShot(world, 'missile', 300, 360, 0, -SPEED, DAMAGE[2]);
        world.shots[i].freezes = freezes;
        for (let k = 0; k < 20; k++) tick(world, false);
        expect(taken(hit)).toBeCloseTo(DAMAGE[2], 9);
        expect([thrower, quiet, quieter].every(e => taken(e) > 0)).toBe(true);
        return [hit, thrower, quiet, quieter];
    }

    it('a direct hit or a blast freezes a bomb thrower for 240 frames, never an invader whose row throws nothing', () => {
        expect(blastAt(5, true).map(e => e.frozen)).toEqual([FREEZE_FRAMES, FREEZE_FRAMES, 0, 0]);
    });

    it('a rocket without Freeze freezes nothing, and where nothing throws (L1) Freeze freezes nothing', () => {
        expect(blastAt(5, false).map(e => e.frozen)).toEqual([0, 0, 0, 0]);
        expect(blastAt(1, true).map(e => e.frozen)).toEqual([0, 0, 0, 0]);
    });
});
