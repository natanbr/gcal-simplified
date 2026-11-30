import { describe, it, expect } from 'vitest';
import { WEAPON_IDS, type WeaponId } from './types';
import { nextStep, stageOf, weaponMax } from './weaponTree';
import { STAGE_MAIN, STAGE_SUB } from './sim/preallocated';

/**
 * The v4 tracks (review-brief-v2 7.2), written out by hand: `M3` = main step 3, `S1` = sub step 1.
 * Entry n is what level n + 1 adds.
 */
const TABLE_2_5: Readonly<Record<WeaponId, readonly string[]>> = {
    cannon: ['M1', 'M2', 'M3', 'M4', 'M5', 'M6'],    // 18 f P1, 15 f, P1.34, P1.6, 13 f, P2
    split: ['M1', 'M2', 'M3'],                       // 2, 3, 4 bolts
    pierce: ['M1', 'M2', 'M3'],                      // the drill volley passes 1, 2, 3
    missile: ['M1', 'M2', 'S1', 'M3', 'S2'],         // 1 rocket, 2 rockets, Aim, 3 rockets, Freeze
    electric: ['M1', 'S1', 'M2', 'S2', 'S3'],        // zap, +1 jump, strength 1.5, +1 jump, +1 jump
    laser: ['M1', 'M2', 'S1', 'M3', 'S2'],           // beam, pulse 1.3, 2 beams, pulse 1.6, 3 beams
};

/** The stage a level reaches by the table: the last M and S at or before it. */
function stageByTable(id: WeaponId, level: number): { main: number; sub: number } {
    let main = 0;
    let sub = 0;
    for (const cell of TABLE_2_5[id].slice(0, level)) {
        const n = Number(cell.slice(1));
        if (cell[0] === 'M') main = n;
        else sub = n;
    }
    return { main, sub };
}

describe('weaponTree — the v4 tracks', () => {
    it('max levels are cannon 6, split 3, drill 3, rockets 5, lightning 5, laser 5: 27 levels, 26 upgrades from the start cannon', () => {
        expect(WEAPON_IDS.map(weaponMax)).toEqual([6, 3, 3, 5, 5, 5]);
        expect(WEAPON_IDS.reduce((sum, id) => sum + weaponMax(id), 0)).toBe(27);
    });

    it('stageOf equals table 2.5 at every level of every weapon, level 0 included', () => {
        for (const id of WEAPON_IDS) {
            for (let level = 0; level <= weaponMax(id); level++) {
                expect(stageOf(id, level), `${id} level ${level}`).toEqual(stageByTable(id, level));
            }
        }
    });

    it('names the sub steps the design names: rockets Aim at 3 and Freeze at 5, lightning 3 jumps and laser 3 beams at 5', () => {
        expect(stageOf('missile', 3)).toEqual({ main: 2, sub: 1 });
        expect(stageOf('missile', 5)).toEqual({ main: 3, sub: 2 });
        expect(stageOf('electric', 5)).toEqual({ main: 2, sub: 3 });
        expect(1 + stageOf('laser', 5).sub).toBe(3);
    });

    it('nextStep is the step the next +1 adds, and null at the max', () => {
        for (const id of WEAPON_IDS) {
            for (let level = 0; level < weaponMax(id); level++) {
                expect(nextStep(id, level), `${id} ${level}`).toBe(TABLE_2_5[id][level][0] === 'M' ? 'main' : 'sub');
            }
            expect(nextStep(id, weaponMax(id))).toBeNull();
        }
    });
});

describe('weaponTree — nonsense levels are clamped', () => {
    // Not a finite number reads as not owned, as the sim's weaponLevel and upgradeRules' levelOf read it.
    it('stageOf reads -1, NaN and ±Infinity as level 0, max + 3 as the max, and a fraction as its whole part', () => {
        for (const id of WEAPON_IDS) {
            const max = weaponMax(id);
            expect(stageOf(id, -1)).toEqual({ main: 0, sub: 0 });
            expect(stageOf(id, Number.NaN)).toEqual({ main: 0, sub: 0 });
            expect(stageOf(id, Number.NEGATIVE_INFINITY)).toEqual({ main: 0, sub: 0 });
            expect(stageOf(id, Number.POSITIVE_INFINITY)).toEqual({ main: 0, sub: 0 });
            expect(stageOf(id, max + 3)).toEqual(stageOf(id, max));
            expect(stageOf(id, 1.9)).toEqual(stageOf(id, 1));
        }
    });

    it('nextStep reads the same clamped level (above the max: null; below 0: the first step)', () => {
        expect(nextStep('laser', 99)).toBeNull();
        expect(nextStep('laser', Number.NaN)).toBe('main');
        expect(nextStep('missile', -5)).toBe('main');
        expect(nextStep('missile', 2.5)).toBe('sub');
    });
});

describe('sim stages — STAGE_MAIN and STAGE_SUB cannot drift from stageOf', () => {
    it('hold one entry per level 0..max of every weapon, equal to stageOf', () => {
        for (const id of WEAPON_IDS) {
            expect(STAGE_MAIN[id]).toHaveLength(weaponMax(id) + 1);
            expect(STAGE_SUB[id]).toHaveLength(weaponMax(id) + 1);
            for (let level = 0; level <= weaponMax(id); level++) {
                const stage = stageOf(id, level);
                expect(STAGE_MAIN[id][level], `${id} main ${level}`).toBe(stage.main);
                expect(STAGE_SUB[id][level], `${id} sub ${level}`).toBe(stage.sub);
            }
        }
    });

    it('cover exactly the six weapons', () => {
        expect(Object.keys(STAGE_MAIN).sort()).toEqual([...WEAPON_IDS].sort());
        expect(Object.keys(STAGE_SUB).sort()).toEqual([...WEAPON_IDS].sort());
        expect(Object.isFrozen(STAGE_MAIN)).toBe(true);
    });
});
