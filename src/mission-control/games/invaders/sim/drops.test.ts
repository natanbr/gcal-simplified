// Weapons v2, WP3: capsules come from carriers (design-v2-weapons.md D1-D7 and
// section 6). In each carrier wave one hard invader (of the wave's two
// toughest tiers, never A) carries a capsule and drops it where it dies.
// v4 (owner, 2026-11-30): nothing about a capsule is random. The carrier is a
// fixed formation slot, and the capsule holds the base step (upgradePath
// capsuleKindOf: what 3 right gave then, 1 right since 2026-12-01), kept up
// to date while it falls.
// Pity hands an untouched carrier's capsule to the next hard kill, and one
// missed capsule is replaced, once a level, while nothing was caught.
import { describe, it, expect } from 'vitest';
import type { CapsuleKind, Enemy, EnemyTier, Input, WeaponLevels, World } from '../types';
import { ENEMY_HP } from '../config';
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
import { isHardTier, markCarrier, refreshCapsules, spawnDrops } from './drops';
import { anotherRoundWorld, nextLevelWorld, setWeapons } from '../invadersSession';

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

    it('the carrier is a fixed slot: the toughest tier present, its lowest row, the middle column, for every seed', () => {
        // [rung, tier, row] of wave 0 (the carrier wave at 1 carrier a level): B B A A · B B B B · C B B A ·
        // D C A A (C, 4 HP, is tougher than D, 3) · D G A A A · D+2 G+2 E+1 C+1 C+1.
        const cases: ReadonlyArray<readonly [number, EnemyTier, number]> = [
            [1, 'B', 1], [2, 'B', 3], [3, 'C', 0], [5, 'C', 1], [10, 'G', 1], [26, 'G', 1],
        ];
        for (const [rung, tier, row] of cases) {
            for (let seed = 1; seed <= 20; seed++) {
                const world = makeWorld(Math.min(rung, LEVEL_CAP), rung, BASE, seed);
                const c = theCarrier(world);
                expect([c.tier, c.row, c.col], `r${rung} seed ${seed}`).toEqual([tier, row, 2]);
                const toughest = Math.max(...alive(world).map(e => ENEMY_HP[e.tier]));
                expect(ENEMY_HP[c.tier]).toBe(toughest);
            }
        }
    });

    it('when that slot is empty: the live one of its row nearest the middle (lower column first), then the row above; never an A', () => {
        const world = makeWorld(1, 1, BASE, 3); // B B A A: the carrier is row 1, column 2
        const remove = (row: number, col: number): void => { first(world, e => e.row === row && e.col === col).active = false; };
        const slot = (): readonly [number, number] => {
            for (const e of world.enemies) e.carrier = false;
            markCarrier(world);
            const c = theCarrier(world);
            return [c.row, c.col];
        };
        remove(1, 2);
        expect(slot()).toEqual([1, 1]);
        remove(1, 1);
        expect(slot()).toEqual([1, 3]);
        for (const col of [0, 3, 4]) remove(1, col);
        expect(slot()).toEqual([0, 2]);
        for (const e of alive(world)) if (e.tier === 'B') e.active = false;
        for (const e of world.enemies) e.carrier = false;
        markCarrier(world);
        expect(carriers(world)).toEqual([]); // only A is left: never a carrier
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
            spawnDrops(world);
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

    it('the capsule holds the base step, what 1 right gives (6.5 option A): the cannon, then the path head, never a roll', () => {
        const cases: ReadonlyArray<readonly [WeaponLevels, CapsuleKind]> = [
            [BASE, 'cannon'], [{ ...BASE, cannon: 5, missile: 2 }, 'cannon'], [{ ...BASE, cannon: 6 }, 'pierce'],
            [{ ...BASE, cannon: 6, pierce: 1 }, 'missile'], [{ ...MAXED, split: 2 }, 'split'],
        ];
        for (const [weapons, kind] of cases) {
            for (let seed = 1; seed <= 5; seed++) {
                const world = makeWorld(1, 1, weapons, seed);
                kill(world, theCarrier(world));
                spawnDrops(world);
                expect(capsules(world).map(p => p.capsule), `${JSON.stringify(weapons)} seed ${seed}`).toEqual([kind]);
            }
        }
    });

    it('everything maxed: the capsule is a gold star, and carriers still come and drop it (Q8)', () => {
        const world = makeWorld(5, 5, MAXED);
        kill(world, theCarrier(world));
        spawnDrops(world);
        expect(capsules(world).map(p => p.capsule)).toEqual(['star']);
    });

    it('a capsule already falling follows the loadout: a quiz that maxes the cannon turns it into the path head (6.5)', () => {
        const world = makeWorld(1, 1, { ...BASE, cannon: 5 });
        const [a, b] = world.pickups;
        Object.assign(a, { active: true, capsule: 'cannon', x: 100, y: 200 });
        Object.assign(b, { active: true, capsule: 'cannon', x: 300, y: 100 });
        setWeapons(world, { ...BASE, cannon: 6 });
        expect([a.capsule, b.capsule]).toEqual(['pierce', 'pierce']);
        setWeapons(world, MAXED);
        expect([a.capsule, b.capsule]).toEqual(['star', 'star']);
        b.active = false;
        b.capsule = 'laser';
        refreshCapsules(world);
        expect(b.capsule).toBe('laser'); // a free slot is left alone
    });

    it('a carrier killed while a drop is armed drops one; the armed drop waits for the next hard kill; one tick holds two (6.8)', () => {
        const world = makeWorld(1);
        world.dropArmed = true;
        kill(world, theCarrier(world));
        expect([world.dropCount, world.dropArmed]).toEqual([1, true]);
        const bs = alive(world).filter(e => e.tier === 'B');
        kill(world, bs[0]);
        expect([world.dropCount, world.dropArmed]).toEqual([2, false]);
        spawnDrops(world);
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

describe('no randomness in the capsules (owner, 2026-11-30)', () => {
    /** Plays a level killing by formation slot (top row first, then column), never by position; logs every carrier and capsule. */
    function capsuleLog(level: number, weapons: WeaponLevels, seed: number): string[] {
        const world = makeWorld(level, level, weapons, seed);
        const play = createRng(seed * 101);
        const log: string[] = [];
        let wave = -1;
        const prevY = world.pickups.map(() => Number.NaN);
        for (let frame = 0; frame < 30_000 && world.signal?.type !== 'level-clear'; frame++) {
            if (world.wave !== wave && alive(world).length > 0) {
                wave = world.wave;
                for (const c of carriers(world)) log.push(`w${wave} carrier r${c.row} c${c.col} ${c.tier}`);
            }
            if (frame % 8 === 0) {
                const next = alive(world).sort((p, q) => p.row - q.row || p.col - q.col)[0];
                if (next) kill(world, next);
            }
            step(world, LEFT, play);
            if (world.signal?.type === 'pickup') world.signal = null;
            world.pickups.forEach((p, i) => {
                if (p.active && (Number.isNaN(prevY[i]) || p.y < prevY[i])) log.push(`w${world.wave} capsule ${p.capsule}`);
                prevY[i] = p.active ? p.y : Number.NaN;
            });
            if (frame === 400) setWeapons(world, { ...weapons, cannon: 6 }); // a quiz maxes the cannon mid-level
        }
        expect(world.signal, `L${level} seed ${seed}`).toEqual({ type: 'level-clear' });
        return log;
    }

    it('two runs with different rng seeds and the same kills get the same carriers and the same capsules', () => {
        for (const [level, weapons] of [[1, BASE], [5, { ...BASE, cannon: 4 }], [9, BASE], [15, { ...BASE, cannon: 5, pierce: 1 }]] as const) {
            const first = capsuleLog(level, weapons, 1);
            expect(first.some(line => line.includes('capsule')), `L${level}: ${first.join('; ')}`).toBe(true);
            for (const seed of [2, 3]) expect(capsuleLog(level, weapons, seed), `L${level} seed ${seed}`).toEqual(first);
        }
    });
});

describe('drops across levels (6.10, lifecycle)', () => {
    it('a capsule still falling at the level clear carries on, holding the base step; carrier, pity, spare and caught start afresh', () => {
        const world = makeWorld(1);
        const p = world.pickups[0];
        p.active = true; p.capsule = 'laser'; p.x = 200; p.y = 300;
        Object.assign(world, { carrierWait: 500, dropArmed: true, spareDrops: 0, caught: 1 });
        for (const e of world.enemies) e.active = false;
        step(world, IDLE, rng);
        expect(world.signal).toEqual({ type: 'level-clear' });
        const next = nextLevelWorld(world, createRng(2));
        expect(capsules(next).map(c => [c.capsule, c.x, c.y])).toEqual([['cannon', 200, 300]]); // BASE: 3 right is the cannon
        expect(next).toMatchObject({ carrierWait: 0, dropArmed: false, spareDrops: SPARE_DROPS_PER_LEVEL, caught: 0, dropCount: 0 });
        expect(carriers(next)).toHaveLength(1);
    });

    // Review of 0982653 (finding F): the spare replaces a capsule THIS level offered and the child missed. A capsule
    // carried over and then missed is the level before's, and used to arm the new level's spare.
    it('a carried capsule missed in the new level arms no spare; the new level\'s own miss still does, from the same pool slot', () => {
        const world = makeWorld(1);
        const p = world.pickups[0];
        p.active = true; p.capsule = 'laser'; p.x = 500; p.y = WORLD_H - 40;
        for (const e of world.enemies) e.active = false;
        step(world, IDLE, rng);
        expect(world.signal).toEqual({ type: 'level-clear' });
        const next = nextLevelWorld(world, createRng(2));
        next.ship.invulnerable = 1e9;
        next.ship.x = 44;
        toughen(next);
        expect(capsules(next)).toHaveLength(1);
        for (let i = 0; i < 40 && capsules(next).length > 0; i++) step(next, LEFT, rng);
        expect(capsules(next)).toHaveLength(0);
        expect([next.caught, next.spareDrops, next.dropArmed]).toEqual([0, SPARE_DROPS_PER_LEVEL, false]);

        kill(next, theCarrier(next));
        step(next, LEFT, rng);
        expect(capsules(next)).toEqual([next.pickups[0]]); // the carried capsule's slot, reused
        for (let i = 0; i < 400 && capsules(next).length > 0; i++) step(next, LEFT, rng);
        expect(capsules(next)).toHaveLength(0);
        expect([next.caught, next.spareDrops, next.dropArmed]).toEqual([0, SPARE_DROPS_PER_LEVEL - 1, true]);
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
