// ============================================================
// Microbe Patrol — what the child reads about each weapon
// Display names, the tile text of every level (the v4 tracks of
// review-brief-v2 6.2 and 7.2: the HUD, the pick screen), the capsule
// quiz's title (6.5 option A) and the line under it (what 1 and 3 right
// earn, then what is won or still can be, owner 2026-12-01), and the
// result lines of the two quizzes
// (section 7). Words for ages 7-9: no sums and no level numbers. Plain
// strings; no React, no DOM.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { QuizRunEnd } from '../quiz/quizRun';
import { QUIZ_LENGTH, type CapsuleKind, type QuizResults, type WeaponId, type WeaponLevels } from './types';
import { applyUpgrade, baseWon, bonusChoices, bonusInReach, scoreStarQuiz, scoreUpgradeQuiz } from './upgradeRules';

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

/** 0 right: nothing earned, from a weapon or a star capsule. */
const MISS_LINE = 'Oh no, the capsule fizzled! Catch the next one!';

/**
 * The capsule quiz's result line, from the same rules the game applies. `capsule` tells a star from a
 * weapon (its weapon is the loadout's base step, as the rules find it); `owned` is the loadout before
 * the quiz; `level` is the game level (a star's points).
 */
export function upgradeResultLine(
    results: QuizResults, capsule: CapsuleKind, owned: Readonly<WeaponLevels>, level: number,
): string {
    if (capsule === 'star') {
        const star = scoreStarQuiz(results, level);
        return star.kind === 'star' ? `Star power! +${star.points} points!` : MISS_LINE;
    }
    const outcome = scoreUpgradeQuiz(results, owned);
    if (outcome.kind !== 'plus1' && outcome.kind !== 'plus1-pick') return MISS_LINE;
    const weapon = outcome.weapon;
    const name = WEAPON_INFO[weapon].name;
    if (outcome.kind === 'plus1-pick') return `Great job! ${name} +1, and pick one more!`;
    if (ownedLevel(owned, weapon) === 0) return `${name} joins your ship!`;
    return `${name} +1: ${stepText(weapon, applyUpgrade(owned, outcome)[weapon])}!`;
}

/**
 * The capsule quiz's title: the base step, what 1 right gives (the capsule's icon, option A). It must fit one
 * line of the quiz card (weaponInfo.test.ts holds the measured budget): a second line pushes the card past a
 * 1280 x 720 screen's game area, so what 3 right adds has the hint's line (upgradeQuizHint, upgradeRunHint).
 */
export function upgradeQuizTitle(capsule: CapsuleKind): string {
    return capsule === 'star' ? '⭐ Star capsule: bonus points!' : `🧪 Power-up: ${WEAPON_INFO[capsule].name} +1`;
}

/**
 * The line under the title on the first question: what 1 and 3 right earn (owner, 2026-12-01). No "3 right"
 * part when 3 right would add nothing (no card left to offer). One line of the card (weaponInfo.test.ts).
 */
export function upgradeQuizHint(capsule: CapsuleKind, owned: Readonly<WeaponLevels>): string {
    if (capsule === 'star') return '1 right: points! 3 right: more points!';
    return bonusChoices(owned).length > 0 ? '1 right: power-up! 3 right: one more!' : '1 right: power-up!';
}

/**
 * What 3 right adds on top of the +1, named for the child: the path's next 1-2 cards (upgradeRules.bonusChoices).
 * Undefined when no card is left (3 right is then the +1 alone). One line of the card (weaponInfo.test.ts).
 */
export function upgradeBonusLine(owned: Readonly<WeaponLevels>): string | undefined {
    const names = bonusChoices(owned).map(id => WEAPON_INFO[id].name);
    if (names.length === 0) return undefined;
    return names.length === 1 ? `3 right: ${names[0]} too!` : `3 right: ${names[0]} or ${names[1]} too!`;
}

/**
 * The same line from the second question to the last, from the answers so far: what 3 right adds (the cards, or more
 * points) while 3 right can still be reached (upgradeRules.bonusInReach); after that, that the power-up (the points)
 * is won once 1 is right (upgradeRules.baseWon), or what 1 right earns while none is. Never blank while the run goes
 * on; undefined once all QUIZ_LENGTH are answered, so the result line stands alone. The cards and "won" do not fit one
 * line together (weaponInfo.test.ts), so the cards come first: 3 right is what is still to play for.
 */
export function upgradeRunHint(results: QuizResults, capsule: CapsuleKind, owned: Readonly<WeaponLevels>): string | undefined {
    if (results.length >= QUIZ_LENGTH) return undefined;
    const star = capsule === 'star';
    const bonus = star ? '3 right: more points!' : upgradeBonusLine(owned);
    if (bonus !== undefined && bonusInReach(results)) return bonus;
    if (baseWon(results)) return star ? 'Points won!' : 'Power-up won!';
    return star ? '1 right: points!' : '1 right: power-up!';
}

/** The continue quiz's title. */
export const CONTINUE_QUIZ_TITLE = '🔁 Another round? 3 of 4 right!';

/** The continue quiz's result line. */
export function continueResultLine(verdict: QuizRunEnd): string {
    return verdict === 'passed' ? 'Another round! Get ready!' : 'Not this time.';
}
