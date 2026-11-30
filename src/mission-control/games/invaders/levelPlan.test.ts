import { describe, it, expect } from 'vitest';
import type { WeaponLevels } from './types';
import { FP_REF, MAX_DISCOUNT, MAX_SURCHARGE, WEAK_RATIO, planRung } from './levelPlan';
import { firepower } from './firepower';
import { LEVEL_CAP } from './config';

const BASE_FP = firepower({ cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 });
const MAXED: WeaponLevels = { cannon: 5, split: 5, pierce: 3, missile: 7, electric: 10, laser: 10 };
const MAXED_FP = firepower(MAXED);
const LEVELS = Array.from({ length: LEVEL_CAP }, (_, i) => i + 1);

describe('planRung — the rule of 4.4', () => {
    it('FP_REF has one entry per level 1-20, rising', () => {
        expect(FP_REF).toHaveLength(LEVEL_CAP);
        for (let i = 1; i < FP_REF.length; i++) expect(FP_REF[i]).toBeGreaterThan(FP_REF[i - 1]);
    });

    it('the typical child (FP = FP_REF of the level) plays rung L at every level', () => {
        for (const level of LEVELS) expect(planRung(level, FP_REF[level - 1]), `L${level}`).toBe(level);
    });

    it('maxed (FP 119.94): r5 at L1, r9 at L8, r20 at L18-L20', () => {
        expect(planRung(1, MAXED_FP)).toBe(5);
        expect(planRung(8, MAXED_FP)).toBe(9);
        for (const level of [18, 19, 20]) expect(planRung(level, MAXED_FP), `L${level}`).toBe(20);
    });

    it('the base cannon (FP 3.33): r1 at L1, r2 at L2-L4, r4 at L5, r6 at L8', () => {
        expect(planRung(1, BASE_FP)).toBe(1);
        for (const level of [2, 3, 4]) expect(planRung(level, BASE_FP), `L${level}`).toBe(2);
        expect(planRung(5, BASE_FP)).toBe(4);
        expect(planRung(8, BASE_FP)).toBe(6);
    });

    it('the weak learner of table 4.7 plays the rungs of that table', () => {
        const weak: ReadonlyArray<readonly [level: number, fp: number, rung: number]> = [
            [1, 3.3, 1], [3, 4.3, 3], [5, 6.0, 4], [8, 10.6, 6], [10, 13.8, 9], [12, 17.1, 10], [15, 22.4, 13], [20, 32.1, 18],
        ];
        for (const [level, fp, rung] of weak) expect(planRung(level, fp), `L${level} fp ${fp}`).toBe(rung);
    });

    it('the strong learner of table 4.7 plays the rungs of that table', () => {
        const strong: ReadonlyArray<readonly [level: number, fp: number, rung: number]> = [
            [1, 3.3, 1], [3, 9.3, 3], [5, 15.8, 5], [8, 39.3, 8], [10, 64.9, 12], [12, 92.4, 12], [15, 116.4, 19], [20, 119.9, 20],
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

    it('never more than MAX_DISCOUNT (2) rungs down, never below rung 1, never more than MAX_SURCHARGE (6) up', () => {
        expect(MAX_DISCOUNT).toBe(2);
        expect(MAX_SURCHARGE).toBe(6);
        for (const level of LEVELS) {
            for (const fp of [0.01, 0.5, 1, BASE_FP, 10, 50, 120, 1000, 1e9]) {
                const rung = planRung(level, fp);
                expect(rung, `L${level} fp ${fp}`).toBeGreaterThanOrEqual(Math.max(1, level - MAX_DISCOUNT));
                expect(rung, `L${level} fp ${fp}`).toBeLessThanOrEqual(level + MAX_SURCHARGE);
                expect(Number.isInteger(rung)).toBe(true);
            }
        }
    });

    it('a huge fp reaches exactly level + 6 (up to rung 26), and a tiny one exactly the discount floor', () => {
        expect(planRung(1, 1e9)).toBe(7);
        expect(planRung(20, 1e9)).toBe(26);
        expect(planRung(8, 0.001)).toBe(6);
        expect(planRung(2, 0.001)).toBe(1);
        expect(planRung(1, 0.001)).toBe(1);
    });

    it('at a ratio of exactly WEAK_RATIO (0.6) it plays the level (the discount starts below it)', () => {
        expect(WEAK_RATIO).toBe(0.6);
        for (const level of LEVELS) expect(planRung(level, WEAK_RATIO * FP_REF[level - 1]), `L${level}`).toBe(level);
    });

    it('never falls as fp grows: every level, over an fp grid from 0.1 to 200', () => {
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
