import { describe, it, expect } from 'vitest';
import { createRng, randInt } from './rng';

describe('createRng (seeded mulberry32)', () => {
    it('rolls the same sequence for the same seed', () => {
        const a = createRng(42);
        const b = createRng(42);
        for (let i = 0; i < 50; i++) expect(a()).toBe(b());
    });

    it('rolls a different sequence for a different seed', () => {
        const a = createRng(1);
        const b = createRng(2);
        let same = 0;
        for (let i = 0; i < 50; i++) if (a() === b()) same++;
        expect(same).toBeLessThan(3);
    });

    it('stays in [0, 1) and is roughly uniform', () => {
        const rng = createRng(7);
        let sum = 0;
        for (let i = 0; i < 10_000; i++) {
            const v = rng();
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThan(1);
            sum += v;
        }
        expect(sum / 10_000).toBeGreaterThan(0.48);
        expect(sum / 10_000).toBeLessThan(0.52);
    });

    it('accepts any number as a seed (negative, fractional, huge) without NaN', () => {
        for (const seed of [-1, 0.5, 2 ** 40, Number.MAX_SAFE_INTEGER]) {
            const v = createRng(seed)();
            expect(Number.isFinite(v)).toBe(true);
        }
    });
});

describe('randInt', () => {
    it('stays within the inclusive bounds and reaches both ends', () => {
        const rng = createRng(3);
        let sawMin = false;
        let sawMax = false;
        for (let i = 0; i < 2_000; i++) {
            const v = randInt(rng, 5, 9);
            expect(Number.isInteger(v)).toBe(true);
            expect(v).toBeGreaterThanOrEqual(5);
            expect(v).toBeLessThanOrEqual(9);
            if (v === 5) sawMin = true;
            if (v === 9) sawMax = true;
        }
        expect(sawMin && sawMax).toBe(true);
    });

    it('returns min for a one-value or reversed range (never outside it)', () => {
        const rng = createRng(4);
        expect(randInt(rng, 6, 6)).toBe(6);
        expect(randInt(rng, 9, 2)).toBe(9);
    });
});
