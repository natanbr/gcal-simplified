import { describe, it, expect } from 'vitest';
import { WEAPON_IDS, type WeaponId, type WeaponLevels } from './types';
import { firepower, firepowerParts } from './firepower';
import { weaponMax } from './weaponTree';

const NONE: WeaponLevels = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };
const loadout = (levels: Partial<WeaponLevels>): WeaponLevels => ({ ...NONE, ...levels });
const MAXED: WeaponLevels = { cannon: 5, split: 5, pierce: 3, missile: 7, electric: 10, laser: 10 };

/** |actual - expected| <= tolerance, with both numbers in the message. */
function expectNear(actual: number, expected: number, tolerance: number, label: string): void {
    expect(Math.abs(actual - expected), `${label}: ${actual} vs ${expected} ± ${tolerance}`).toBeLessThanOrEqual(tolerance);
}

describe('firepower — the numbers of section 4', () => {
    it('the base cannon is 3.33 (60 / 18 frames × power 1 × 1 hit)', () => {
        expectNear(firepower(NONE), 3.33, 0.01, 'base');
        expect(firepowerParts(NONE)).toEqual({ bullet: firepower(NONE), missile: 0, electric: 0, laser: 0 });
    });

    it('the maxed loadout (all 39 steps) is 119.94 ± 0.3', () => {
        expectNear(firepower(MAXED), 119.94, 0.3, 'maxed');
    });

    it('the worked example { cannon 3, pierce 2, missile 2, electric 2, laser 2 } is 24.28, part by part', () => {
        const example = loadout({ cannon: 3, pierce: 2, missile: 2, electric: 2, laser: 2 });
        expectNear(firepower(example), 24.28, 0.05, 'worked example');
        const parts = firepowerParts(example);
        expectNear(parts.bullet, 15.53, 0.01, 'bullet');
        expectNear(parts.missile, 2.98, 0.01, 'missile');
        expectNear(parts.electric, 1.91, 0.01, 'electric');
        expectNear(parts.laser, 3.86, 0.01, 'laser');
    });

    it('the named loadouts of 4.9 are within 0.3 of the model', () => {
        expectNear(firepower(loadout({ cannon: 2, pierce: 3, electric: 6, laser: 1 })), 23.03, 0.3, 'typical-L8');
        expectNear(firepower(loadout({ cannon: 3, pierce: 2, missile: 2, electric: 2, laser: 2 })), 24.31, 0.3, 'v2 named');
        expectNear(
            firepower({ cannon: 4, split: 2, pierce: 3, missile: 3, electric: 4, laser: 3 }), 54.5, 0.3, 'strong-L8',
        );
    });

    it('split and pierce add nothing without the cannon they shape, and never fire alone', () => {
        const parts = firepowerParts(loadout({ split: 5, pierce: 3 }));
        expect(parts.missile + parts.electric + parts.laser).toBe(0);
        expect(parts.bullet).toBeGreaterThan(firepower(NONE));
    });
});

describe('firepower — nonsense levels are clamped, never NaN', () => {
    it('reads a level below 0, NaN or a fraction as the level the game would play', () => {
        const nonsense = { cannon: Number.NaN, split: -3, pierce: 99, missile: 2.7, electric: Number.POSITIVE_INFINITY, laser: 10.2 };
        const clamped = { cannon: 1, split: 0, pierce: 3, missile: 2, electric: 0, laser: 10 };
        expect(firepower(nonsense)).toBe(firepower(clamped));
        expect(Number.isFinite(firepower(nonsense))).toBe(true);
    });

    it('the cannon is never below level 1 (a game always has it)', () => {
        expect(firepower(loadout({ cannon: 0 }))).toBe(firepower(NONE));
        expect(firepower(loadout({ cannon: -7 }))).toBe(firepower(NONE));
    });

    it('a level above the max plays as the max', () => {
        expect(firepower({ cannon: 50, split: 50, pierce: 50, missile: 50, electric: 50, laser: 50 })).toBe(firepower(MAXED));
    });
});

describe('firepower — B7: FP never drops on a +1 (exhaustive)', () => {
    it('over all 5 × 6 × 4 × 8 × 11 × 11 = 116,160 loadouts, every single +1 keeps or raises FP', () => {
        const ranges: Readonly<Record<WeaponId, readonly [number, number]>> = {
            cannon: [1, weaponMax('cannon')], split: [0, weaponMax('split')], pierce: [0, weaponMax('pierce')],
            missile: [0, weaponMax('missile')], electric: [0, weaponMax('electric')], laser: [0, weaponMax('laser')],
        };
        const w: WeaponLevels = { ...NONE };
        let loadouts = 0;
        let steps = 0;
        const bad: string[] = [];
        const visit = (index: number): void => {
            if (index === WEAPON_IDS.length) {
                loadouts++;
                const before = firepower(w);
                for (const id of WEAPON_IDS) {
                    if (w[id] >= ranges[id][1]) continue;
                    w[id] += 1;
                    steps++;
                    const after = firepower(w);
                    if (after < before && bad.length < 5) bad.push(`${JSON.stringify(w)} ${id}: ${before} -> ${after}`);
                    w[id] -= 1;
                }
                return;
            }
            const id = WEAPON_IDS[index];
            for (let level = ranges[id][0]; level <= ranges[id][1]; level++) {
                w[id] = level;
                visit(index + 1);
            }
        };
        visit(0);
        expect(loadouts).toBe(116_160);
        expect(steps).toBeGreaterThan(0);
        expect(bad).toEqual([]);
    });
});
