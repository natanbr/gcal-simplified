import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    applyPick,
    applyUpgrade,
    bonusChoices,
    continueVerdict,
    scoreStarQuiz,
    scoreUpgradeQuiz,
    upgradeVerdict,
} from './upgradeRules';
import { WEAPON_IDS, type UpgradeOutcome, type WeaponLevels } from './types';

/** Each weapon's max level, written out (table 2.5): the rules must read it from the track, not one shared max. */
const MAX: Readonly<WeaponLevels> = { cannon: 6, split: 3, pierce: 3, missile: 5, electric: 5, laser: 5 };

/** 'RWRR' → [true, false, true, true]: R = right on the first try, W = wrong. */
const res = (pattern: string): boolean[] => [...pattern].map(ch => ch === 'R');

/** Every R/W string of exactly `length` characters. */
function allPatterns(length: number): string[] {
    if (length === 0) return [''];
    return allPatterns(length - 1).flatMap(p => [`${p}R`, `${p}W`]);
}

const levels = (patch: Partial<WeaponLevels> = {}): WeaponLevels =>
    ({ cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0, ...patch });

/** Every loadout a game can hold: each weapon at 0..max, the cannon at 1..max (20 736). */
function everyLoadout(): WeaponLevels[] {
    let out: WeaponLevels[] = [levels()];
    for (const id of WEAPON_IDS) {
        out = out.flatMap(base => Array.from({ length: MAX[id] + 1 }, (_, n) => n)
            .filter(n => id !== 'cannon' || n >= 1).map(n => ({ ...base, [id]: n })));
    }
    return out;
}

describe('scoreUpgradeQuiz — every combination of four first-try answers (the start loadout)', () => {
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
            expect(scoreUpgradeQuiz(res(pattern), levels()).kind).toBe(kind);
        });
    }
});

describe('the v4 rule of review-brief-v2.md 6.1, row by row', () => {
    it('first wrong (the quiz stops) → none, nothing changes', () => {
        expect(scoreUpgradeQuiz(res('W'), levels())).toEqual({ kind: 'none' });
        expect(scoreUpgradeQuiz(res('WRRR'), levels({ cannon: 6 }))).toEqual({ kind: 'none' });
        expect(scoreStarQuiz(res('W'), 7)).toEqual({ kind: 'none' });
        expect(applyUpgrade(levels({ split: 2 }), { kind: 'none' })).toEqual(levels({ split: 2 }));
    });

    it('first right, 1-2 right in all, a weapon or a star → none', () => {
        for (const pattern of ['RWWW', 'RRWW', 'RWRW', 'RWWR']) {
            expect(scoreUpgradeQuiz(res(pattern), levels({ laser: 3 }))).toEqual({ kind: 'none' });
            expect(scoreStarQuiz(res(pattern), 7)).toEqual({ kind: 'none' });
        }
    });

    it('3 right → +1 on the Power Cannon, whatever else is owned, until the cannon is maxed', () => {
        for (let cannon = 1; cannon < MAX.cannon; cannon++) {
            const owned = levels({ cannon, missile: 2, laser: 1 });
            const outcome = scoreUpgradeQuiz(res('RRWR'), owned);
            expect(outcome).toEqual({ kind: 'plus1', weapon: 'cannon' });
            expect(applyUpgrade(owned, outcome)).toEqual({ ...owned, cannon: cannon + 1 });
        }
    });

    it('3 right, the cannon maxed → +1 on the head of the path (a weapon not owned joins at level 1)', () => {
        const outcome = scoreUpgradeQuiz(res('RRRW'), levels({ cannon: 6 }));
        expect(outcome).toEqual({ kind: 'plus1', weapon: 'pierce' });
        expect(applyUpgrade(levels({ cannon: 6 }), outcome)).toEqual(levels({ cannon: 6, pierce: 1 }));
        const later = levels({ cannon: 6, pierce: 2, missile: 2, electric: 1, laser: 1 });
        expect(scoreUpgradeQuiz(res('RWRR'), later)).toEqual({ kind: 'plus1', weapon: 'electric' });
    });

    it('3 or 4 right with everything maxed → none: that capsule is a star, scored by scoreStarQuiz', () => {
        expect(scoreUpgradeQuiz(res('RRRW'), MAX)).toEqual({ kind: 'none' });
        expect(scoreUpgradeQuiz(res('RRRR'), MAX)).toEqual({ kind: 'none' });
    });

    it('4 right → the same +1, then 1 of the first 2 eligible path entries (table 6.3, first row)', () => {
        const outcome = scoreUpgradeQuiz(res('RRRR'), levels());
        expect(outcome).toEqual({ kind: 'plus1-pick', weapon: 'cannon', choices: ['pierce', 'missile'] });
        expect(applyUpgrade(levels(), outcome)).toEqual(levels({ cannon: 2 }));
    });

    it('4 right, the cannon maxed: the window skips the weapon that just got the +1 (table 6.3, fifth row)', () => {
        const owned = levels({ cannon: 6, pierce: 2, missile: 2, electric: 1, laser: 1 });
        const outcome = scoreUpgradeQuiz(res('RRRR'), owned);
        expect(outcome).toEqual({ kind: 'plus1-pick', weapon: 'electric', choices: ['missile', 'laser'] });
    });

    it('4 right with one eligible entry left → 1 card; with none → plus1, no pick screen', () => {
        expect(scoreUpgradeQuiz(res('RRRR'), { ...MAX, cannon: 5, laser: 4 }))
            .toEqual({ kind: 'plus1-pick', weapon: 'cannon', choices: ['laser'] });
        expect(scoreUpgradeQuiz(res('RRRR'), { ...MAX, cannon: 5 })).toEqual({ kind: 'plus1', weapon: 'cannon' });
        expect(scoreUpgradeQuiz(res('RRRR'), { ...MAX, laser: 4 })).toEqual({ kind: 'plus1', weapon: 'laser' });
    });

    it('the pick screen: a card → that weapon +1 (not owned → 1); "No thanks" (null) → unchanged', () => {
        const owned = levels({ cannon: 2 });
        expect(applyPick(owned, 'missile', ['pierce', 'missile'])).toEqual(levels({ cannon: 2, missile: 1 }));
        expect(applyPick(owned, 'pierce', ['pierce', 'missile'])).toEqual(levels({ cannon: 2, pierce: 1 }));
        expect(applyPick(owned, null, ['pierce', 'missile'])).toEqual(owned);
    });

    it('a star: 3 right → 500 × level, 4 right → 1000 × level; never a pick', () => {
        expect(scoreStarQuiz(res('RRWR'), 7)).toEqual({ kind: 'star', points: 3500 });
        expect(scoreStarQuiz(res('RRRR'), 7)).toEqual({ kind: 'star', points: 7000 });
    });
});

describe('the rockets regression (review-brief-v2.md 5.5 test a): no quiz gives one weapon two steps', () => {
    it('over every loadout, 4 right then any card or "No thanks": each weapon rises at most once, never past its max', () => {
        const bad: string[] = [];
        for (const owned of everyLoadout()) {
            const outcome = scoreUpgradeQuiz(res('RRRR'), owned);
            if (outcome.kind === 'none') continue;
            if (outcome.kind !== 'plus1' && outcome.kind !== 'plus1-pick') { bad.push(`${JSON.stringify(owned)}: ${outcome.kind}`); continue; }
            const after = applyUpgrade(owned, outcome);
            const picks = outcome.kind === 'plus1-pick' ? [null, ...outcome.choices] : [null];
            if (outcome.kind === 'plus1-pick' && outcome.choices.includes(outcome.weapon)) bad.push(`${JSON.stringify(owned)}: card ${outcome.weapon}`);
            for (const pick of picks) {
                const end = outcome.kind === 'plus1-pick' ? applyPick(after, pick, outcome.choices) : after;
                for (const id of WEAPON_IDS) {
                    const rise = end[id] - owned[id];
                    if (rise < 0 || rise > 1 || end[id] > MAX[id]) bad.push(`${JSON.stringify(owned)} pick ${pick}: ${id} ${owned[id]} → ${end[id]}`);
                }
            }
        }
        expect(bad).toEqual([]);
    });

    it('the first Rockets as the 3/4 step: the 4/4 cards never offer Rockets 2 (they would without the skip)', () => {
        const owned = levels({ cannon: 6, pierce: 2, electric: 1 });
        const outcome = scoreUpgradeQuiz(res('RRRR'), owned);
        expect(outcome).toEqual({ kind: 'plus1-pick', weapon: 'missile', choices: ['laser', 'electric'] });
        if (outcome.kind !== 'plus1-pick') return;
        for (const pick of [null, ...outcome.choices]) expect(applyPick(applyUpgrade(owned, outcome), pick, outcome.choices).missile).toBe(1);
    });

    it('a Rockets card taken on a 4/4 is one step: Rockets 1, never 2', () => {
        const outcome = scoreUpgradeQuiz(res('RRRR'), levels());
        expect(outcome.kind === 'plus1-pick' && outcome.choices).toEqual(['pierce', 'missile']);
        if (outcome.kind !== 'plus1-pick') return;
        expect(applyPick(applyUpgrade(levels(), outcome), 'missile', outcome.choices)).toEqual(levels({ cannon: 2, missile: 1 }));
    });
});

describe('bonusChoices — what a 4/4 would offer, for the quiz title', () => {
    it('is the window after the 3/4 step, without that step\'s weapon; empty once nothing is left', () => {
        expect(bonusChoices(levels())).toEqual(['pierce', 'missile']);
        expect(bonusChoices(levels({ cannon: 6, pierce: 2, missile: 2, electric: 1, laser: 1 }))).toEqual(['missile', 'laser']);
        expect(bonusChoices({ ...MAX, cannon: 5 })).toEqual([]);
        expect(bonusChoices(MAX)).toEqual([]);
    });

    it('over every loadout, is exactly the choices a 4/4 offers', () => {
        const bad: string[] = [];
        for (const owned of everyLoadout()) {
            const outcome = scoreUpgradeQuiz(res('RRRR'), owned);
            const offered = outcome.kind === 'plus1-pick' ? outcome.choices.join() : '';
            if (bonusChoices(owned).join() !== offered) bad.push(JSON.stringify(owned));
        }
        expect(bad).toEqual([]);
    });
});

describe('scoreUpgradeQuiz and scoreStarQuiz — short, long and odd inputs', () => {
    it('nothing answered is none (no first right answer)', () => {
        expect(scoreUpgradeQuiz([], levels())).toEqual({ kind: 'none' });
        expect(scoreStarQuiz([], 5)).toEqual({ kind: 'none' });
    });

    it('counts an unanswered question as not right', () => {
        expect(scoreUpgradeQuiz(res('RR'), levels())).toEqual({ kind: 'none' });
        expect(scoreUpgradeQuiz(res('RRR'), levels())).toEqual({ kind: 'plus1', weapon: 'cannon' });
        expect(scoreStarQuiz(res('RRR'), 2)).toEqual({ kind: 'star', points: 1000 });
    });

    it('ignores answers past the fourth', () => {
        expect(scoreUpgradeQuiz(res('RWWWRRR'), levels())).toEqual({ kind: 'none' });
        expect(scoreUpgradeQuiz(res('RRRWR'), levels())).toEqual({ kind: 'plus1', weapon: 'cannon' });
        expect(scoreUpgradeQuiz(res('RRRRW'), levels()).kind).toBe('plus1-pick');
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

    it('scores a repaired loadout: a nonsense one never yields a maxed weapon, nor a step that skips a level', () => {
        const bad: WeaponLevels = { cannon: 9, split: -3, pierce: 9, missile: 2.7, electric: Number.NaN, laser: 99 };
        // Repaired: cannon 6, split 0, pierce 3, missile 2, electric 0, laser 5. Head: Lightning 1; then Rockets 3 · Split 1.
        expect(scoreUpgradeQuiz(res('RRRR'), bad)).toEqual({ kind: 'plus1-pick', weapon: 'electric', choices: ['missile', 'split'] });
    });
});

describe('applyUpgrade and applyPick', () => {
    it('return a new object, never the input, and never mutate it', () => {
        const owned = Object.freeze(levels({ split: 2 }));
        const outcomes: UpgradeOutcome[] = [
            { kind: 'none' }, { kind: 'plus1', weapon: 'cannon' }, { kind: 'plus1-pick', weapon: 'cannon', choices: ['laser'] },
            { kind: 'star', points: 500 },
        ];
        for (const outcome of outcomes) expect(applyUpgrade(owned, outcome)).not.toBe(owned);
        expect(applyPick(owned, 'laser', ['laser'])).not.toBe(owned);
        expect(applyPick(owned, null, ['laser'])).not.toBe(owned);
        expect(owned).toEqual(levels({ split: 2 }));
    });

    it('a star never changes the weapons', () => {
        const owned = levels({ split: 2, laser: 4 });
        expect(applyUpgrade(owned, { kind: 'star', points: 1000 })).toEqual(owned);
    });

    it('a pick outside the choices is ignored', () => {
        const owned = levels({ laser: 1 });
        expect(applyPick(owned, 'cannon', ['laser', 'missile'])).toEqual(owned);
        expect(applyPick(owned, 'missile', [])).toEqual(owned);
    });

    it('a pick never goes past its weapon\'s max, even from stale choices', () => {
        expect(applyPick(levels({ pierce: 3 }), 'pierce', ['pierce'])).toEqual(levels({ pierce: 3 }));
        expect(applyPick(levels({ electric: 4 }), 'electric', ['electric'])).toEqual(levels({ electric: 5 }));
    });

    it('repairs a bad level instead of passing it on: never negative, never above its max, cannon at least 1', () => {
        const bad: WeaponLevels = { cannon: 0, split: -3, pierce: 9, missile: 2.7, electric: Number.NaN, laser: 99 };
        const repaired = { cannon: 1, split: 0, pierce: 3, missile: 2, electric: 0, laser: 5 };
        expect(applyUpgrade(bad, { kind: 'none' })).toEqual(repaired);
        expect(applyUpgrade(bad, { kind: 'plus1', weapon: 'split' })).toEqual({ ...repaired, split: 1 });
        expect(applyUpgrade(bad, { kind: 'plus1', weapon: 'missile' })).toEqual({ ...repaired, missile: 3 });
        expect(applyPick(bad, null, [])).toEqual(repaired);
        expect(applyPick(bad, 'electric', ['electric'])).toEqual({ ...repaired, electric: 1 });
    });

    // 26 steps from the start loadout: 5 for the cannon, 21 on the path. 4 right and the first card each time is 2 a quiz.
    it('4 of 4 and the first card every time maxes every track in 13 quizzes, in the order of the path', () => {
        let owned = levels();
        const taken: string[] = [];
        for (let quiz = 1; quiz <= 13; quiz++) {
            const outcome = scoreUpgradeQuiz(res('RRRR'), owned);
            expect(outcome.kind, `quiz ${quiz}`).toBe('plus1-pick');
            if (outcome.kind !== 'plus1-pick') return;
            owned = applyPick(applyUpgrade(owned, outcome), outcome.choices[0], outcome.choices);
            taken.push(`${outcome.weapon}+${outcome.choices[0]}`);
        }
        expect(owned).toEqual(MAX);
        expect(taken.slice(0, 6)).toEqual([
            'cannon+pierce', 'cannon+missile', 'cannon+electric', 'cannon+pierce', 'cannon+missile', 'laser+electric',
        ]);
        expect(scoreUpgradeQuiz(res('RRRR'), owned)).toEqual({ kind: 'none' });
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
    // v4 adds the upgrade path, itself pure (it imports './types' only: upgradePath.test.ts).
    it('is pure game logic: it imports only the shared contract, the data-only config and the upgrade path', () => {
        const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'upgradeRules.ts'), 'utf-8');
        const imports = [...source.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map(m => m[1]);
        expect(imports.sort()).toEqual(['./config', './types', './upgradePath']);
        expect(source).not.toMatch(/\bimport\s*\(|\brequire\s*\(/);
    });
});
