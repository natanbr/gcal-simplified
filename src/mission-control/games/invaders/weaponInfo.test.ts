// The words the child reads: weapon names, the tile text of every level (table 3), and the quiz result lines (section 7).
import { describe, expect, it } from 'vitest';
import { WEAPON_IDS, WEAPON_TRACK, type WeaponLevels } from './types';
import { CONTINUE_QUIZ_TITLE, WEAPON_INFO, ownedLevel, stepText, upgradeQuizTitle, upgradeResultLine } from './weaponInfo';

const BASE: WeaponLevels = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };
const MAX: WeaponLevels = { cannon: 5, split: 5, pierce: 3, missile: 7, electric: 10, laser: 10 };
const res = (pattern: string): boolean[] => [...pattern].map(ch => ch === 'R');

describe('WEAPON_INFO', () => {
    it('names all six weapons, each name once', () => {
        expect(Object.keys(WEAPON_INFO).sort()).toEqual([...WEAPON_IDS].sort());
        for (const id of WEAPON_IDS) expect(WEAPON_INFO[id].name.length, id).toBeGreaterThan(0);
        expect(new Set(WEAPON_IDS.map(id => WEAPON_INFO[id].name)).size).toBe(WEAPON_IDS.length);
    });

    it('has one tile text per level of each track, exactly the "Tile text (child)" column of table 3', () => {
        expect(WEAPON_INFO.cannon.steps).toEqual(['Bolt', 'Bigger bolt', 'Bigger bolt', 'Bigger bolt', 'Mega bolt']);
        expect(WEAPON_INFO.split.steps).toEqual(['Split ×2', 'Split ×3', 'Split ×4', 'Split ×5', 'Split ×6']);
        expect(WEAPON_INFO.pierce.steps).toEqual(['Drill 1', 'Drill 2', 'Drill 3']);
        expect(WEAPON_INFO.missile.steps).toEqual(['Rocket', 'Rockets ×2', 'Aim', 'Rockets ×3', 'Freeze', 'Rockets ×4', 'Rockets ×5']);
        expect(WEAPON_INFO.electric.steps).toEqual([
            'Zap', 'Jump +1', 'Stronger zap', 'Jump +1', 'Stronger zap', 'Jump +1', 'Stronger zap', 'Jump +1', 'Mega zap', 'Jump +1',
        ]);
        expect(WEAPON_INFO.laser.steps).toEqual([
            'Laser', 'Thicker beam', 'Beam ×2', 'Thicker beam', 'Beam ×3', 'Thicker beam', 'Beam ×4', 'Mega beam', 'Beam ×5', 'Beam ×6',
        ]);
        for (const id of WEAPON_IDS) expect(WEAPON_INFO[id].steps, id).toHaveLength(WEAPON_TRACK[id].length);
    });
});

describe('stepText', () => {
    it('is the text of a level, clamped to the track; level 0 has none', () => {
        expect(stepText('missile', 3)).toBe('Aim');
        expect(stepText('laser', 10)).toBe('Beam ×6');
        expect(stepText('laser', 14)).toBe('Beam ×6');
        expect(stepText('pierce', 0)).toBe('');
        expect(stepText('pierce', Number.NaN)).toBe('');
    });
});

describe('ownedLevel', () => {
    it('repairs a level to the weapon\'s own track: lightning up to 10, pierce up to 3, the cannon at least 1', () => {
        expect(ownedLevel({ ...BASE, electric: 9 }, 'electric')).toBe(9);
        expect(ownedLevel({ ...BASE, electric: 12 }, 'electric')).toBe(10);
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
    const ONE_LINE_CHARS = 31;

    it.each([...WEAPON_IDS, 'star'] as const)('the %s capsule\'s title fits one line', capsule => {
        expect(upgradeQuizTitle(capsule).length).toBeLessThanOrEqual(ONE_LINE_CHARS);
    });

    it('the continue quiz\'s title fits one line', () => {
        expect(CONTINUE_QUIZ_TITLE.length).toBeLessThanOrEqual(ONE_LINE_CHARS);
    });

    it('names the weapon on a weapon capsule, and the bonus on a star', () => {
        expect(upgradeQuizTitle('pierce')).toBe('🧪 Power-up: Drill Shot');
        expect(upgradeQuizTitle('star')).toMatch(/^⭐ Star capsule: .*bonus points!$/);
    });
});

describe('upgradeResultLine — one line per row of the outcome table', () => {
    it('row 1: a first-question miss says the capsule fizzled and that the next one counts (a star too)', () => {
        expect(upgradeResultLine(res('W'), 'split', BASE, 1)).toBe('Oh no, the capsule fizzled! Catch the next one!');
        expect(upgradeResultLine(res('W'), 'star', MAX, 18)).toBe('Oh no, the capsule fizzled! Catch the next one!');
    });

    it('row 2: first right, 1-2 right says how many power up the ship', () => {
        expect(upgradeResultLine(res('RRWW'), 'split', BASE, 1)).toBe('So close! 3 right powers up your ship.');
        expect(upgradeResultLine(res('RWWW'), 'star', MAX, 18)).toBe('So close! 3 right powers up your ship.');
    });

    it('row 3: 3 right on a new weapon: it joins the ship', () => {
        expect(upgradeResultLine(res('RRRW'), 'pierce', BASE, 1)).toBe('Drill Shot joins your ship!');
    });

    it('row 4: 3 right on an owned weapon: +1 and the new level\'s tile text', () => {
        expect(upgradeResultLine(res('RRWR'), 'missile', { ...BASE, missile: 2 }, 4)).toBe('Rockets +1: Aim!');
        expect(upgradeResultLine(res('RWRR'), 'laser', { ...BASE, laser: 6 }, 4)).toBe('Laser Beam +1: Beam ×4!');
    });

    it('rows 6 and 7: 4 right with something left to grow asks the child to pick one more', () => {
        expect(upgradeResultLine(res('RRRR'), 'split', BASE, 1)).toBe('All 4 right! Split Shot +1, and pick one more!');
        expect(upgradeResultLine(res('RRRR'), 'cannon', { ...BASE, cannon: 3 }, 1)).toBe('All 4 right! Power Cannon +1, and pick one more!');
    });

    it('row 8: 4 right when nothing else can grow is the plain +1 line (no pick follows)', () => {
        expect(upgradeResultLine(res('RRRR'), 'laser', { ...MAX, laser: 9 }, 19)).toBe('Laser Beam +1: Beam ×6!');
    });

    it('rows 11 and 12: a star says its points', () => {
        expect(upgradeResultLine(res('RRWR'), 'star', MAX, 18)).toBe('Star power! +9000 points!');
        expect(upgradeResultLine(res('RRRR'), 'star', MAX, 18)).toBe('Star power! +18000 points!');
    });

    it('never shows a sum, a fraction or a level number past the max', () => {
        for (const id of WEAPON_IDS) {
            for (const pattern of ['W', 'RWWW', 'RRRW', 'RRRR']) {
                const line = upgradeResultLine(res(pattern), id, { ...BASE, [id]: MAX[id] - 1 }, 3);
                expect(line, `${id} ${pattern}`).not.toMatch(/[=÷/]|level \d/);
            }
        }
    });
});
