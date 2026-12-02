// The firepower score (FP) of the v4 tracks (review-brief-v2 7.2). The expected numbers are worked out by
// hand from the v4 tables (cannon 18/15/15/15/13/13 f at power 1/1/1.34/1.6/1.6/2, every 3rd volley drills,
// rockets 1.5 each every 120/129/138 f, lightning every 90 f, laser every 120/190/179 f at the full pulse).
import { describe, it, expect } from 'vitest';
import { WEAPON_IDS, type WeaponId, type WeaponLevels } from './types';
import { firepower, firepowerParts } from './firepower';
import { weaponMax } from './weaponTree';

const NONE: WeaponLevels = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };
const loadout = (levels: Partial<WeaponLevels>): WeaponLevels => ({ ...NONE, ...levels });
const MAXED: WeaponLevels = { cannon: 6, split: 3, pierce: 3, missile: 5, electric: 5, laser: 5 };

/** |actual - expected| <= tolerance, with both numbers in the message. */
function expectNear(actual: number, expected: number, tolerance: number, label: string): void {
    expect(Math.abs(actual - expected), `${label}: ${actual} vs ${expected} ± ${tolerance}`).toBeLessThanOrEqual(tolerance);
}

describe('firepower — the v4 numbers', () => {
    it('the base cannon is 3.33 (60 / 18 frames × power 1 × 1 hit)', () => {
        expectNear(firepower(NONE), 3.33, 0.01, 'base');
        expect(firepowerParts(NONE)).toEqual({ bullet: firepower(NONE), missile: 0, electric: 0, laser: 0 });
    });

    it('the cannon alone, level by level: 3.33, 4.00, 5.36, 6.40, 7.38, 9.23', () => {
        const fp = [1, 2, 3, 4, 5, 6].map(cannon => firepower(loadout({ cannon })));
        [3.33, 4, 5.36, 6.4, 7.38, 9.23].forEach((want, i) => expectNear(fp[i], want, 0.01, `cannon ${i + 1}`));
    });

    it('the maxed loadout (all 26 steps) is 30.10, within 0.4 of the model\'s 30.40 (whole-frame volley intervals)', () => {
        expectNear(firepower(MAXED), 30.1, 0.01, 'maxed');
        expectNear(firepower(MAXED), 30.4, 0.4, 'maxed against the model');
    });

    it('the worked example { cannon 3, drill 2, rockets 2, lightning 2, laser 2 } is 12.44, part by part', () => {
        const example = loadout({ cannon: 3, pierce: 2, missile: 2, electric: 2, laser: 2 });
        expectNear(firepower(example), 12.44, 0.01, 'worked example');
        const parts = firepowerParts(example);
        // 60 / 15 f × power 1.34 × (2 plain volleys × 1 hit + 1 drill volley × 2.33 hits) / 3
        expectNear(parts.bullet, 7.74, 0.01, 'bullet');
        // 60 / 129 f (2 rockets) × 1.5 a rocket × 2.35 units, unguided
        expectNear(parts.missile, 1.64, 0.01, 'missile');
        // 60 / 90 f × strength 1 × 1.91 struck (1 jump)
        expectNear(parts.electric, 1.27, 0.01, 'electric');
        // 60 / 120 f × pulse 1.3 × 2.76 germs (1 beam)
        expectNear(parts.laser, 1.79, 0.01, 'laser');
    });

    // "Typical" is the v4 reward rule's typical child (balance.test.ts TYPICAL_L8), not the 2026-12-01 rule's (design 4.12).
    it('the named loadouts: typical L8 11.54 (FP_REF 11.5), typical L12 16.71, a strong L12 22.82', () => {
        expectNear(firepower(loadout({ cannon: 6, missile: 2, electric: 1 })), 11.54, 0.01, 'typical-L8');
        expectNear(firepower(loadout({ cannon: 6, pierce: 2, missile: 1, electric: 1, laser: 1 })), 16.71, 0.01, 'typical-L12');
        expectNear(firepower({ cannon: 6, split: 1, pierce: 3, missile: 3, electric: 2, laser: 2 }), 22.82, 0.01, 'strong-L12');
    });

    it('split and drill add nothing without the cannon they shape, and never fire alone', () => {
        const parts = firepowerParts(loadout({ split: 3, pierce: 3 }));
        expect(parts.missile + parts.electric + parts.laser).toBe(0);
        expect(parts.bullet).toBeGreaterThan(firepower(NONE));
    });
});

describe('firepower — nonsense levels are clamped, never NaN', () => {
    it('reads a level below 0, NaN or a fraction as the level the game would play', () => {
        const nonsense = { cannon: Number.NaN, split: -3, pierce: 99, missile: 2.7, electric: Number.POSITIVE_INFINITY, laser: 5.2 };
        const clamped = { cannon: 1, split: 0, pierce: 3, missile: 2, electric: 0, laser: 5 };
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
    it('over all 6 × 4 × 4 × 6 × 6 × 6 = 20,736 loadouts, every single +1 keeps or raises FP', () => {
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
        expect(loadouts).toBe(20_736);
        expect(steps).toBeGreaterThan(0);
        expect(bad).toEqual([]);
    });
});
