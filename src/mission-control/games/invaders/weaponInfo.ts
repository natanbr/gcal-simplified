// ============================================================
// Microbe Patrol — what the child reads about each weapon
// Display names, the tile text of every level (the v4 tracks of
// review-brief-v2 6.2 and 7.2: the HUD, the pick screen), the capsule
// quiz's title and 4/4 line (6.5 option A) and the result lines of the
// two quizzes (section 7). Words for ages 7-9: no sums and no level
// numbers. Plain strings; no React, no DOM.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { QuizRunEnd } from '../quiz/quizRun';
import type { CapsuleKind, QuizResults, WeaponId, WeaponLevels } from './types';
import { applyUpgrade, bonusChoices, scoreStarQuiz, scoreUpgradeQuiz } from './upgradeRules';

export interface WeaponInfo {
    readonly name: string;
    /** What each level adds, level 1 first: one entry per step of WEAPON_TRACK. */
    readonly steps: readonly string[];
}

export const WEAPON_INFO: Readonly<Record<WeaponId, WeaponInfo>> = {
    cannon: { name: 'Power Cannon', steps: ['Bolt', 'Faster bolt', 'Bigger bolt', 'Bigger bolt', 'Faster bolt', 'Mega bolt'] },
    split: { name: 'Split Shot', steps: ['Split ×2', 'Split ×3', 'Split ×4'] },
    pierce: { name: 'Drill Shot', steps: ['Drill 1', 'Drill 2', 'Drill 3'] },
    missile: { name: 'Rockets', steps: ['Rocket', 'Rockets ×2', 'Aim', 'Rockets ×3', 'Freeze'] },
    electric: { name: 'Lightning', steps: ['Zap', 'Jump +1', 'Stronger zap', 'Jump +1', 'Jump +1'] },
    laser: { name: 'Laser Beam', steps: ['Laser', 'Thicker beam', 'Beam ×2', 'Thicker beam', 'Beam ×3'] },
};

/** The tile text of `level` (clamped to the track); '' for level 0 or a level that is not a number. */
export function stepText(weapon: WeaponId, level: number): string {
    const steps = WEAPON_INFO[weapon].steps;
    if (!Number.isFinite(level) || level < 1) return '';
    return steps[Math.min(steps.length, Math.floor(level)) - 1];
}

/** The level a weapon has after the rules repair it (0 = not owned; the cannon at least 1). */
export function ownedLevel(owned: Readonly<WeaponLevels>, weapon: WeaponId): number {
    return applyUpgrade(owned, { kind: 'none' })[weapon];
}

/** Rows 1 and 2: nothing earned. A first-question miss ends the quiz; otherwise it was 1-2 right. */
function missLine(results: QuizResults): string {
    return results[0] === true ? 'So close! 3 right powers up your ship.' : 'Oh no, the capsule fizzled! Catch the next one!';
}

/**
 * The capsule quiz's result line, from the same rules the game applies. `capsule` tells a star from a
 * weapon (its weapon is the loadout's 3-right step, as the rules find it); `owned` is the loadout before
 * the quiz; `level` is the game level (a star's points).
 */
export function upgradeResultLine(
    results: QuizResults, capsule: CapsuleKind, owned: Readonly<WeaponLevels>, level: number,
): string {
    if (capsule === 'star') {
        const star = scoreStarQuiz(results, level);
        return star.kind === 'star' ? `Star power! +${star.points} points!` : missLine(results);
    }
    const outcome = scoreUpgradeQuiz(results, owned);
    if (outcome.kind !== 'plus1' && outcome.kind !== 'plus1-pick') return missLine(results);
    const weapon = outcome.weapon;
    const name = WEAPON_INFO[weapon].name;
    if (outcome.kind === 'plus1-pick') return `All 4 right! ${name} +1, and pick one more!`;
    if (ownedLevel(owned, weapon) === 0) return `${name} joins your ship!`;
    return `${name} +1: ${stepText(weapon, applyUpgrade(owned, outcome)[weapon])}!`;
}

/**
 * The capsule quiz's title: what 3 right gives (the capsule's icon, option A). It must fit one line of the
 * quiz card (weaponInfo.test.ts holds the measured budget): a second line pushes the card past a 1280 x 720
 * screen's game area, so the 4/4 bonus has a line of its own (upgradeBonusLine).
 */
export function upgradeQuizTitle(capsule: CapsuleKind): string {
    return capsule === 'star' ? '⭐ Star capsule: bonus points!' : `🧪 Power-up: ${WEAPON_INFO[capsule].name} +1`;
}

/**
 * What 4 right adds on top of the +1, named for the child: the path's next 1-2 cards (upgradeRules.bonusChoices).
 * Undefined when no card is left (4 right is then the +1 alone). One line of the card (weaponInfo.test.ts).
 */
export function upgradeBonusLine(owned: Readonly<WeaponLevels>): string | undefined {
    const names = bonusChoices(owned).map(id => WEAPON_INFO[id].name);
    if (names.length === 0) return undefined;
    return names.length === 1 ? `All 4 right: ${names[0]} too!` : `All 4 right: ${names[0]} or ${names[1]}!`;
}

/** The continue quiz's title. */
export const CONTINUE_QUIZ_TITLE = '🔁 Another round? 3 of 4 right!';

/** The continue quiz's result line. */
export function continueResultLine(verdict: QuizRunEnd): string {
    return verdict === 'passed' ? 'Another round! Get ready!' : 'Not this time.';
}
