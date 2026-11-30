// Weapons v2, WP3: capsules come from carriers (design-v2-weapons.md D1-D7 and
// section 6). In each carrier wave one hard invader (of the wave's two
// toughest tiers, never A) carries a capsule and drops it where it dies; its
// content is rolled then (a weapon, or a gold star once everything is maxed).
// Pity hands an untouched carrier's capsule to the next hard kill, and one
// missed capsule is replaced, once a level, while nothing was caught.
import { describe, it, expect } from 'vitest';
import type { CapsuleKind, Enemy, EnemyTier, Input, WeaponLevels, World } from '../types';
import { ENEMY_TIERS, WORLD_H, WORLD_W } from '../types';
import { createRng } from '../rng';
import { LADDER_LENGTH, rungSpec } from '../levels';
import {
    CARRIERS_EARLY, CARRIERS_LATE, CARRIERS_LATE_FROM_LEVEL, LEVEL_CAP, PICKUP_HALF, PITY_FRAMES, SPARE_DROPS_PER_LEVEL,
    WAVE_ENTRY_FRAMES,
} from '../config';
import { createWorld } from './world';
import { step } from './step';
import { advanceWaves } from './waves';
import { damageEnemy } from './combat';
import { isHardTier, rollCapsule, spawnDrops } from './drops';
import { anotherRoundWorld, nextLevelWorld } from '../invadersSession';

const BASE: WeaponLevels = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };
const MAXED: WeaponLevels = { cannon: 6, split: 3, pierce: 3, missile: 5, electric: 5, laser: 5 };
const IDLE: Input = { left: false, right: false };
const LEFT: Input = { left: true, right: false };
const rng = createRng(23);

function makeWorld(level: number, rung = level, weapons: WeaponLevels = BASE, seed = 7): World {
    const world = createWorld(level, rung, weapons, 3, 0, createRng(seed));
    world.ship.invulnerable = 1e9;
    return world;
}
const toughen = (world: World): void => { for (const e of world.enemies) { e.hp = 1e9; e.maxHp = 1e9; } };
const alive = (world: World): Enemy[] => world.enemies.filter(e => e.active);
const carriers = (world: World): Enemy[] => alive(world).filter(e => e.carrier);
const kill = (world: World, e: Enemy): void => damageEnemy(world, world.enemies.indexOf(e), 1e12);
const capsules = (world: World) => world.pickups.filter(p => p.active);
/** Carriers a level has (v4: 1 at every level; CARRIERS_LATE is the switch), never more than one a wave. */
const carriersOf = (level: number, waves: number): number =>
    Math.min(level < CARRIERS_LATE_FROM_LEVEL ? CARRIERS_EARLY : CARRIERS_LATE, waves);

function theCarrier(world: World): Enemy {
    const list = carriers(world);
    expect(list).toHaveLength(1);
    return list[0];
}

/** The first live invader `pick` accepts; a test that finds none is wrong, so it throws. */
function first(world: World, pick: (e: Enemy) => boolean): Enemy {
    const e = alive(world).find(pick);
    if (!e) throw new Error('no such invader');
    return e;
}

describe('hard invaders and carriers (6.1-6.3)', () => {
    it('the hard tiers of a wave are its two toughest present (by ENEMY_HP), never A', () => {
        const cases: ReadonlyArray<readonly [number, number, readonly EnemyTier[]]> = [
            [1, 0, ['B']], [4, 1, ['B']], [3, 0, ['C', 'B']], [5, 0, ['C', 'D']], [6, 0, ['E', 'D']],
            [7, 1, ['D', 'B']], [10, 0, ['G', 'D']], [12, 1, ['C', 'D']], [22, 1, ['E', 'C']],
            [26, 0, ['G', 'E']], [26, 1, ['E', 'C']],
        ];
        for (const [rung, wave, hard] of cases) {
            const world = makeWorld(Math.min(rung, LEVEL_CAP), rung);
            world.wave = wave;
            for (const tier of ENEMY_TIERS) expect(isHardTier(world, tier), `r${rung} w${wave} ${tier}`).toBe(hard.includes(tier));
        }
    });

    it('carrier i sits in wave floor(i × waves / carriers), on a hard tier, at most one a wave, at every level and planned rung', () => {
        for (let level = 1; level <= LEVEL_CAP; level++) {
            for (let rung = Math.max(1, level - 2); rung <= Math.min(LADDER_LENGTH, level + 6); rung++) {
                const world = makeWorld(level, rung, BASE, level * 7 + rung);
                const waves = rungSpec(rung).waves.length;
                const n = carriersOf(level, waves);
                const carrierWaves = new Set(Array.from({ length: n }, (_, i) => Math.floor((i * waves) / n)));
                for (let w = 0; w < waves; w++) {
                    const list = carriers(world);
                    expect(list, `L${level} r${rung} w${w}`).toHaveLength(carrierWaves.has(w) ? 1 : 0);
                    for (const c of list) {
                        expect(c.tier).not.toBe('A');
                        expect(isHardTier(world, c.tier), `L${level} r${rung} w${w} ${c.tier}`).toBe(true);
                    }
                    for (const e of world.enemies) e.active = false;
                    for (let i = 0; i < WAVE_ENTRY_FRAMES; i++) advanceWaves(world, rng);
                }
            }
        }
    });

    it('the carrier is picked uniformly among the hard invaders by the seeded rng: never an A (negative)', () => {
        const slots = new Set<number>();
        for (let seed = 1; seed <= 80; seed++) {
            const world = makeWorld(1, 1, BASE, seed); // B B A A: only B is hard
            const c = theCarrier(world);
            expect(c.tier).toBe('B');
            slots.add(world.enemies.indexOf(c));
        }
        expect(slots.size).toBe(10);
    });
});

describe('the drop (6.4, 6.5)', () => {
    it('a carrier drops where it dies, its x kept inside the field; every other germ drops nothing', () => {
        for (const [x, expected] of [[210, 210], [5, PICKUP_HALF], [598, WORLD_W - PICKUP_HALF]] as const) {
            const world = makeWorld(1);
            for (const e of alive(world)) if (!e.carrier) kill(world, e);
            expect(world.dropCount).toBe(0);
            const c = theCarrier(world);
            c.x = x; c.y = 333;
            kill(world, c);
            expect(world.dropCount).toBe(1);
            spawnDrops(world, rng);
            expect(world.dropCount).toBe(0);
            expect(capsules(world).map(p => [p.x, p.y])).toEqual([[expected, 333]]);
        }
    });

    it('in play: the cannon kills the carrier and its capsule falls from that spot', () => {
        const world = makeWorld(1);
        const c = theCarrier(world);
        for (const e of alive(world)) if (e !== c && e.col === c.col) e.active = false; // nothing in its column shields it
        world.ship.x = c.x;
        let frames = 0;
        while (c.active && frames++ < 600) step(world, IDLE, rng);
        expect(c.active).toBe(false);
        expect(capsules(world)).toHaveLength(1);
        expect([capsules(world)[0].x, capsules(world)[0].y]).toEqual([c.x, c.y]);
    });

    it('the roll weighs a weapon not owned 3, one owned below its max 1, one at its max 0 (D7)', () => {
        const roll = (weapons: WeaponLevels, n: number): Map<CapsuleKind, number> => {
            const r = createRng(12);
            const out = new Map<CapsuleKind, number>();
            for (let i = 0; i < n; i++) { const k = rollCapsule(weapons, r); out.set(k, (out.get(k) ?? 0) + 1); }
            return out;
        };
        const base = roll(BASE, 32_000);
        expect((base.get('cannon') ?? 0) / 32_000).toBeCloseTo(1 / 16, 1);
        for (const id of ['split', 'pierce', 'missile', 'electric', 'laser'] as const) {
            expect((base.get(id) ?? 0) / 32_000, id).toBeCloseTo(3 / 16, 1);
        }
        const some = roll({ cannon: 6, split: 3, pierce: 3, missile: 1, electric: 0, laser: 4 }, 20_000);
        expect([...some.keys()].sort()).toEqual(['electric', 'laser', 'missile']);
        expect((some.get('electric') ?? 0) / 20_000).toBeCloseTo(3 / 5, 1);
        expect(base.has('star')).toBe(false);
    });

    it('everything maxed: the roll is a gold star, and carriers still come and drop it (Q8)', () => {
        for (let i = 0; i < 50; i++) expect(rollCapsule(MAXED, rng)).toBe('star');
        const world = makeWorld(5, 5, MAXED);
        kill(world, theCarrier(world));
        spawnDrops(world, rng);
        expect(capsules(world).map(p => p.capsule)).toEqual(['star']);
    });

    it('a carrier killed while a drop is armed drops one; the armed drop waits for the next hard kill; one tick holds two (6.8)', () => {
        const world = makeWorld(1);
        world.dropArmed = true;
        kill(world, theCarrier(world));
        expect([world.dropCount, world.dropArmed]).toEqual([1, true]);
        const bs = alive(world).filter(e => e.tier === 'B');
        kill(world, bs[0]);
        expect([world.dropCount, world.dropArmed]).toEqual([2, false]);
        spawnDrops(world, rng);
        expect(capsules(world)).toHaveLength(2);
        kill(world, bs[1]);
        expect(world.dropCount).toBe(0);
    });
});

describe('pity, the spare and the catch (6.6, 6.7, 6.9)', () => {
    it('pity: a carrier targetable for PITY_FRAMES loses its mark, and the next HARD kill drops the capsule', () => {
        const world = makeWorld(1);
        toughen(world);
        const c = theCarrier(world);
        for (let i = 0; i < PITY_FRAMES - 1; i++) step(world, IDLE, rng);
        expect([c.carrier, world.dropArmed, world.carrierWait]).toEqual([true, false, PITY_FRAMES - 1]);
        step(world, IDLE, rng);
        expect([c.carrier, world.dropArmed]).toEqual([false, true]);
        kill(world, first(world, e => e.tier === 'A'));
        expect([world.dropCount, world.dropArmed]).toEqual([0, true]);
        kill(world, c);
        expect([world.dropCount, world.dropArmed]).toEqual([1, false]);
        kill(world, first(world, e => e.tier === 'B'));
        expect(world.dropCount).toBe(1);
    });

    it('the pity timer stops while the world is paused and while the carrier is not targetable (lifecycle)', () => {
        const world = makeWorld(1);
        toughen(world);
        const c = theCarrier(world);
        for (let i = 0; i < 100; i++) step(world, IDLE, rng);
        world.signal = { type: 'life-lost', livesLeft: 2 };
        for (let i = 0; i < 50; i++) step(world, IDLE, rng);
        expect(world.carrierWait).toBe(100);
        world.signal = null;
        // Off the field (queued at a loop's first sample, x -50): movePaths keeps it untargetable.
        Object.assign(c, { flight: 'path', path: 'circle', pathPos: -1, pathSpeed: 0, pathSign: 1 });
        for (let i = 0; i < 50; i++) step(world, IDLE, rng);
        expect([world.carrierWait, c.targetable]).toEqual([100, false]);
        c.flight = 'hold';
        for (let i = 0; i < 50; i++) step(world, IDLE, rng);
        expect(world.carrierWait).toBe(150);
    });

    it('a missed capsule is replaced once (the next hard kill), and only once a level', () => {
        const world = makeWorld(1);
        toughen(world);
        world.ship.x = 44;
        const p = world.pickups[0];
        p.active = true; p.capsule = 'laser'; p.x = 500; p.y = WORLD_H;
        for (let i = 0; i < 20; i++) step(world, LEFT, rng);
        expect(p.active).toBe(false);
        expect([world.spareDrops, world.dropArmed]).toEqual([SPARE_DROPS_PER_LEVEL - 1, true]);
        kill(world, first(world, e => e.tier === 'B' && !e.carrier && e.col >= 2));
        step(world, LEFT, rng);
        expect(capsules(world)).toHaveLength(1);
        for (let i = 0; i < 400 && capsules(world).length > 0; i++) step(world, LEFT, rng);
        expect(capsules(world)).toHaveLength(0);
        expect([world.caught, world.spareDrops, world.dropArmed]).toEqual([0, 0, false]);
    });

    it('no spare once a capsule was caught this level (negative); a catch counts', () => {
        const world = makeWorld(1);
        toughen(world);
        const p = world.pickups[0];
        p.active = true; p.capsule = 'split'; p.x = world.ship.x; p.y = world.ship.y;
        step(world, IDLE, rng);
        expect(world.signal).toEqual({ type: 'pickup', capsule: 'split' });
        expect(world.caught).toBe(1);
        world.signal = null;
        world.ship.x = 44;
        p.active = true; p.x = 500; p.y = WORLD_H;
        for (let i = 0; i < 20; i++) step(world, LEFT, rng);
        expect([p.active, world.spareDrops, world.dropArmed]).toEqual([false, SPARE_DROPS_PER_LEVEL, false]);
    });

    it('never more than carriers + 1 capsules a level, and never none (6.11)', () => {
        for (const level of [1, 5, 8]) {
            for (let seed = 1; seed <= 6; seed++) {
                const world = makeWorld(level, level, BASE, seed);
                const waves = rungSpec(level).waves.length;
                const prevY = world.pickups.map(() => Number.NaN);
                let spawned = 0;
                for (let frame = 0; frame < 20_000 && world.signal?.type !== 'level-clear'; frame++) {
                    if (frame % 8 === 0) { const e = alive(world)[0]; if (e) kill(world, e); }
                    step(world, LEFT, rng);
                    if (world.signal?.type === 'pickup') world.signal = null;
                    world.pickups.forEach((p, i) => {
                        if (p.active && (Number.isNaN(prevY[i]) || p.y < prevY[i])) spawned++;
                        prevY[i] = p.active ? p.y : Number.NaN;
                    });
                }
                expect(world.signal, `L${level} seed ${seed}`).toEqual({ type: 'level-clear' });
                expect(spawned, `L${level} seed ${seed}`).toBeGreaterThanOrEqual(1);
                expect(spawned, `L${level} seed ${seed}`).toBeLessThanOrEqual(carriersOf(level, waves) + 1);
            }
        }
    });
});

describe('drops across levels (6.10, lifecycle)', () => {
    it('a capsule still falling at the level clear carries on; the carrier, pity, spare and caught state start afresh', () => {
        const world = makeWorld(1);
        const p = world.pickups[0];
        p.active = true; p.capsule = 'laser'; p.x = 200; p.y = 300;
        Object.assign(world, { carrierWait: 500, dropArmed: true, spareDrops: 0, caught: 1 });
        for (const e of world.enemies) e.active = false;
        step(world, IDLE, rng);
        expect(world.signal).toEqual({ type: 'level-clear' });
        const next = nextLevelWorld(world, createRng(2));
        expect(capsules(next).map(c => [c.capsule, c.x, c.y])).toEqual([['laser', 200, 300]]);
        expect(next).toMatchObject({ carrierWait: 0, dropArmed: false, spareDrops: SPARE_DROPS_PER_LEVEL, caught: 0, dropCount: 0 });
        expect(carriers(next)).toHaveLength(1);
    });

    it('"another round" rebuilds the level: wave 0, a fresh carrier, the spare back and the descent reset', () => {
        const world = makeWorld(9); // rung 9: three waves
        for (let w = 0; w < 2; w++) {
            for (const e of world.enemies) e.active = false;
            for (let i = 0; i < WAVE_ENTRY_FRAMES; i++) advanceWaves(world, rng);
        }
        expect(world.wave).toBe(2);
        Object.assign(world, { carrierWait: 77, dropArmed: true, spareDrops: 0, caught: 1 });
        world.formation.offsetY = 60;
        const again = anotherRoundWorld(world, createRng(5));
        expect(again).toMatchObject({ wave: 0, waveDelay: 0, carrierWait: 0, dropArmed: false, spareDrops: SPARE_DROPS_PER_LEVEL, caught: 0 });
        expect(again.formation.offsetY).toBe(0);
        expect(carriers(again)).toHaveLength(1);
    });
});
