// The v4 weapons (review-brief-v2 7.2): the cannon with split and drill,
// the laser, and the firing clock. Missiles and lightning: missiles.test.ts,
// electric.test.ts; B10 and the hits to kill: damagePerHit.test.ts. Expected
// numbers are written out here so a config edit cannot move test and code together.
import { describe, it, expect } from 'vitest';
import type { Input, WeaponLevels, World } from '../types';
import { createRng } from '../rng';
import { FIRE_PHASE, SHOT_SPEED } from '../config';
import { createWorld } from './world';
import { step } from './step';
import { weaponLevel } from './weapons';
import { PICKUP_SIGNALS } from './preallocated';
import {
    DEG, NOSE_Y, TOUGH, dropBullets, emptyWorld, fireNext, headingDeg, put, spawnedDuring, taken, tick,
} from '../__tests__/weaponRig';

const POWER = [1, 1, 1.34, 1.6, 1.6, 2];            // BULLET_POWER by cannon level
/** VOLLEY_INTERVAL[cannon - 1][bolts - 1]: round(18/15/15/15/13/13 × 1, 1.01, 1.58, 1.44). */
const VOLLEY = [[18, 18, 28, 26], [15, 15, 24, 22], [15, 15, 24, 22], [15, 15, 24, 22], [13, 13, 21, 19], [13, 13, 21, 19]];
const DRILL_EVERY = 3;                              // DRILL_PERIOD: every 3rd volley drills
const SPLIT_GAP = 20;                               // SPLIT_FAN_DEG
const LASER_MAIN = [1, 2, 2, 3, 3];                 // laser level 1-5
const LASER_BEAMS = [1, 1, 2, 2, 3];
const LASER_FRAMES = [120, 190, 179];               // LASER_INTERVAL by beams
const WIDTH = [8, 14, 20];
const PULSE = [1, 1.3, 1.6];
const PULSE_FRAMES = 18;                            // LASER_TTL
const ROCKET_FRAMES = [120, 129, 138];              // MISSILE_INTERVAL by rockets
const IDLE: Input = { left: false, right: false };

/** x of a beam's line at height y, fired from x 300 with fan angle `deg`. */
const lineX = (deg: number, y: number): number => 300 + (NOSE_Y - y) * Math.tan(deg * DEG);
/** Fan angle of beam (or bolt) i of n, `step` degrees apart. */
const fanDeg = (i: number, n: number, stepDeg = 4): number => (i - (n - 1) / 2) * stepDeg;
/** Plays up to the next drill volley of the base cannon (frame 54) and fires it. */
const fireDrillVolley = (world: World): void => fireNext(world, VOLLEY[0][0] * DRILL_EVERY, FIRE_PHASE.cannon);

describe('cannon and split', () => {
    it('fires 1 + split bolts per volley at the cannon\'s full power, 20° apart (0, ±20; ±10, ±30), every VOLLEY frames', () => {
        for (let split = 0; split <= 3; split++) {
            for (let cannon = 1; cannon <= 6; cannon++) {
                const world = emptyWorld({ cannon, split });
                const parts = 1 + split;
                const volleys: number[] = [];
                for (let i = 0; i < 120; i++) {
                    const fresh = spawnedDuring(world, () => tick(world));
                    if (fresh.length === 0) continue;
                    volleys.push(world.frame);
                    expect(fresh, `split ${split} cannon ${cannon}`).toHaveLength(parts);
                    fresh.forEach((s, k) => {
                        expect(s.kind).toBe('bullet');
                        expect(headingDeg(s)).toBeCloseTo(fanDeg(k, parts, SPLIT_GAP), 9);
                        expect(Math.hypot(s.vx, s.vy)).toBeCloseTo(SHOT_SPEED, 9);
                        expect(s.x - s.vx).toBeCloseTo(world.ship.x, 9);
                        expect(s.y - s.vy).toBeCloseTo(NOSE_Y, 9);
                        expect(s.damage).toBe(POWER[cannon - 1]);
                    });
                }
                expect(volleys.length).toBeGreaterThanOrEqual(4);
                volleys.forEach((frame, i) => expect(frame, `split ${split} cannon ${cannon}`).toBe((i + 1) * VOLLEY[cannon - 1][split]));
            }
        }
    });

    it('4 bolts fly at ±10° and ±30°, the outermost pre-turned sprites: no bolt leaves the ±30° the art has', () => {
        const world = emptyWorld({ split: 3 });
        const bolts = spawnedDuring(world, () => fireNext(world, VOLLEY[0][3], FIRE_PHASE.cannon));
        expect(bolts.map(s => Math.round(headingDeg(s)))).toEqual([-30, -10, 10, 30]);
    });
});

describe('drill (every 3rd volley)', () => {
    it('every 3rd volley is a drill volley: each bolt passes the drill level (1-3) and is marked to be drawn as a drill', () => {
        for (let pierce = 0; pierce <= 3; pierce++) {
            const world = emptyWorld({ split: 2, pierce });
            const seen: [number, number, boolean][] = [];
            for (let i = 0; i < 6 * VOLLEY[0][2]; i++) {
                const fresh = spawnedDuring(world, () => tick(world));
                if (fresh.length === 0) continue;
                expect(fresh).toHaveLength(3);
                for (const s of fresh) expect([s.lastHit, s.target, s.aimed, s.freezes]).toEqual([-1, -1, false, false]);
                expect(new Set(fresh.map(s => `${s.pierce} ${s.drill}`)).size, 'one volley, one kind').toBe(1);
                seen.push([world.frame, fresh[0].pierce, fresh[0].drill]);
            }
            const drills = seen.filter(([frame]) => (frame / VOLLEY[0][2]) % DRILL_EVERY === 0);
            expect(drills.length, `drill ${pierce}`).toBe(2);
            for (const [frame, passes, drill] of seen) {
                const isDrill = pierce > 0 && (frame / VOLLEY[0][2]) % DRILL_EVERY === 0;
                expect([passes, drill], `drill ${pierce} frame ${frame}`).toEqual(isDrill ? [pierce, true] : [0, false]);
            }
        }
    });

    it('a drill bolt with passes k goes through k invaders of a column, each hit once, and stops at the next', () => {
        for (let k = 0; k <= 3; k++) {
            const world = emptyWorld({ pierce: k });
            const column = [560, 475, 390, 305, 220].map((y, i) => put(world, i, 300, y));
            fireDrillVolley(world);
            for (let i = 0; i < 80; i++) tick(world, false);
            expect(column.map(taken), `drill ${k}`).toEqual(column.map((_, i) => (i <= k ? 1 : 0)));
            expect(world.shots.some(s => s.active)).toBe(false);
        }
    });

    it('a plain volley never passes an invader, whatever the drill level', () => {
        const world = emptyWorld({ pierce: 3 });
        const pair = [put(world, 0, 300, 560), put(world, 1, 300, 475)];
        fireNext(world, VOLLEY[0][0], FIRE_PHASE.cannon);
        expect(world.frame % (VOLLEY[0][0] * DRILL_EVERY)).not.toBe(0);
        for (let i = 0; i < 40; i++) tick(world, false);
        expect(pair.map(taken)).toEqual([1, 0]);
    });

    it('a drill bolt that passes every invader flies on with the passes it has left, still drawn as a drill', () => {
        const world = emptyWorld({ pierce: 3 });
        const pair = [put(world, 0, 300, 560), put(world, 1, 300, 475)];
        fireDrillVolley(world);
        for (let i = 0; i < 20; i++) tick(world, false);
        expect(pair.map(taken)).toEqual([1, 1]);
        const bolt = world.shots.find(s => s.active);
        expect([bolt?.pierce, bolt?.lastHit, bolt?.drill]).toEqual([1, 1, true]);
    });

    it('never hits the same invader twice while inside its box, even where two boxes overlap', () => {
        const big = emptyWorld({ pierce: 3 });
        const g = put(big, 0, 300, 400, 'G');
        fireDrillVolley(big);
        for (let i = 0; i < 80; i++) tick(big, false);
        expect(taken(g)).toBe(1);
        // Boxes 40 px apart overlap: the last hit alone would hit the lower one, the upper one, then the lower one again.
        for (const order of [[0, 1], [1, 0]]) {
            const world = emptyWorld({ pierce: 3 });
            const lower = put(world, order[0], 300, 440);
            const upper = put(world, order[1], 300, 400);
            fireDrillVolley(world);
            for (let i = 0; i < 80; i++) tick(world, false);
            expect([taken(lower), taken(upper)], `slots ${order.join(',')}`).toEqual([1, 1]);
        }
    });

    it('never hits an invader that is not targetable: the bolt flies through it to the one behind', () => {
        const world = emptyWorld({});
        const ghost = put(world, 0, 300, 560);
        ghost.targetable = false;
        const behind = put(world, 1, 300, 460);
        fireNext(world, VOLLEY[0][0], FIRE_PHASE.cannon);
        for (let i = 0; i < 40; i++) tick(world, false);
        expect([taken(ghost), taken(behind)]).toEqual([0, 1]);
    });
});

describe('laser (D14, v4)', () => {
    it('fires 1 + sub beams from the ship\'s x, fanned 4° apart, each with the main step\'s full width and pulse', () => {
        for (let level = 1; level <= 5; level++) {
            const world = emptyWorld({ laser: level });
            world.ship.x = 250;
            const m = LASER_MAIN[level - 1];
            const b = LASER_BEAMS[level - 1];
            fireNext(world, LASER_FRAMES[b - 1], FIRE_PHASE.laser);
            const beams = world.beams.filter(beam => beam.active);
            expect(beams, `laser ${level}`).toHaveLength(b);
            beams.forEach((beam, i) => {
                expect(beam.x).toBe(250);
                expect(beam.slope).toBeCloseTo(Math.tan(fanDeg(i, b) * DEG), 12);
                expect(beam.ttl).toBe(PULSE_FRAMES);
                expect(beam.width).toBe(WIDTH[m - 1]);
                expect(beam.damage).toBeCloseTo(PULSE[m - 1] / PULSE_FRAMES, 12);
            });
        }
    });

    it('pulses every 120 frames with 1 beam, every 179 with 3, and a pulse lasts 18 frames', () => {
        for (const [level, want] of [[1, [111, 231, 351, 471]], [5, [170, 349, 528]]] as const) {
            const world = emptyWorld({ laser: level });
            const starts: number[] = [];
            let wasLit = false;
            for (let i = 0; i < 560; i++) {
                tick(world);
                const lit = world.beams.some(b => b.active);
                if (lit && !wasLit) starts.push(world.frame);
                if (!lit && wasLit) expect(world.frame - starts[starts.length - 1]).toBe(PULSE_FRAMES);
                wasLit = lit;
            }
            expect(starts, `laser ${level}`).toEqual(want);
        }
    });

    it('over one pulse a germ inside one strip takes the full pulse of the main step, however many beams (B10)', () => {
        for (let level = 1; level <= 5; level++) {
            const world = emptyWorld({ laser: level });
            const b = LASER_BEAMS[level - 1];
            // On the outermost right beam's line, far up: no other strip reaches it (4° apart is 39 px there).
            const germ = put(world, 0, lineX(fanDeg(b - 1, b), 100), 100);
            fireNext(world, LASER_FRAMES[b - 1], FIRE_PHASE.laser);
            dropBullets(world);
            for (let i = 0; i < 30; i++) tick(world, false);
            expect(taken(germ), `laser ${level}`).toBeCloseTo(PULSE[LASER_MAIN[level - 1] - 1], 6);
        }
    });

    it('hits along its tilted strip: within 10 + the tier\'s half of the beam\'s line, never beyond', () => {
        const world = emptyWorld({ laser: 5 });
        const reach = 10 + 26;                    // LASER_HIT_HALF + ENEMY_HALF.B
        const inRight = put(world, 0, lineX(4, 100) + reach - 0.5, 100, 'B');
        const outRight = put(world, 1, lineX(4, 400) + reach + 0.5, 400, 'B');
        const inLeft = put(world, 2, lineX(-4, 100) - reach + 0.5, 100, 'B');
        const outLeft = put(world, 3, lineX(-4, 400) - reach - 0.5, 400, 'B');
        fireNext(world, LASER_FRAMES[2], FIRE_PHASE.laser);
        dropBullets(world);
        for (let i = 0; i < 30; i++) tick(world, false);
        expect([inRight, outRight, inLeft, outLeft].map(e => taken(e) > 0)).toEqual([true, false, true, false]);
    });

    it('stays where it was fired while the ship moves on (5.7)', () => {
        const world = emptyWorld({ laser: 1 });
        const left = put(world, 0, 300, 300);
        const right = put(world, 1, 450, 300);
        fireNext(world, LASER_FRAMES[0], FIRE_PHASE.laser);
        dropBullets(world);
        world.ship.x = 450;
        for (let i = 0; i < 30; i++) tick(world, false);
        expect(taken(left)).toBeCloseTo(PULSE[0], 6);
        expect(taken(right)).toBe(0);
    });

    it('never hurts an invader that is not targetable', () => {
        const world = emptyWorld({ laser: 1 });
        const ghost = put(world, 0, 300, 300);
        ghost.targetable = false;
        const lit = put(world, 1, 300, 150);
        fireNext(world, LASER_FRAMES[0], FIRE_PHASE.laser);
        dropBullets(world);
        for (let i = 0; i < 30; i++) tick(world, false);
        expect([taken(ghost), taken(lit) > 0]).toEqual([0, true]);
    });
});

describe('the firing clock', () => {
    it('level 0 never fires: no rocket, no lightning, no beam', () => {
        const world = emptyWorld({ missile: 0, electric: 0, laser: 0 });
        for (const [i, x] of [250, 300, 350].entries()) put(world, i, x, 400);
        for (let i = 0; i < 600; i++) {
            tick(world);
            expect(world.shots.some(s => s.active && s.kind === 'missile')).toBe(false);
            expect(world.arcs.some(a => a.active) || world.beams.some(b => b.active)).toBe(false);
        }
    });

    it('reads a level above the max as the max, and one that is not a number as not owned', () => {
        const world = emptyWorld({});
        world.weapons = { cannon: 99, split: 99, pierce: 99, missile: 1e9, electric: 11, laser: 42 };
        const bolts = spawnedDuring(world, () => fireNext(world, VOLLEY[5][3] * DRILL_EVERY, FIRE_PHASE.cannon));
        expect(bolts.map(s => [s.damage, s.pierce, s.drill])).toEqual(Array(4).fill([2, 3, true]));
        fireNext(world, LASER_FRAMES[2], FIRE_PHASE.laser);
        expect(world.beams.filter(b => b.active)).toHaveLength(3);
        const rockets = spawnedDuring(world, () => fireNext(world, ROCKET_FRAMES[2], FIRE_PHASE.missile));
        expect(rockets.filter(s => s.kind === 'missile').map(s => [s.aimed, s.freezes])).toEqual(Array(3).fill([true, true]));
        const odd = emptyWorld({});
        odd.weapons = { cannon: Number.NaN, split: -1, pierce: Number.NaN, missile: Number.NaN, electric: -3, laser: Number.POSITIVE_INFINITY };
        for (let i = 0; i < 200; i++) tick(odd);
        expect(odd.shots.filter(s => s.active).every(s => s.kind === 'bullet' && s.damage === 1 && s.vx === 0 && !s.drill)).toBe(true);
        expect(odd.beams.some(b => b.active) || odd.arcs.some(a => a.active)).toBe(false);
    });

    it('a level-up mid-level takes effect on the next multiple of the new interval (today\'s rule)', () => {
        const world = emptyWorld({});
        const volleys: [number, number][] = [];
        for (let i = 0; i < 100; i++) {
            if (world.frame === 40) world.weapons.split = 2;
            const fresh = spawnedDuring(world, () => tick(world));
            if (fresh.length > 0) volleys.push([world.frame, fresh.length]);
        }
        expect(volleys.slice(0, 4)).toEqual([[18, 1], [36, 1], [56, 3], [84, 3]]);
        const late = emptyWorld({});
        let lit = -1;
        for (let i = 0; i < 200 && lit < 0; i++) {
            if (late.frame === 60) late.weapons.laser = 1;
            tick(late);
            if (late.beams.some(b => b.active)) lit = late.frame;
        }
        expect(lit).toBe(111);
    });

    it('a pause (a signal waiting for the quiz) advances no cooldown: play resumes exactly as if never paused', () => {
        const loadout: WeaponLevels = { cannon: 3, split: 2, pierce: 1, missile: 5, electric: 4, laser: 5 };
        const make = (): World => {
            const w = createWorld(1, 1, loadout, 3, 0, createRng(8));
            for (const e of w.enemies) { e.hp = TOUGH; e.maxHp = TOUGH; }
            return w;
        };
        const paused = make();
        const straight = make();
        const rp = createRng(5);
        const rs = createRng(5);
        const fired = { missile: false, arc: false, beam: false };
        for (let i = 0; i < 400; i++) {
            if (i === 150) {
                paused.signal = PICKUP_SIGNALS.laser;
                const before = JSON.stringify(paused);
                for (let k = 0; k < 500; k++) step(paused, IDLE, rp);
                expect(JSON.stringify(paused)).toBe(before);
                paused.signal = null;
            }
            step(paused, IDLE, rp);
            step(straight, IDLE, rs);
            if (straight.shots.some(s => s.active && s.kind === 'missile')) fired.missile = true;
            if (straight.arcs.some(a => a.active)) fired.arc = true;
            if (straight.beams.some(b => b.active)) fired.beam = true;
        }
        expect(fired).toEqual({ missile: true, arc: true, beam: true });
        expect(JSON.stringify(paused)).toBe(JSON.stringify(straight));
    });
});

describe('weaponLevel', () => {
    it('reads any stored level as a whole 0..its track length, the cannon never below 1', () => {
        const odd: WeaponLevels = { cannon: 0, split: 7, pierce: 9, missile: 3.9, electric: Number.NaN, laser: -1 };
        expect(weaponLevel(odd, 'cannon')).toBe(1);
        expect(weaponLevel(odd, 'split')).toBe(3);
        expect(weaponLevel(odd, 'pierce')).toBe(3);
        expect(weaponLevel(odd, 'missile')).toBe(3);
        expect(weaponLevel(odd, 'electric')).toBe(0);
        expect(weaponLevel(odd, 'laser')).toBe(0);
        expect(weaponLevel({ ...odd, laser: 12 }, 'laser')).toBe(5);
        expect(weaponLevel({ ...odd, cannon: 9 }, 'cannon')).toBe(6);
        expect(weaponLevel({ ...odd, electric: Number.POSITIVE_INFINITY }, 'electric')).toBe(0);
    });
});
