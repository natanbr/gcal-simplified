import { describe, it, expect } from 'vitest';
import type { Pickup, WeaponLevels } from '../types';
import { WORLD_W } from '../types';
import { createRng } from '../rng';
import { LADDER_LENGTH, levelSpec, rungSpec } from '../levels';
import {
    POOL_SIZES, BUBBLE_HP, ENEMY_HP, FORMATION_COLS, FORMATION_LEFT_X, FORMATION_TOP_Y, FORMATION_TOP_Y_5,
    FORMATION_PITCH, LEVEL_CAP, INVULNERABLE_FRAMES, MAX_DROPS_PER_TICK, MAX_LIVES, SHIP_Y, SPARE_DROPS_PER_LEVEL,
} from '../config';
import { createWorld, resetShip } from './world';

const BASE: WeaponLevels = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };

describe('createWorld', () => {
    it('preallocates every pool at its full size, all free except wave 0 of the rung', () => {
        const world = createWorld(1, 1, BASE, 3, 0, createRng(1));
        expect(world.enemies).toHaveLength(POOL_SIZES.enemies);
        expect(world.shots).toHaveLength(POOL_SIZES.shots);
        expect(world.bombs).toHaveLength(POOL_SIZES.bombs);
        expect(world.pickups).toHaveLength(POOL_SIZES.pickups);
        expect(world.beams).toHaveLength(POOL_SIZES.beams);
        expect(world.arcs).toHaveLength(POOL_SIZES.arcs);
        expect(world.pops).toHaveLength(POOL_SIZES.pops);
        expect(world.dropQueue).toHaveLength(MAX_DROPS_PER_TICK);
        expect(world.enemies.filter(e => e.active)).toHaveLength(20);
        for (const pool of [world.shots, world.bombs, world.pickups, world.beams, world.arcs, world.pops]) {
            expect(pool.every(slot => !slot.active)).toBe(true);
        }
        expect(world.signal).toBeNull();
        expect(world.frame).toBe(0);
    });

    it('starts the wave, drop and flight state at its static defaults on a static level, one carrier in wave 0', () => {
        // L1-L2 hold their slots; from L3 launchEntry sets the wave flying (sim/paths.test.ts).
        const world = createWorld(2, 6, BASE, 3, 0, createRng(1));
        expect(world.rung).toBe(6);
        expect(world).toMatchObject({
            wave: 0, waveDelay: 0, carrierWait: 0, dropArmed: false, spareDrops: SPARE_DROPS_PER_LEVEL, caught: 0,
            dropCount: 0, entering: false, waveAge: 0, waveLoop: null, diveTimer: 0, hush: false, bandBusy: false,
            hook: { active: false, side: 1, row: 0 },
        });
        expect('pickupCountdown' in world).toBe(false); // no timed capsules: they drop from carriers (D1)
        expect(world.dropQueue.every(slot => slot.x === 0 && slot.y === 0)).toBe(true);
        const live = world.enemies.filter(en => en.active);
        expect(live.filter(e => e.carrier)).toHaveLength(1);
        for (const e of live) {
            expect(e).toMatchObject({
                shield: 0, bubble: 0, frozen: 0, flight: 'hold', targetable: true,
                pathPos: 0, pathSpeed: 0, pathSign: 1, loopsLeft: 0, flightT: 0,
            });
        }
        for (const s of world.shots) expect(s).toMatchObject({ lastHit: -1, aimed: false, freezes: false });
        for (const b of world.bombs) expect(b.vx).toBe(0);
        for (const b of world.beams) expect(b.slope).toBe(0);
    });

    it('lays wave 0 of the rung out 5 wide at an 85 px pitch, rows top first as the ladder lists them', () => {
        const world = createWorld(2, 5, BASE, 3, 0, createRng(1));
        const rows = rungSpec(5).waves[0];
        const active = world.enemies.filter(e => e.active);
        expect(active).toHaveLength(rows.length * FORMATION_COLS);
        for (const e of active) {
            expect(e.x).toBe(FORMATION_LEFT_X + e.col * FORMATION_PITCH);
            expect(e.y).toBe(FORMATION_TOP_Y + e.row * FORMATION_PITCH);
            expect(e.tier).toBe(rows[e.row].tier);
        }
        expect(new Set(active.map(e => `${e.col},${e.row}`)).size).toBe(active.length);
        expect(Math.min(...active.map(e => e.x))).toBe(130);
        expect(Math.max(...active.map(e => e.x))).toBe(470);
    });

    it('a 5-row wave 0 starts at y 100 (rows at 100 ... 440), with its bubbles', () => {
        const world = createWorld(2, 10, BASE, 3, 0, createRng(1));
        const rows = rungSpec(10).waves[0];
        expect(rows).toHaveLength(5);
        for (const e of world.enemies.filter(en => en.active)) {
            expect(e.y).toBe(FORMATION_TOP_Y_5 + e.row * FORMATION_PITCH);
            expect([e.bubble, e.shield]).toEqual([rows[e.row].bubble, BUBBLE_HP[rows[e.row].bubble]]);
        }
    });

    it('spawns a 5-row wave whole: every rung\'s wave 0, from 4 rows (rung 1) to 5 rows (rung 26)', () => {
        for (let r = 1; r <= LADDER_LENGTH; r++) {
            const world = createWorld(Math.min(r, LEVEL_CAP), r, BASE, 3, 0, createRng(r));
            const rows = rungSpec(r).waves[0];
            const active = world.enemies.filter(e => e.active);
            expect(active, `r${r}`).toHaveLength(rows.length * FORMATION_COLS);
            for (const e of active) expect(e.tier, `r${r} row ${e.row}`).toBe(rows[e.row].tier);
        }
    });

    it('the hits rule: every invader spawns at ENEMY_HP of its tier, at every level and every rung it can plan', () => {
        for (let level = 1; level <= LEVEL_CAP; level++) {
            for (let rung = Math.max(1, level - 2); rung <= Math.min(LADDER_LENGTH, level + 6); rung++) {
                const world = createWorld(level, rung, BASE, 3, 0, createRng(level * 31 + rung));
                for (const e of world.enemies.filter(en => en.active)) {
                    expect(e.maxHp, `L${level} r${rung} ${e.tier}`).toBe(ENEMY_HP[e.tier]);
                    expect(e.hp).toBe(e.maxHp);
                    expect(e.shield).toBe(BUBBLE_HP[e.bubble]);
                }
            }
        }
    });

    it('reads a nonsense rung as a rung of the ladder (1..26)', () => {
        expect(createWorld(1, 0, BASE, 3, 0, createRng(1)).rung).toBe(1);
        expect(createWorld(1, Number.NaN, BASE, 3, 0, createRng(1)).rung).toBe(1);
        expect(createWorld(1, 99, BASE, 3, 0, createRng(1)).rung).toBe(26);
        expect(createWorld(1, 7.6, BASE, 3, 0, createRng(1)).rung).toBe(7);
    });

    it('staggers the first bomb of each thrower (row 0 at L5) inside the level interval; the rest have no timer', () => {
        const world = createWorld(5, 5, BASE, 3, 0, createRng(9));
        const spec = levelSpec(5);
        expect(world.enemies.filter(e => e.active && e.row > 0).every(e => e.bombCooldown === 0)).toBe(true);
        const throwers = world.enemies.filter(e => e.active && e.row === 0);
        expect(throwers.length).toBe(5);
        for (const d of throwers) {
            expect(d.bombCooldown).toBeGreaterThanOrEqual(1);
            expect(d.bombCooldown).toBeLessThanOrEqual(spec.bombIntervalMax);
        }
        expect(new Set(throwers.map(d => d.bombCooldown)).size).toBeGreaterThan(1);
    });

    it('starts the ship centred on its row, not invulnerable', () => {
        const world = createWorld(1, 1, BASE, 3, 0, createRng(2));
        expect(world.ship.x).toBe(WORLD_W / 2);
        expect(world.ship.y).toBe(SHIP_Y);
        expect(world.ship.invulnerable).toBe(0);
    });

    it('copies the weapons: the caller keeps its object and the world owns its own', () => {
        const mine: WeaponLevels = { ...BASE, laser: 2 };
        const world = createWorld(1, 1, mine, 3, 0, createRng(1));
        expect(world.weapons).toEqual(mine);
        expect(world.weapons).not.toBe(mine);
        world.weapons.laser = 5;
        expect(mine.laser).toBe(2);
    });

    it('refuses impossible weapon levels: cannon at least 1, everything whole and 0..its track length', () => {
        const odd: WeaponLevels = { cannon: 0, split: 9, pierce: 4, missile: 2.7, electric: Number.NaN, laser: -2 };
        const world = createWorld(1, 1, odd, 3, 0, createRng(1));
        expect(world.weapons).toEqual({ cannon: 1, split: 3, pierce: 3, missile: 2, electric: 0, laser: 0 });
        const high = createWorld(1, 1, { ...BASE, cannon: 7, missile: 50, electric: 10, laser: 6 }, 3, 0, createRng(1));
        expect(high.weapons).toMatchObject({ cannon: 6, missile: 5, electric: 5, laser: 5 });
    });

    it('never holds negative lives or score, and caps lives at MAX_LIVES', () => {
        expect(createWorld(1, 1, BASE, -2, -50, createRng(1)).lives).toBe(0);
        expect(createWorld(1, 1, BASE, -2, -50, createRng(1)).score).toBe(0);
        expect(createWorld(1, 1, BASE, 99, 0, createRng(1)).lives).toBe(MAX_LIVES);
        expect(createWorld(1, 1, BASE, Number.NaN, Number.NaN, createRng(1)).lives).toBe(0);
    });

    it('reads a nonsense level as level 1 and keeps a high level as the level number', () => {
        expect(createWorld(0, 1, BASE, 3, 0, createRng(1)).level).toBe(1);
        expect(createWorld(Number.NaN, 1, BASE, 3, 0, createRng(1)).level).toBe(1);
        expect(createWorld(27, 20, BASE, 3, 0, createRng(1)).level).toBe(27);
    });
});

describe('createWorld — level transition (lifecycle)', () => {
    it('the next level keeps weapons, lives and score, with a fresh wave 0', () => {
        const rng = createRng(5);
        const first = createWorld(3, 3, { ...BASE, split: 2 }, 2, 1234, rng);
        first.enemies.forEach(e => { e.active = false; });
        const next = createWorld(first.level + 1, 4, first.weapons, first.lives, first.score, rng, { scroll: first.scroll });
        expect(next.level).toBe(4);
        expect(next.weapons).toEqual(first.weapons);
        expect(next.lives).toBe(2);
        expect(next.score).toBe(1234);
        expect(next.wave).toBe(0);
        expect(next.enemies.filter(e => e.active)).toHaveLength(20);
    });

    it('carries the background scroll when given, ignores nonsense', () => {
        expect(createWorld(2, 2, BASE, 3, 0, createRng(1), { scroll: 4321 }).scroll).toBe(4321);
        expect(createWorld(2, 2, BASE, 3, 0, createRng(1), { scroll: Number.NaN }).scroll).toBe(0);
    });

    // Each holds the base step (what 1 right gives) of the new world's loadout (v4, 6.5): the BASE cannon, a star's too.
    it('carries the capsules still falling into its own pool; a free slot or nonsense is not carried', () => {
        const falling = { active: true, capsule: 'cannon', x: 120, y: 300, carried: false } as const; // marked carried in the copy
        const star = { active: true, capsule: 'star', x: 220, y: 100, carried: false } as const;
        const carried = createWorld(2, 2, BASE, 3, 0, createRng(1), {
            pickups: [
                { active: false, capsule: 'split', x: 50, y: 50 },
                falling,
                { active: true, capsule: 'missile', x: Number.NaN, y: 10 },
                star,
            ],
        });
        expect(carried.pickups).toHaveLength(POOL_SIZES.pickups);
        expect(carried.pickups.filter(p => p.active)).toEqual([
            { ...falling, carried: true }, { ...star, capsule: 'cannon', carried: true },
        ]);
        expect(carried.pickups.filter(p => !p.active).map(p => p.carried)).toEqual([false, false]);
        expect(carried.pickups.includes(falling)).toBe(false); // copied: the old world's slot is not shared
        const maxed = { cannon: 6, split: 3, pierce: 3, missile: 5, electric: 5, laser: 5 };
        const late = createWorld(2, 2, maxed, 3, 0, createRng(1), { pickups: [falling] });
        expect(late.pickups.filter(p => p.active).map(p => p.capsule)).toEqual(['star']);
    });

    it('refuses a carried capsule of a kind the game does not have (an old save\'s "spread")', () => {
        const old: Pickup = { active: true, capsule: 'cannon', x: 120, y: 300, carried: false };
        Reflect.set(old, 'capsule', 'spread');
        const carried = createWorld(2, 2, BASE, 3, 0, createRng(1), { pickups: [old] });
        expect(carried.pickups.filter(p => p.active)).toEqual([]);
    });
});

describe('resetShip', () => {
    it('centres the ship, levels it and makes it invulnerable for 2 s', () => {
        const world = createWorld(1, 1, BASE, 3, 0, createRng(1));
        world.ship.x = 80;
        world.ship.heading = -1;
        resetShip(world);
        expect(world.ship.x).toBe(WORLD_W / 2);
        expect(world.ship.y).toBe(SHIP_Y);
        expect(world.ship.heading).toBe(0);
        expect(world.ship.invulnerable).toBe(INVULNERABLE_FRAMES);
    });
});
