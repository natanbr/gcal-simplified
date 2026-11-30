import { describe, it, expect } from 'vitest';
import { ENEMY_TIERS, WEAPON_TRACK, WORLD_W, type TrackStep } from './types';
import {
    MAX_CHAIN, MISSILE_INTERVAL, ELECTRIC_INTERVAL, LASER_INTERVAL, LASER_TTL, ARC_TTL,
    BULLET_POWER, SPLIT_INTERVAL, MAX_SPLIT_PARTS, MISSILE_DAMAGE, MAX_MISSILES, ELECTRIC_STRENGTH,
    LASER_WIDTH, LASER_PULSE, LASER_SHARE, MAX_BEAMS, ENEMY_HP, ENEMY_HALF, BUBBLE_HP, TIER_POINTS,
    CARRIERS_LATE, SPARE_DROPS_PER_LEVEL, MAX_FORMATION_ROWS, FORMATION_TOP_Y_5,
    PATH_SPEED_MAX, HOOK_SPEED_MAX, SHIP_SPEED,
    SHIP_HIT_HALF_W, SHIP_HIT_HALF_H, SHIP_SPRITE_HALF_W, SHIP_SPRITE_HALF_H,
    SHIP_CATCH_HALF_W, SHIP_CATCH_HALF_H, SHIP_Y, INVULNERABLE_FRAMES, FRAMES_PER_SECOND,
    POOL_SIZES, CARRIERS_EARLY, CARRIERS_LATE_FROM_LEVEL, PITY_FRAMES, MAX_DROPS_PER_TICK,
    PICKUP_WEIGHT_UNOWNED, PICKUP_WEIGHT_OWNED, WAVE_ENTRY_FRAMES,
    FORMATION_COLS, FORMATION_ROWS, FORMATION_PITCH, FORMATION_LEFT_X, FORMATION_TOP_Y,
    SWAY_RANGE, FORMATION_REACH_Y,
} from './config';
import { LADDER_SOURCE } from './ladder';

/** Main steps (or sub steps) on a weapon's whole track: its strongest stage. */
const steps = (track: readonly TrackStep[], kind: TrackStep): number => track.filter(s => s === kind).length;

/** A level is never weaker than the one below it. */
function expectNonDecreasing(values: readonly number[], label: string): void {
    for (let i = 1; i < values.length; i++) expect(values[i], `${label}[${i}]`).toBeGreaterThanOrEqual(values[i - 1]);
}

describe('weapon tables (section 2.2)', () => {
    it('size every main-step table to the 5 main steps and the split and beam tables to 6', () => {
        for (const table of [BULLET_POWER, MISSILE_DAMAGE, ELECTRIC_STRENGTH, LASER_WIDTH, LASER_PULSE]) expect(table).toHaveLength(5);
        expect(SPLIT_INTERVAL).toHaveLength(MAX_SPLIT_PARTS);
        expect(LASER_SHARE).toHaveLength(MAX_BEAMS);
        for (const f of SPLIT_INTERVAL) expect(Number.isInteger(f) && f > 0).toBe(true);
    });

    it('never get weaker with a main step up: bullet power, lightning strength, laser width and pulse', () => {
        expectNonDecreasing(BULLET_POWER, 'BULLET_POWER');
        expectNonDecreasing(ELECTRIC_STRENGTH, 'ELECTRIC_STRENGTH');
        expectNonDecreasing(LASER_WIDTH, 'LASER_WIDTH');
        expectNonDecreasing(LASER_PULSE, 'LASER_PULSE');
        expectNonDecreasing(MISSILE_DAMAGE.map((d, i) => d * (i + 1)), 'missile volley damage');
    });

    it('fire the missiles, lightning and laser in whole frames; a beam and an arc are gone before the next shot', () => {
        for (const frames of [MISSILE_INTERVAL, ELECTRIC_INTERVAL, LASER_INTERVAL, LASER_TTL, ARC_TTL]) {
            expect(Number.isInteger(frames) && frames > 0).toBe(true);
        }
        expect(LASER_TTL).toBeLessThan(LASER_INTERVAL);
        expect(ARC_TTL).toBeLessThan(ELECTRIC_INTERVAL);
    });
});

describe('hard caps (2.6 item 3)', () => {
    it('parts <= 6, pierce <= 3, missiles <= 5, chain <= MAX_CHAIN 6, beams <= 6', () => {
        expect(1 + steps(WEAPON_TRACK.split, 'main')).toBeLessThanOrEqual(MAX_SPLIT_PARTS);
        expect(MAX_SPLIT_PARTS).toBe(6);
        expect(steps(WEAPON_TRACK.pierce, 'main')).toBeLessThanOrEqual(3);
        expect(steps(WEAPON_TRACK.missile, 'main')).toBeLessThanOrEqual(MAX_MISSILES);
        expect(MAX_MISSILES).toBe(5);
        expect(1 + steps(WEAPON_TRACK.electric, 'sub')).toBeLessThanOrEqual(MAX_CHAIN);
        expect(MAX_CHAIN).toBe(6);
        expect(1 + steps(WEAPON_TRACK.laser, 'sub')).toBeLessThanOrEqual(MAX_BEAMS);
        expect(MAX_BEAMS).toBe(6);
    });

    it('the pools hold the caps: arcs >= a full chain, beams >= every beam, pickups >= carriers + spare + 1 carried', () => {
        expect(POOL_SIZES.arcs).toBeGreaterThanOrEqual(MAX_CHAIN);
        expect(POOL_SIZES.beams).toBeGreaterThanOrEqual(MAX_BEAMS);
        expect(POOL_SIZES.pickups).toBeGreaterThanOrEqual(CARRIERS_LATE + SPARE_DROPS_PER_LEVEL + 1);
        expect(POOL_SIZES.enemies).toBeGreaterThanOrEqual(FORMATION_COLS * MAX_FORMATION_ROWS);
    });

    it('rows per wave <= 5 and waves per rung <= 6, in every rung of the ladder', () => {
        for (const rung of LADDER_SOURCE) {
            expect(rung.length).toBeGreaterThanOrEqual(1);
            expect(rung.length).toBeLessThanOrEqual(6);
            for (const wave of rung) expect(wave.split(' ').length).toBeLessThanOrEqual(MAX_FORMATION_ROWS);
        }
        expect(MAX_FORMATION_ROWS).toBe(5);
    });

    it('every ladder.ts token parses: a tier letter, then nothing, +1 or +2', () => {
        const token = new RegExp(`^[${ENEMY_TIERS.join('')}](\\+[12])?$`);
        const bad = LADDER_SOURCE.flatMap((rung, r) => rung.flatMap(wave => wave.split(' ')
            .filter(t => !token.test(t)).map(t => `rung ${r + 1}: "${t}"`)));
        expect(bad).toEqual([]);
    });

    it('both flight speed maxima stay below the ship\'s speed, so the ship can always outrun a path', () => {
        expect(PATH_SPEED_MAX).toBeLessThan(SHIP_SPEED);
        expect(HOOK_SPEED_MAX).toBeLessThan(SHIP_SPEED);
    });
});

describe('invaders (2.2)', () => {
    it('every tier has a hit box, a fixed HP and points; bubbles hold 0, 2 and 6 HP', () => {
        for (const tier of ENEMY_TIERS) {
            expect(ENEMY_HALF[tier]).toBeGreaterThan(0);
            expect(ENEMY_HP[tier]).toBeGreaterThan(0);
            expect(TIER_POINTS[tier]).toBeGreaterThan(0);
        }
        expect(ENEMY_HP).toEqual({ A: 1, B: 2, C: 4, D: 3, E: 8, G: 16 });
        expect(BUBBLE_HP).toEqual([0, 2, 6]);
    });
});

describe('ship', () => {
    it('has a hitbox smaller than its sprite (forgiving for a finger on a touchscreen)', () => {
        expect(SHIP_HIT_HALF_W).toBeLessThan(SHIP_SPRITE_HALF_W);
        expect(SHIP_HIT_HALF_H).toBeLessThan(SHIP_SPRITE_HALF_H);
    });

    it('catches capsules with a box at least as big as the sprite', () => {
        expect(SHIP_CATCH_HALF_W).toBeGreaterThanOrEqual(SHIP_SPRITE_HALF_W);
        expect(SHIP_CATCH_HALF_H).toBeGreaterThanOrEqual(SHIP_HIT_HALF_H);
    });

    it('is invulnerable for 2 s after a hit', () => {
        expect(INVULNERABLE_FRAMES).toBe(2 * FRAMES_PER_SECOND);
    });
});

describe('drops, waves and pools (D21, section 6)', () => {
    it('carriers: 1 a level to L4, 2 from L5; pity after 20 s; one spare; at most 2 drops a tick; weights 3 and 1', () => {
        expect([CARRIERS_EARLY, CARRIERS_LATE, CARRIERS_LATE_FROM_LEVEL]).toEqual([1, 2, 5]);
        expect(PITY_FRAMES).toBe(20 * FRAMES_PER_SECOND);
        expect([SPARE_DROPS_PER_LEVEL, MAX_DROPS_PER_TICK]).toEqual([1, 2]);
        expect([PICKUP_WEIGHT_UNOWNED, PICKUP_WEIGHT_OWNED]).toEqual([3, 1]);
    });

    it('the next wave flies in 1.5 s after one is cleared', () => {
        expect(WAVE_ENTRY_FRAMES).toBe(1.5 * FRAMES_PER_SECOND);
    });

    it('preallocates the pool sizes the design names', () => {
        expect(POOL_SIZES).toEqual({
            enemies: 40, shots: 128, bombs: 64, pickups: 4, beams: 8, arcs: 16, pops: 32,
        });
    });
});

describe('formation geometry', () => {
    it('is 5 columns at an 85 px pitch, centred; a 4-row wave starts near y 170, a 5-row one at 100', () => {
        expect(FORMATION_COLS).toBe(5);
        expect(FORMATION_ROWS).toBe(4);
        expect(FORMATION_PITCH).toBe(85);
        const right = FORMATION_LEFT_X + (FORMATION_COLS - 1) * FORMATION_PITCH;
        expect((FORMATION_LEFT_X + right) / 2).toBe(WORLD_W / 2);
        expect(FORMATION_TOP_Y).toBeGreaterThanOrEqual(160);
        expect(FORMATION_TOP_Y).toBeLessThanOrEqual(180);
        expect(FORMATION_TOP_Y_5).toBe(100);
    });

    it('stays inside the field at the far ends of its sway, for the widest tier', () => {
        const widest = Math.max(...ENEMY_TIERS.map(t => ENEMY_HALF[t]));
        const right = FORMATION_LEFT_X + (FORMATION_COLS - 1) * FORMATION_PITCH;
        expect(FORMATION_LEFT_X - SWAY_RANGE - widest).toBeGreaterThanOrEqual(0);
        expect(right + SWAY_RANGE + widest).toBeLessThanOrEqual(WORLD_W);
    });

    it('counts as reaching the ship above the ship itself, below both formations at home', () => {
        expect(FORMATION_REACH_Y).toBeLessThan(SHIP_Y);
        expect(FORMATION_REACH_Y).toBeGreaterThan(FORMATION_TOP_Y + (FORMATION_ROWS - 1) * FORMATION_PITCH);
        expect(FORMATION_REACH_Y).toBeGreaterThan(FORMATION_TOP_Y_5 + (MAX_FORMATION_ROWS - 1) * FORMATION_PITCH);
    });
});
