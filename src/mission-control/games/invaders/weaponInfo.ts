// ============================================================
// Microbe Patrol — what the child reads about each weapon
// Display names, the tile text of every level (design-v2-weapons.md
// table 3, "Tile text (child)": the HUD, the pick screen) and the
// result lines of the two quizzes (section 7). Words for ages 7-9:
// no sums and no level numbers. Plain strings; no React, no DOM.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { QuizRunEnd } from '../quiz/quizRun';
import type { CapsuleKind, QuizResults, WeaponId, WeaponLevels } from './types';
import { applyUpgrade, scoreStarQuiz, scoreUpgradeQuiz } from './upgradeRules';

export interface WeaponInfo {
    readonly name: string;
    /** What each level adds, level 1 first: one entry per step of WEAPON_TRACK. */
    readonly steps: readonly string[];
}

export const WEAPON_INFO: Readonly<Record<WeaponId, WeaponInfo>> = {
    cannon: { name: 'Power Cannon', steps: ['Bolt', 'Bigger bolt', 'Bigger bolt', 'Bigger bolt', 'Mega bolt'] },
    split: { name: 'Split Shot', steps: ['Split ×2', 'Split ×3', 'Split ×4', 'Split ×5', 'Split ×6'] },
    pierce: { name: 'Drill Shot', steps: ['Drill 1', 'Drill 2', 'Drill 3'] },
    missile: { name: 'Rockets', steps: ['Rocket', 'Rockets ×2', 'Aim', 'Rockets ×3', 'Freeze', 'Rockets ×4', 'Rockets ×5'] },
    electric: {
        name: 'Lightning',
        steps: ['Zap', 'Jump +1', 'Stronger zap', 'Jump +1', 'Stronger zap', 'Jump +1', 'Stronger zap', 'Jump +1', 'Mega zap', 'Jump +1'],
    },
    laser: {
        name: 'Laser Beam',
        steps: ['Laser', 'Thicker beam', 'Beam ×2', 'Thicker beam', 'Beam ×3', 'Thicker beam', 'Beam ×4', 'Mega beam', 'Beam ×5', 'Beam ×6'],
    },
};

/** The tile text of `level` (clamped to the track); '' for level 0 or a level that is not a number. */
export function stepText(weapon: WeaponId, level: number): string {
    const steps = WEAPON_INFO[weapon].steps;
    if (!Number.isFinite(level) || level < 1) return '';
    return steps[Math.min(steps.length, Math.floor(level)) - 1];
}

/** The level a weapon has after the rules repair it (0 = not owned; the cannon at least 1). */
export function ownedLevel(owned: Readonly<WeaponLevels>, weapon: WeaponId): number {
    return applyUpgrade(owned, weapon, { kind: 'none' })[weapon];
}

/** Rows 1 and 2: nothing earned. A first-question miss ends the quiz; otherwise it was 1-2 right. */
function missLine(results: QuizResults): string {
    return results[0] === true ? 'So close! 3 right powers up your ship.' : 'Oh no, the capsule fizzled! Catch the next one!';
}

/**
 * The capsule quiz's result line, one per row of the outcome table, from the same rules the game
 * applies. `owned` is the loadout before the quiz; `level` is the game level (a star's points).
 */
export function upgradeResultLine(
    results: QuizResults, capsule: CapsuleKind, owned: Readonly<WeaponLevels>, level: number,
): string {
    if (capsule === 'star') {
        const star = scoreStarQuiz(results, level);
        return star.kind === 'star' ? `Star power! +${star.points} points!` : missLine(results);
    }
    const outcome = scoreUpgradeQuiz(results, capsule, owned);
    if (outcome.kind === 'none') return missLine(results);
    const name = WEAPON_INFO[capsule].name;
    if (outcome.kind === 'plus1-pick') return `All 4 right! ${name} +1, and pick one more!`;
    const before = ownedLevel(owned, capsule);
    const after = applyUpgrade(owned, capsule, outcome)[capsule];
    if (before === 0) return `${name} joins your ship!`;
    // Row 5 (a weapon at its max, which a capsule never holds): the table has no line for it.
    return after > before ? `${name} +1: ${stepText(capsule, after)}!` : `${name} is at full power!`;
}

/**
 * The capsule quiz's title. It must fit one line of the quiz card (weaponInfo.test.ts holds the measured
 * budget): the design's star line, "Star capsule: answer for bonus points!", took two and pushed the card
 * past a 1280 x 720 screen's game area.
 */
export function upgradeQuizTitle(capsule: CapsuleKind): string {
    return capsule === 'star' ? '⭐ Star capsule: bonus points!' : `🧪 Power-up: ${WEAPON_INFO[capsule].name}`;
}

/** The continue quiz's title. */
export const CONTINUE_QUIZ_TITLE = '🔁 Another round? 3 of 4 right!';

/** The continue quiz's result line. */
export function continueResultLine(verdict: QuizRunEnd): string {
    return verdict === 'passed' ? 'Another round! Get ready!' : 'Not this time.';
}
