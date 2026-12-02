import { describe, it, expect } from 'vitest';
import type { WeaponLevels } from './types';
import { FP_REF, MAX_DISCOUNT, MAX_SURCHARGE, WEAK_RATIO, planRung } from './levelPlan';
import { firepower } from './firepower';
import { LEVEL_CAP } from './config';

const BASE_FP = firepower({ cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 });
const MAXED: WeaponLevels = { cannon: 6, split: 3, pierce: 3, missile: 5, electric: 5, laser: 5 };
const MAXED_FP = firepower(MAXED);
const LEVELS = Array.from({ length: LEVEL_CAP }, (_, i) => i + 1);

describe('planRung — the rule of 4.4', () => {
    it('FP_REF has one entry per level 1-20, rising', () => {
        expect(FP_REF).toHaveLength(LEVEL_CAP);
        for (let i = 1; i < FP_REF.length; i++) expect(FP_REF[i]).toBeGreaterThan(FP_REF[i - 1]);
    });

    // FP_REF is the v4 reward rule's typical child, not refitted to the 2026-12-01 rule (design 4.12): this holds by construction.
    it('a loadout at the reference (FP = FP_REF of the level) plays rung L at every level', () => {
        for (const level of LEVELS) expect(planRung(level, FP_REF[level - 1]), `L${level}`).toBe(level);
    });

    // Not monotonic in the level: L7 r10, L8 r9. L8's reference FP grows more than its rung's HP (design 4.11).
    it('maxed (FP 30.10) plays, at L1-L20, the rungs of design 4.11: r5 at L1, r9 at L8, r21 at L20', () => {
        expect(MAXED_FP).toBeCloseTo(30.1, 1);
        const rungs = [5, 6, 7, 8, 9, 9, 10, 9, 10, 11, 13, 14, 14, 14, 18, 18, 20, 20, 20, 21];
        expect(LEVELS.map(level => planRung(level, MAXED_FP))).toEqual(rungs);
    });

    it('the base cannon (FP 3.33) plays, at L1-L20: the level to L3, then up to 2 rungs below it (the discount)', () => {
        const rungs = [1, 2, 3, 3, 4, 5, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
        expect(LEVELS.map(level => planRung(level, BASE_FP))).toEqual(rungs);
    });

    // Regression pins of planRung (review of 0982653), not design values: neither FP curve is in design 4.11, and 4.7's
    // learners are another model's (FP 10.6 and 39.3 at L8). The rungs are what planRung returns today. The weak curve
    // runs 0.46-1.00 × FP_REF and falls under WEAK_RATIO from L8 (the discount); the strong one runs 1.00-1.48 × (the
    // surcharge). A change to FP_REF, the ladder's HP or the plan's constants moves them: check the new rungs against
    // the rule of 4.4 before updating a pin. Neither curve is a learner under the owner's rule of 2026-12-01 either: a
    // weak learner now earns more a capsule than the old typical child, so the discount will rarely engage (design 4.12).
    it('regression pin: an FP curve below the reference plays these rungs, 1-2 below the level from L8 (the discount)', () => {
        const weak: ReadonlyArray<readonly [level: number, fp: number, rung: number]> = [
            [1, 3.3, 1], [3, 4.0, 3], [5, 5.0, 5], [8, 6.4, 7], [10, 6.8, 9], [12, 8.1, 11], [15, 10.0, 14], [20, 13.6, 18],
        ];
        for (const [level, fp, rung] of weak) expect(planRung(level, fp), `L${level} fp ${fp}`).toBe(rung);
    });

    it('regression pin: an FP curve above the reference plays these rungs, up to 2 above the level (the surcharge)', () => {
        const strong: ReadonlyArray<readonly [level: number, fp: number, rung: number]> = [
            [1, 3.3, 1], [3, 6.8, 3], [5, 10.6, 5], [8, 17.0, 8], [10, 19.5, 10], [12, 23.9, 13], [15, 27.6, 17], [20, 30.1, 21],
        ];
        for (const [level, fp, rung] of strong) expect(planRung(level, fp), `L${level} fp ${fp}`).toBe(rung);
    });
});

describe('planRung — refusals and limits', () => {
    it('an fp of NaN, 0, a negative number or -Infinity plays the level as it is', () => {
        for (const level of LEVELS) {
            for (const fp of [Number.NaN, 0, -1, -500, Number.NEGATIVE_INFINITY]) {
                expect(planRung(level, fp), `L${level} fp ${fp}`).toBe(level);
            }
        }
    });

    it('level 0 or below plans as level 1; level 25 plans as level 20; a fraction as its whole level', () => {
        expect(planRung(0, FP_REF[0])).toBe(1);
        expect(planRung(-3, FP_REF[0])).toBe(1);
        expect(planRung(Number.NaN, FP_REF[0])).toBe(1);
        expect(planRung(25, FP_REF[19])).toBe(20);
        expect(planRung(25, MAXED_FP)).toBe(planRung(20, MAXED_FP));
        expect(planRung(25, BASE_FP)).toBe(planRung(20, BASE_FP));
        expect(planRung(5.9, FP_REF[4])).toBe(5);
    });

    it('never more than MAX_DISCOUNT (2) rungs down, never below rung 1, never more than MAX_SURCHARGE (4) up', () => {
        expect(MAX_DISCOUNT).toBe(2);
        expect(MAX_SURCHARGE).toBe(4);
        for (const level of LEVELS) {
            for (const fp of [0.01, 0.5, 1, BASE_FP, 10, 50, 120, 1000, 1e9]) {
                const rung = planRung(level, fp);
                expect(rung, `L${level} fp ${fp}`).toBeGreaterThanOrEqual(Math.max(1, level - MAX_DISCOUNT));
                expect(rung, `L${level} fp ${fp}`).toBeLessThanOrEqual(level + MAX_SURCHARGE);
                expect(Number.isInteger(rung)).toBe(true);
            }
        }
    });

    it('a huge fp reaches exactly level + 4 (up to rung 24), and a tiny one exactly the discount floor', () => {
        expect(planRung(1, 1e9)).toBe(5);
        expect(planRung(20, 1e9)).toBe(24);
        expect(planRung(8, 0.001)).toBe(6);
        expect(planRung(2, 0.001)).toBe(1);
        expect(planRung(1, 0.001)).toBe(1);
    });

    it('at a ratio of exactly WEAK_RATIO (0.6) it plays the level (the discount starts below it)', () => {
        expect(WEAK_RATIO).toBe(0.6);
        for (const level of LEVELS) {
            const ref = FP_REF[level - 1];
            // 0.6 × 6.7 / 6.7 is 0.5999999999999999 in floating point: the smallest fp whose ratio reads 0.6.
            const fp = (WEAK_RATIO * ref) / ref >= WEAK_RATIO ? WEAK_RATIO * ref : WEAK_RATIO * ref * (1 + Number.EPSILON);
            expect(fp / ref, `L${level}`).toBeGreaterThanOrEqual(WEAK_RATIO);
            expect(planRung(level, fp), `L${level}`).toBe(level);
        }
    });

    it('never falls as fp grows: every level, over an fp grid from 0.1 to 200 (6 × the maxed FP)', () => {
        for (const level of LEVELS) {
            let last = planRung(level, 0.1);
            for (let fp = 0.1; fp <= 200; fp += 0.1) {
                const rung = planRung(level, fp);
                expect(rung >= last, `L${level}: fp ${fp.toFixed(1)} gives r${rung} after r${last}`).toBe(true);
                last = rung;
            }
        }
    });
});
