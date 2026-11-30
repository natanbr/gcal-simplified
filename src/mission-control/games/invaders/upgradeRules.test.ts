import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    applyPick,
    applyUpgrade,
    continueVerdict,
    scoreStarQuiz,
    scoreUpgradeQuiz,
    upgradeVerdict,
} from './upgradeRules';
import { WEAPON_IDS, type UpgradeOutcome, type WeaponLevels } from './types';

/** Each weapon's max level, written out (table 2.5): the rules must read it from the track, not one shared max. */
const MAX: Readonly<WeaponLevels> = { cannon: 5, split: 5, pierce: 3, missile: 7, electric: 10, laser: 10 };

/** 'RWRR' → [true, false, true, true]: R = right on the first try, W = wrong. */
const res = (pattern: string): boolean[] => [...pattern].map(ch => ch === 'R');

/** Every R/W string of exactly `length` characters. */
function allPatterns(length: number): string[] {
    if (length === 0) return [''];
    return allPatterns(length - 1).flatMap(p => [`${p}R`, `${p}W`]);
}

const levels = (patch: Partial<WeaponLevels> = {}): WeaponLevels =>
    ({ cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0, ...patch });

const ALL_BELOW_MAX = ['cannon', 'split', 'pierce', 'missile', 'electric', 'laser'] as const;

describe('scoreUpgradeQuiz — every combination of four first-try answers (base loadout, split capsule)', () => {
    // Written out by hand on purpose: a loop that recomputed the rule would only test it against itself.
    // 1-2 right earns nothing (owner answer Q1, design-v2-weapons.md section 10).
    const TABLE: Record<string, UpgradeOutcome['kind']> = {
        RRRR: 'plus1-pick',
        RRRW: 'plus1', RRWR: 'plus1', RWRR: 'plus1',
        RRWW: 'none', RWRW: 'none', RWWR: 'none', RWWW: 'none',
        WRRR: 'none', WRRW: 'none', WRWR: 'none', WRWW: 'none',
        WWRR: 'none', WWRW: 'none', WWWR: 'none', WWWW: 'none',
    };

    it('covers all 16 patterns', () => {
        expect(Object.keys(TABLE).sort()).toEqual(allPatterns(4).sort());
    });

    for (const [pattern, kind] of Object.entries(TABLE)) {
        it(`${pattern} → ${kind}`, () => {
            expect(scoreUpgradeQuiz(res(pattern), 'split', levels()).kind).toBe(kind);
        });
    }
});

describe('the outcome table of design-v2-weapons.md section 7, row by row', () => {
    it('row 1: first wrong (the quiz stops), any capsule → none, nothing changes', () => {
        for (const capsule of WEAPON_IDS) expect(scoreUpgradeQuiz(res('W'), capsule, levels())).toEqual({ kind: 'none' });
        expect(scoreStarQuiz(res('W'), 7)).toEqual({ kind: 'none' });
        expect(applyUpgrade(levels({ split: 2 }), 'split', { kind: 'none' })).toEqual(levels({ split: 2 }));
    });

    it('row 2: first right, 1-2 right in all, a weapon or a star → none', () => {
        for (const pattern of ['RWWW', 'RRWW', 'RWRW', 'RWWR']) {
            expect(scoreUpgradeQuiz(res(pattern), 'laser', levels({ laser: 3 }))).toEqual({ kind: 'none' });
            expect(scoreStarQuiz(res(pattern), 7)).toEqual({ kind: 'none' });
        }
    });

    it('row 3: 3 right, a weapon not owned → plus1, and it joins at level 1', () => {
        const outcome = scoreUpgradeQuiz(res('RRWR'), 'missile', levels());
        expect(outcome).toEqual({ kind: 'plus1' });
        expect(applyUpgrade(levels(), 'missile', outcome)).toEqual(levels({ missile: 1 }));
    });

    it('row 4: 3 right, a weapon owned at n < max → plus1, n + 1', () => {
        const owned = levels({ electric: 6 });
        const outcome = scoreUpgradeQuiz(res('RRRW'), 'electric', owned);
        expect(outcome).toEqual({ kind: 'plus1' });
        expect(applyUpgrade(owned, 'electric', outcome)).toEqual(levels({ electric: 7 }));
    });

    it('row 5: 3 right, a weapon already at its max (weight 0, cannot happen) → plus1, unchanged', () => {
        const owned = levels({ pierce: MAX.pierce });
        const outcome = scoreUpgradeQuiz(res('RWRR'), 'pierce', owned);
        expect(outcome).toEqual({ kind: 'plus1' });
        expect(applyUpgrade(owned, 'pierce', outcome)).toEqual(owned);
    });

    it('row 6: 4 right, a weapon not owned → plus1-pick; choices = every weapon below its max after the +1, its own included', () => {
        const outcome = scoreUpgradeQuiz(res('RRRR'), 'laser', levels());
        expect(outcome).toEqual({ kind: 'plus1-pick', choices: ALL_BELOW_MAX });
        expect(applyUpgrade(levels(), 'laser', outcome)).toEqual(levels({ laser: 1 }));
    });

    it('row 7: 4 right, owned at n < max → plus1-pick with n + 1; a weapon the +1 maxes is not a choice', () => {
        const owned = levels({ cannon: 5, split: 4, pierce: 3 });
        const outcome = scoreUpgradeQuiz(res('RRRR'), 'split', owned);
        expect(outcome).toEqual({ kind: 'plus1-pick', choices: ['missile', 'electric', 'laser'] });
        expect(applyUpgrade(owned, 'split', outcome)).toEqual({ ...owned, split: 5 });
    });

    it('row 8: 4 right, and after the +1 nothing can grow → plus1 (no pick screen), weapon = max', () => {
        const owned = { ...MAX, laser: 9 };
        const outcome = scoreUpgradeQuiz(res('RRRR'), 'laser', owned);
        expect(outcome).toEqual({ kind: 'plus1' });
        expect(applyUpgrade(owned, 'laser', outcome)).toEqual(MAX);
    });

    it('row 9: the pick screen, a tile → that weapon +1 (not owned → 1)', () => {
        const choices = ALL_BELOW_MAX;
        expect(applyPick(levels({ laser: 1 }), 'missile', choices)).toEqual(levels({ laser: 1, missile: 1 }));
        expect(applyPick(levels({ laser: 1 }), 'laser', choices)).toEqual(levels({ laser: 2 }));
        expect(applyPick(levels({ cannon: 3 }), 'cannon', choices)).toEqual(levels({ cannon: 4 }));
    });

    it('row 10: the pick screen, "No thanks" (null) → unchanged', () => {
        const owned = levels({ laser: 1 });
        expect(applyPick(owned, null, ALL_BELOW_MAX)).toEqual(owned);
    });

    it('row 11: a star, first right and 3 right → star, 500 × level', () => {
        expect(scoreStarQuiz(res('RRWR'), 7)).toEqual({ kind: 'star', points: 3500 });
    });

    it('row 12: a star, 4 right → star, 1000 × level; never a pick', () => {
        expect(scoreStarQuiz(res('RRRR'), 7)).toEqual({ kind: 'star', points: 7000 });
    });
});

describe('scoreUpgradeQuiz and scoreStarQuiz — short, long and odd inputs', () => {
    it('nothing answered is none (no first right answer)', () => {
        expect(scoreUpgradeQuiz([], 'laser', levels())).toEqual({ kind: 'none' });
        expect(scoreStarQuiz([], 5)).toEqual({ kind: 'none' });
    });

    it('counts an unanswered question as not right', () => {
        expect(scoreUpgradeQuiz(res('RR'), 'laser', levels())).toEqual({ kind: 'none' });
        expect(scoreUpgradeQuiz(res('RRR'), 'laser', levels())).toEqual({ kind: 'plus1' });
        expect(scoreStarQuiz(res('RRR'), 2)).toEqual({ kind: 'star', points: 1000 });
    });

    it('ignores answers past the fourth', () => {
        expect(scoreUpgradeQuiz(res('RWWWRRR'), 'laser', levels())).toEqual({ kind: 'none' });
        expect(scoreUpgradeQuiz(res('RRRWR'), 'laser', levels())).toEqual({ kind: 'plus1' });
        expect(scoreUpgradeQuiz(res('RRRRW'), 'laser', levels()).kind).toBe('plus1-pick');
        expect(scoreStarQuiz(res('RRRWR'), 1)).toEqual({ kind: 'star', points: 500 });
    });

    it('the star level is capped at 20 and a bad level counts as level 1', () => {
        expect(scoreStarQuiz(res('RRRR'), 20)).toEqual({ kind: 'star', points: 20000 });
        expect(scoreStarQuiz(res('RRRR'), 35)).toEqual({ kind: 'star', points: 20000 });
        for (const bad of [0, -4, Number.NaN, Number.POSITIVE_INFINITY]) {
            expect(scoreStarQuiz(res('RRRR'), bad), String(bad)).toEqual({ kind: 'star', points: 1000 });
        }
        expect(scoreStarQuiz(res('RRRW'), 6.7)).toEqual({ kind: 'star', points: 3000 });
    });

    it('scores a weapon at a repaired level: a nonsense loadout never yields a maxed weapon as a choice', () => {
        const bad: WeaponLevels = { cannon: 0, split: -3, pierce: 9, missile: 2.7, electric: Number.NaN, laser: 99 };
        const outcome = scoreUpgradeQuiz(res('RRRR'), 'split', bad);
        expect(outcome).toEqual({ kind: 'plus1-pick', choices: ['cannon', 'split', 'missile', 'electric'] });
    });
});

describe('applyUpgrade and applyPick', () => {
    it('return a new object, never the input, and never mutate it', () => {
        const owned = Object.freeze(levels({ split: 2 }));
        const outcomes: UpgradeOutcome[] = [
            { kind: 'none' }, { kind: 'plus1' }, { kind: 'plus1-pick', choices: ['laser'] }, { kind: 'star', points: 500 },
        ];
        for (const outcome of outcomes) expect(applyUpgrade(owned, 'split', outcome)).not.toBe(owned);
        expect(applyPick(owned, 'laser', ['laser'])).not.toBe(owned);
        expect(applyPick(owned, null, ['laser'])).not.toBe(owned);
        expect(owned).toEqual(levels({ split: 2 }));
    });

    it('a star never changes the weapons', () => {
        const owned = levels({ split: 2, laser: 4 });
        expect(applyUpgrade(owned, 'split', { kind: 'star', points: 1000 })).toEqual(owned);
    });

    it('a pick outside the choices is ignored', () => {
        const owned = levels({ laser: 1 });
        expect(applyPick(owned, 'cannon', ['laser', 'missile'])).toEqual(owned);
        expect(applyPick(owned, 'missile', [])).toEqual(owned);
    });

    it('a pick never goes past its weapon\'s max, even from stale choices', () => {
        expect(applyPick(levels({ pierce: 3 }), 'pierce', ['pierce'])).toEqual(levels({ pierce: 3 }));
        expect(applyPick(levels({ electric: 9 }), 'electric', ['electric'])).toEqual(levels({ electric: 10 }));
    });

    it('repairs a bad level instead of passing it on: never negative, never above its max, cannon at least 1', () => {
        const bad: WeaponLevels = { cannon: 0, split: -3, pierce: 9, missile: 2.7, electric: Number.NaN, laser: 99 };
        const repaired = { cannon: 1, split: 0, pierce: 3, missile: 2, electric: 0, laser: 10 };
        expect(applyUpgrade(bad, 'split', { kind: 'none' })).toEqual(repaired);
        expect(applyUpgrade(bad, 'split', { kind: 'plus1' })).toEqual({ ...repaired, split: 1 });
        expect(applyUpgrade(bad, 'missile', { kind: 'plus1' })).toEqual({ ...repaired, missile: 3 });
        expect(applyPick(bad, null, [])).toEqual(repaired);
        expect(applyPick(bad, 'electric', ['electric'])).toEqual({ ...repaired, electric: 1 });
    });

    // 39 upgrades from the start loadout (D12): the best outcome plus its pick reaches the full tree, never past it.
    it('stays in range over a long run of 4-of-4 quizzes and picks, and maxes every track', () => {
        let owned = levels();
        for (let i = 0; i < 40; i++) {
            const weapon = WEAPON_IDS[i % WEAPON_IDS.length];
            const outcome = scoreUpgradeQuiz(res('RRRR'), weapon, owned);
            owned = applyUpgrade(owned, weapon, outcome);
            if (outcome.kind === 'plus1-pick') owned = applyPick(owned, outcome.choices[i % outcome.choices.length], outcome.choices);
            for (const id of WEAPON_IDS) {
                expect(owned[id]).toBeGreaterThanOrEqual(id === 'cannon' ? 1 : 0);
                expect(owned[id]).toBeLessThanOrEqual(MAX[id]);
            }
        }
        expect(owned).toEqual(MAX);
        expect(scoreUpgradeQuiz(res('RRRR'), 'laser', owned)).toEqual({ kind: 'plus1' });
    });
});

describe('continueVerdict — 3 of 4 right buys another round', () => {
    const TABLE: Record<string, ReturnType<typeof continueVerdict>> = {
        '': 'pending', R: 'pending', W: 'pending',
        RR: 'pending', RW: 'pending', WR: 'pending', WW: 'failed',
        RRR: 'passed', RRW: 'pending', RWR: 'pending', WRR: 'pending',
        RWW: 'failed', WRW: 'failed',
        RRWR: 'passed', RWRR: 'passed', WRRR: 'passed',
        RRWW: 'failed', RWRW: 'failed', WRRW: 'failed', RWWR: 'failed',
    };

    for (const [pattern, verdict] of Object.entries(TABLE)) {
        it(`'${pattern}' → ${verdict}`, () => {
            expect(continueVerdict(res(pattern))).toBe(verdict);
        });
    }

    it('four answers always settle it, and passing means at least 3 right', () => {
        for (const pattern of allPatterns(4)) {
            const right = [...pattern].filter(ch => ch === 'R').length;
            expect(continueVerdict(res(pattern))).toBe(right >= 3 ? 'passed' : 'failed');
        }
    });

    it('ignores answers past the fourth', () => {
        expect(continueVerdict(res('RWRWRRR'))).toBe('failed');
    });
});

describe('upgradeVerdict — stop at a first-question miss, else all four', () => {
    it.each([
        ['', 'pending'], ['R', 'pending'], ['RW', 'pending'], ['RWW', 'pending'],
        ['W', 'stopped'], ['WRRR', 'stopped'],
        ['RRRR', 'done'], ['RWWW', 'done'], ['RRRRR', 'done'],
    ])('%j → %s', (pattern, verdict) => {
        expect(upgradeVerdict(res(pattern))).toBe(verdict);
    });
});

describe('upgradeRules — structure', () => {
    // The pin was './types' alone until WP4; the star's points and the level cap live in config.ts,
    // which holds data only (sim-boundary.test.ts: "config.ts declares no function"), so the rules stay pure.
    it('is pure game logic: it imports only the shared contract and the data-only config', () => {
        const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'upgradeRules.ts'), 'utf-8');
        const imports = [...source.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map(m => m[1]);
        expect(imports.sort()).toEqual(['./config', './types']);
        expect(source).not.toMatch(/\bimport\s*\(|\brequire\s*\(/);
    });
});
