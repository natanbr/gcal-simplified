// The words the child reads: weapon names, the tile text of every level (table 3), and the quiz result lines (section 7).
import { describe, expect, it } from 'vitest';
import { WEAPON_IDS, WEAPON_TRACK, type WeaponLevels } from './types';
import {
    CONTINUE_QUIZ_TITLE, WEAPON_INFO, ownedLevel, stepText, upgradeBonusLine, upgradeQuizHint, upgradeQuizTitle,
    upgradeResultLine, upgradeRunHint,
} from './weaponInfo';
import { UPGRADE_PATH } from './upgradePath';

const BASE: WeaponLevels = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };
const MAX: WeaponLevels = { cannon: 6, split: 3, pierce: 3, missile: 5, electric: 5, laser: 5 };
const res = (pattern: string): boolean[] => [...pattern].map(ch => ch === 'R');

describe('WEAPON_INFO', () => {
    it('names all six weapons, each name once', () => {
        expect(Object.keys(WEAPON_INFO).sort()).toEqual([...WEAPON_IDS].sort());
        for (const id of WEAPON_IDS) expect(WEAPON_INFO[id].name.length, id).toBeGreaterThan(0);
        expect(new Set(WEAPON_IDS.map(id => WEAPON_INFO[id].name)).size).toBe(WEAPON_IDS.length);
    });

    it('has one tile text per level of each v4 track (review-brief-v2 6.2 and 7.2)', () => {
        expect(WEAPON_INFO.cannon.steps).toEqual(['Bolt', 'Faster bolt', 'Bigger bolt', 'Bigger bolt', 'Faster bolt', 'Mega bolt']);
        expect(WEAPON_INFO.split.steps).toEqual(['Split ×2', 'Split ×3', 'Split ×4']);
        expect(WEAPON_INFO.pierce.steps).toEqual(['Drill 1', 'Drill 2', 'Drill 3']);
        expect(WEAPON_INFO.missile.steps).toEqual(['Rocket', 'Rockets ×2', 'Aim', 'Rockets ×3', 'Freeze']);
        expect(WEAPON_INFO.electric.steps).toEqual(['Zap', 'Jump +1', 'Stronger zap', 'Jump +1', 'Jump +1']);
        expect(WEAPON_INFO.laser.steps).toEqual(['Laser', 'Thicker beam', 'Beam ×2', 'Thicker beam', 'Beam ×3']);
        for (const id of WEAPON_IDS) expect(WEAPON_INFO[id].steps, id).toHaveLength(WEAPON_TRACK[id].length);
    });
});

describe('stepText', () => {
    it('is the text of a level, clamped to the track; level 0 has none', () => {
        expect(stepText('missile', 3)).toBe('Aim');
        expect(stepText('laser', 5)).toBe('Beam ×3');
        expect(stepText('laser', 14)).toBe('Beam ×3');
        expect(stepText('pierce', 0)).toBe('');
        expect(stepText('pierce', Number.NaN)).toBe('');
    });
});

describe('ownedLevel', () => {
    it('repairs a level to the weapon\'s own track: lightning up to 5, pierce up to 3, the cannon at least 1', () => {
        expect(ownedLevel({ ...BASE, electric: 4 }, 'electric')).toBe(4);
        expect(ownedLevel({ ...BASE, electric: 12 }, 'electric')).toBe(5);
        expect(ownedLevel({ ...BASE, pierce: 7 }, 'pierce')).toBe(3);
        expect(ownedLevel({ ...BASE, cannon: 0 }, 'cannon')).toBe(1);
    });
});

describe('quiz titles — one line on the quiz card, or the card does not fit a 1280 x 720 screen', () => {
    // Measured in Chromium at a 1280 x 720 CSS viewport (2026-11-28): the game area is 580 px tall and the
    // card's title line 365 px wide (18 px Nunito 900). '⭐ Star capsule: answer for bonus points!' (40
    // characters, 409 px) took two lines and made the numeric quiz card 606 px tall: 14 px cut off at the
    // top and at the bottom. With a one-line title and the hint the card is 579 px. jsdom has no layout, so
    // the length stands in for the width; the budget is the longest title measured on one line,
    // CONTINUE_QUIZ_TITLE (31 characters, 301 px).
    // v4 (2026-11-30): review-brief-v2 6.5's title, "🧪 Power-up: Power Cannon +1 · all 4 right: choose Drill
    // Shot or Rockets", is 639 px (re-measured in the desktop app's Chromium pane, Nunito from Google Fonts, where
    // CONTINUE_QUIZ_TITLE is 275 px and the star line above 365 px): two lines. So the title names the base step
    // alone, and the bonus has the hint's line (upgradeQuizHint, then upgradeRunHint).
    const ONE_LINE_CHARS = 31;

    it.each([...WEAPON_IDS, 'star'] as const)('the %s capsule\'s title fits one line', capsule => {
        expect(upgradeQuizTitle(capsule).length).toBeLessThanOrEqual(ONE_LINE_CHARS);
    });

    it('the continue quiz\'s title fits one line', () => {
        expect(CONTINUE_QUIZ_TITLE.length).toBeLessThanOrEqual(ONE_LINE_CHARS);
    });

    it('names the base step (what 1 right gives) on a weapon capsule, and the bonus on a star', () => {
        expect(upgradeQuizTitle('cannon')).toBe('🧪 Power-up: Power Cannon +1');
        expect(upgradeQuizTitle('pierce')).toBe('🧪 Power-up: Drill Shot +1');
        expect(upgradeQuizTitle('star')).toMatch(/^⭐ Star capsule: .*bonus points!$/);
    });
});

// The hint's line: measured as the titles above (2026-11-30, 18 px Nunito 800, the hint's font): the longest line
// then, 'All 4 right: Split Shot or Laser Beam!' (38 characters), was 316 px. Scaled by the largest gap between the
// pane and the 2026-11-28 measurement (409 / 365 for the star line) it is 354 px: one line of 365.
// Re-measured 2026-12-01 in the same pane (that line 315.8 px): '1 right: power-up! 3 right: one more!' 311.2 px,
// '1 right: points! 3 right: more points!' 303.4 px, '3 right: Laser Beam or Split Shot!' 285.3 px.
// 2026-12-02, same pane, the reference line again 315.8 px: the longest card line, '3 right: Laser Beam or Split Shot
// too!', is 318.6 px (357 px scaled as above: one line of 365); 'Power-up won!' 129.9 px, '3 right: more points!' 173.6
// px. 'Power-up won! 3 right: Drill Shot or Rockets too!' is 418.5 px, two lines: the run hint names the cards or what
// is won, never both.
const HINT_LINE_CHARS = 38;

describe('upgradeQuizHint — what 1 and 3 right earn, under the title on the first question (owner, 2026-12-01)', () => {
    it('a weapon capsule: the power-up and one more; only the power-up when no card is left to offer', () => {
        expect(upgradeQuizHint('cannon', BASE)).toBe('1 right: power-up! 3 right: one more!');
        expect(upgradeQuizHint('pierce', { ...BASE, cannon: 6 })).toBe('1 right: power-up! 3 right: one more!');
        expect(upgradeQuizHint('cannon', { ...MAX, cannon: 5 })).toBe('1 right: power-up!');
    });

    it('a star capsule: points, and more points', () => {
        expect(upgradeQuizHint('star', MAX)).toBe('1 right: points! 3 right: more points!');
    });

    it('every hint fits one line', () => {
        for (const capsule of [...WEAPON_IDS, 'star'] as const) {
            for (const owned of [BASE, { ...MAX, cannon: 5 }]) {
                const hint = upgradeQuizHint(capsule, owned);
                expect(hint.length, hint).toBeLessThanOrEqual(HINT_LINE_CHARS);
            }
        }
    });
});

describe('upgradeBonusLine — the cards 3 right adds, on the hint\'s line of the quiz card', () => {
    it('names the cards, in addition to the power-up: two, one, or none (no line)', () => {
        expect(upgradeBonusLine(BASE)).toBe('3 right: Drill Shot or Rockets too!');
        expect(upgradeBonusLine({ ...BASE, cannon: 6, pierce: 2, missile: 2, electric: 1, laser: 1 }))
            .toBe('3 right: Rockets or Laser Beam too!');
        expect(upgradeBonusLine({ ...MAX, cannon: 5, laser: 4 })).toBe('3 right: Laser Beam too!');
        expect(upgradeBonusLine({ ...MAX, cannon: 5 })).toBeUndefined();
        expect(upgradeBonusLine(MAX)).toBeUndefined();
    });

    it('every pair of path weapons fits one line', () => {
        const weapons = [...new Set(UPGRADE_PATH.map(s => s.weapon))];
        for (const a of weapons) {
            for (const b of weapons) {
                if (a === b) continue;
                const line = `3 right: ${WEAPON_INFO[a].name} or ${WEAPON_INFO[b].name} too!`;
                expect(line.length, line).toBeLessThanOrEqual(HINT_LINE_CHARS);
            }
        }
    });
});

/** Every run still going: 1-3 answers so far (the 4th ends it). */
const RUNS = ['R', 'W', 'RR', 'RW', 'WR', 'WW', 'RRR', 'RRW', 'RWR', 'RWW', 'WRR', 'WRW', 'WWR', 'WWW'];

describe('upgradeRunHint — the hint\'s line from the second question on: what the answers so far still can earn, or have won', () => {
    const CARDS = '3 right: Drill Shot or Rockets too!';
    it.each([
        ['R', CARDS], ['W', CARDS], ['RR', CARDS], ['RW', CARDS], ['WR', CARDS], ['WW', '1 right: power-up!'],
        ['RRR', CARDS], ['RRW', CARDS], ['RWR', CARDS], ['RWW', 'Power-up won!'],
        ['WRR', CARDS], ['WRW', 'Power-up won!'], ['WWR', 'Power-up won!'], ['WWW', '1 right: power-up!'],
    ])('a weapon capsule, %s so far: %s', (pattern, line) => {
        expect(upgradeRunHint(res(pattern), 'cannon', BASE)).toBe(line);
    });

    it('no card left to offer: what 1 right earns until one is right, then that it is won', () => {
        const owned = { ...MAX, cannon: 5 };
        for (const pattern of ['W', 'WW', 'WWW']) expect(upgradeRunHint(res(pattern), 'cannon', owned), pattern).toBe('1 right: power-up!');
        for (const pattern of ['R', 'WR', 'RWW', 'RRR']) expect(upgradeRunHint(res(pattern), 'cannon', owned), pattern).toBe('Power-up won!');
    });

    it('a star capsule: more points while 3 right can be reached, else what 1 right earns or that the points are won', () => {
        for (const pattern of ['R', 'W', 'RW', 'RRW']) expect(upgradeRunHint(res(pattern), 'star', MAX), pattern).toBe('3 right: more points!');
        for (const pattern of ['WW', 'WWW']) expect(upgradeRunHint(res(pattern), 'star', MAX), pattern).toBe('1 right: points!');
        for (const pattern of ['RWW', 'WWR']) expect(upgradeRunHint(res(pattern), 'star', MAX), pattern).toBe('Points won!');
    });

    it('is empty once all 4 are answered: the result line stands alone', () => {
        for (const pattern of ['RRRR', 'WWWW', 'RWWW']) expect(upgradeRunHint(res(pattern), 'cannon', BASE), pattern).toBeUndefined();
        expect(upgradeRunHint(res('RRRR'), 'star', MAX)).toBeUndefined();
    });

    it('every run hint fits one line', () => {
        const loadouts = [BASE, { ...BASE, cannon: 6, pierce: 2, missile: 2, electric: 1, laser: 1 }, { ...MAX, cannon: 5, laser: 4 }, { ...MAX, cannon: 5 }];
        for (const capsule of [...WEAPON_IDS, 'star'] as const) {
            for (const owned of loadouts) {
                for (const pattern of RUNS) {
                    const line = upgradeRunHint(res(pattern), capsule, owned) ?? '';
                    expect(line.length, `${capsule} ${pattern}: ${line}`).toBeGreaterThan(0);
                    expect(line.length, line).toBeLessThanOrEqual(HINT_LINE_CHARS);
                }
            }
        }
    });
});

describe('upgradeResultLine — one line per row of the outcome table (owner\'s rule, 2026-12-01)', () => {
    it('0 right says the capsule fizzled and that the next one counts (a star too)', () => {
        expect(upgradeResultLine(res('WWWW'), 'split', BASE, 1)).toBe('Oh no, the capsule fizzled! Catch the next one!');
        expect(upgradeResultLine(res('WWWW'), 'star', MAX, 18)).toBe('Oh no, the capsule fizzled! Catch the next one!');
    });

    it('1 or 2 right: the Power Cannon +1 and its new level\'s tile text, until it is maxed (a first miss too)', () => {
        expect(upgradeResultLine(res('WRWW'), 'cannon', BASE, 1)).toBe('Power Cannon +1: Faster bolt!');
        expect(upgradeResultLine(res('RWWR'), 'cannon', { ...BASE, cannon: 5, laser: 2 }, 6)).toBe('Power Cannon +1: Mega bolt!');
    });

    it('1 or 2 right, the cannon maxed: the path head; a new weapon joins the ship', () => {
        expect(upgradeResultLine(res('RWWW'), 'pierce', { ...BASE, cannon: 6 }, 7)).toBe('Drill Shot joins your ship!');
        const owned = { ...BASE, cannon: 6, pierce: 2, missile: 2, electric: 2, laser: 1 };
        expect(upgradeResultLine(res('WWRR'), 'missile', owned, 9)).toBe('Rockets +1: Aim!');
    });

    it('3 or 4 right with a card to offer asks the child to pick one more', () => {
        for (const pattern of ['WRRR', 'RRRW', 'RRRR']) {
            expect(upgradeResultLine(res(pattern), 'cannon', BASE, 1), pattern).toBe('Great job! Power Cannon +1, and pick one more!');
        }
        expect(upgradeResultLine(res('RRWR'), 'pierce', { ...BASE, cannon: 6 }, 7)).toBe('Great job! Drill Shot +1, and pick one more!');
    });

    it('3 or 4 right when no card is left is the plain +1 line (no pick follows)', () => {
        expect(upgradeResultLine(res('RRRW'), 'laser', { ...MAX, laser: 4 }, 19)).toBe('Laser Beam +1: Beam ×3!');
        expect(upgradeResultLine(res('RRRR'), 'cannon', { ...MAX, cannon: 5 }, 19)).toBe('Power Cannon +1: Mega bolt!');
    });

    it('rows 11 and 12: a star says its points, 1-2 right the lower bonus, 3-4 right the higher', () => {
        expect(upgradeResultLine(res('WWRW'), 'star', MAX, 18)).toBe('Star power! +9000 points!');
        expect(upgradeResultLine(res('RRWW'), 'star', MAX, 18)).toBe('Star power! +9000 points!');
        expect(upgradeResultLine(res('RRWR'), 'star', MAX, 18)).toBe('Star power! +18000 points!');
        expect(upgradeResultLine(res('RRRR'), 'star', MAX, 18)).toBe('Star power! +18000 points!');
    });

    it('never shows a sum, a fraction or a level number past the max', () => {
        for (const id of WEAPON_IDS) {
            for (const pattern of ['WWWW', 'RWWW', 'RRWW', 'RRRW', 'RRRR']) {
                const owned = { ...BASE, cannon: 6, [id]: MAX[id] - 1 };
                const line = upgradeResultLine(res(pattern), 'cannon', owned, 3);
                expect(line, `${id} ${pattern}`).not.toMatch(/[=÷/]|level \d/);
            }
        }
    });
});
