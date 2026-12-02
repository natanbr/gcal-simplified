// The v4 upgrade path (review-brief-v2.md 6.1-6.3): one fixed order of the 21 steps that are not the
// cannon's, the 2-card window 3 right offers, and the base step 1 right gives (the capsule's icon). Until the
// owner's rule of 2026-12-01 the base step took 3 right and the window 4 right; the path itself did not change.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WEAPON_IDS, WEAPON_TRACK, type WeaponId, type WeaponLevels } from './types';
import { UPGRADE_PATH, capsuleKindOf, isEligible, mainStepOf, upgradeWindow } from './upgradePath';

const MAX: Readonly<WeaponLevels> = { cannon: 6, split: 3, pierce: 3, missile: 5, electric: 5, laser: 5 };
const levels = (patch: Partial<WeaponLevels> = {}): WeaponLevels =>
    ({ cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0, ...patch });
const steps = (window: ReadonlyArray<{ weapon: WeaponId; level: number }>): string[] => window.map(s => `${s.weapon} ${s.level}`);

/** Every loadout a game can hold: each weapon at 0..max, the cannon at 1..max (6 × 4 × 4 × 6 × 6 × 6 = 20 736). */
function everyLoadout(): WeaponLevels[] {
    const out: WeaponLevels[] = [{ ...levels() }];
    for (const id of WEAPON_IDS) {
        const next: WeaponLevels[] = [];
        for (const base of out) for (let n = id === 'cannon' ? 1 : 0; n <= MAX[id]; n++) next.push({ ...base, [id]: n });
        out.splice(0, out.length, ...next);
    }
    return out;
}
const ALL = everyLoadout();

describe('UPGRADE_PATH — table 6.2, "drill first"', () => {
    it('holds the 21 steps in the order of the table (written out by hand)', () => {
        expect(steps(UPGRADE_PATH)).toEqual([
            'pierce 1', 'missile 1', 'electric 1', 'pierce 2', 'missile 2', 'laser 1', 'electric 2', 'missile 3',
            'laser 2', 'pierce 3', 'split 1', 'electric 3', 'laser 3', 'missile 4', 'electric 4', 'split 2',
            'laser 4', 'missile 5', 'electric 5', 'laser 5', 'split 3',
        ]);
    });

    it('holds every level of every weapon but the cannon exactly once, each weapon\'s levels in order', () => {
        for (const id of WEAPON_IDS) {
            const mine = UPGRADE_PATH.filter(s => s.weapon === id).map(s => s.level);
            expect(mine, id).toEqual(id === 'cannon' ? [] : Array.from({ length: WEAPON_TRACK[id].length }, (_, i) => i + 1));
        }
    });

    it('puts the steps of one weapon at least 3 positions apart (6.2 "Why this order")', () => {
        UPGRADE_PATH.forEach((s, i) => {
            const prev = UPGRADE_PATH.findIndex(p => p.weapon === s.weapon && p.level === s.level - 1);
            if (prev >= 0) expect(i - prev, `${s.weapon} ${s.level}`).toBeGreaterThanOrEqual(3);
        });
    });
});

describe('isEligible — not taken yet, and the step before it on the same weapon taken', () => {
    it('reads the loadout', () => {
        const drill2 = { weapon: 'pierce', level: 2 } as const;
        expect(isEligible(levels(), drill2)).toBe(false); // Drill 1 not taken
        expect(isEligible(levels({ pierce: 1 }), drill2)).toBe(true);
        expect(isEligible(levels({ pierce: 2 }), drill2)).toBe(false); // taken
        expect(isEligible(levels({ pierce: 3 }), drill2)).toBe(false);
        expect(isEligible(levels(), { weapon: 'missile', level: 1 })).toBe(true);
    });
});

describe('upgradeWindow — the first two eligible entries (6.3)', () => {
    it('matches every row of table 6.3 (the drill-first order)', () => {
        expect(steps(upgradeWindow(levels()))).toEqual(['pierce 1', 'missile 1']);
        expect(steps(upgradeWindow(levels({ missile: 1 })))).toEqual(['pierce 1', 'electric 1']);
        expect(steps(upgradeWindow(levels({ missile: 1, pierce: 1 })))).toEqual(['electric 1', 'pierce 2']);
        const mid = levels({ pierce: 2, missile: 2, electric: 1, laser: 1 });
        expect(steps(upgradeWindow(mid))).toEqual(['electric 2', 'missile 3']);
        // Cannon maxed, the same state: the base step takes the head (Lightning 2), then 3 right's window skips Lightning.
        const maxed = { ...mid, cannon: 6 };
        expect(mainStepOf(maxed)).toBe('electric');
        expect(steps(upgradeWindow({ ...maxed, electric: 2 }, 'electric'))).toEqual(['missile 3', 'laser 2']);
    });

    it('the skip rule: the weapon that just got its +1 is never a card, so no quiz gives it a second step (5.5)', () => {
        // Cannon maxed, Drill 1-2 and Lightning 1 taken: the base step takes Rockets 1, and Rockets 2 is eligible at once.
        const after = levels({ cannon: 6, pierce: 2, electric: 1, missile: 1 });
        expect(steps(upgradeWindow(after))).toEqual(['missile 2', 'laser 1']);
        expect(steps(upgradeWindow(after, 'missile'))).toEqual(['laser 1', 'electric 2']);
    });

    it('a card not chosen stays at the front of the window', () => {
        const before = levels({ cannon: 3 });
        expect(steps(upgradeWindow(before))).toEqual(['pierce 1', 'missile 1']);
        const tookRockets = levels({ cannon: 4, missile: 1 });
        expect(steps(upgradeWindow(tookRockets))[0]).toBe('pierce 1');
    });

    it('over every loadout: up to 2 cards, each eligible, two different weapons, never the skipped one, in path order', () => {
        const bad: string[] = [];
        for (const owned of ALL) {
            for (const skip of [null, ...WEAPON_IDS]) {
                const window = upgradeWindow(owned, skip);
                const eligible = UPGRADE_PATH.filter(s => isEligible(owned, s) && s.weapon !== skip).slice(0, 2);
                const ok = window.length === eligible.length && window.every((s, i) => s === eligible[i])
                    && new Set(window.map(s => s.weapon)).size === window.length;
                if (!ok) bad.push(`${JSON.stringify(owned)} skip ${skip}: ${steps(window).join(', ')}`);
            }
        }
        expect(bad).toEqual([]);
    });

    it('is empty only when every weapon but the cannon (and the skipped one) is maxed', () => {
        expect(upgradeWindow({ ...MAX, cannon: 1 })).toEqual([]);
        expect(steps(upgradeWindow({ ...MAX, laser: 4 }))).toEqual(['laser 5']);
        expect(upgradeWindow({ ...MAX, laser: 4 }, 'laser')).toEqual([]);
    });
});

describe('mainStepOf and capsuleKindOf — the base step 1 right gives, and the icon on the capsule (6.1, 6.5 A)', () => {
    it('is the cannon until it is maxed, then the head of the path, then nothing (the capsule is a star)', () => {
        for (let cannon = 1; cannon < MAX.cannon; cannon++) {
            expect(mainStepOf(levels({ cannon, missile: 3 }))).toBe('cannon');
            expect(capsuleKindOf(levels({ cannon, missile: 3 }))).toBe('cannon');
        }
        expect(mainStepOf(levels({ cannon: 6 }))).toBe('pierce');
        expect(mainStepOf(levels({ cannon: 6, pierce: 1 }))).toBe('missile');
        expect(mainStepOf({ ...MAX, split: 2 })).toBe('split');
        expect(mainStepOf(MAX)).toBeNull();
        expect(capsuleKindOf(MAX)).toBe('star');
    });

    it('over every loadout: the cannon below its max, else the path head\'s weapon, else the star', () => {
        const bad: string[] = [];
        for (const owned of ALL) {
            const head = UPGRADE_PATH.find(s => isEligible(owned, s));
            const expected = owned.cannon < MAX.cannon ? 'cannon' : head ? head.weapon : null;
            if (mainStepOf(owned) !== expected || capsuleKindOf(owned) !== (expected ?? 'star')) bad.push(JSON.stringify(owned));
        }
        expect(bad).toEqual([]);
    });
});

describe('upgradePath — structure', () => {
    it('imports only the shared contract (the sim reads capsuleKindOf every drop)', () => {
        const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'upgradePath.ts'), 'utf-8');
        const imports = [...source.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map(m => m[1]);
        expect(imports).toEqual(['./types']);
    });
});
