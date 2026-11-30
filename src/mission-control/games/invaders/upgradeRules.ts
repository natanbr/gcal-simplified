// ============================================================
// Microbe Patrol — quiz rules (pure; no React, no DOM, no timers)
// What a 4-question capsule quiz earns, how that changes the player's
// weapons, and when the upgrade and continue quizzes end. The reward
// rule and its outcome table: docs/tasks/space-invaders/
// design-v2-weapons.md section 7. Only the first try of each question
// counts, and an unanswered question counts as not right.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { LEVEL_CAP, STAR_POINTS_3, STAR_POINTS_4 } from './config';
import {
    CONTINUE_REQUIRED,
    QUIZ_LENGTH,
    WEAPON_IDS,
    WEAPON_TRACK,
    type QuizResults,
    type UpgradeOutcome,
    type WeaponId,
    type WeaponLevels,
} from './types';

/** Right answers (of QUIZ_LENGTH) for the +1; all of them add the pick. Fewer earn nothing (owner answer Q1). */
const PLUS1_RIGHT = 3;

export type ContinueVerdict = 'passed' | 'failed' | 'pending';
export type UpgradeVerdict = 'stopped' | 'done' | 'pending';

/** Only the first QUIZ_LENGTH answers count; anything past them is ignored. */
const counted = (results: QuizResults): QuizResults => results.slice(0, QUIZ_LENGTH);
const rightCount = (results: QuizResults): number => counted(results).filter(Boolean).length;

/** A weapon's max level: the length of its track (types.ts WEAPON_TRACK; weaponTree.weaponMax). */
const maxOf = (id: WeaponId): number => WEAPON_TRACK[id].length;

/** An integer in 0..max (the cannon 1..max): a bad level is repaired, never passed on. */
function levelOf(owned: Readonly<WeaponLevels>, id: WeaponId): number {
    const raw = owned[id];
    const level = Number.isFinite(raw) ? Math.min(maxOf(id), Math.max(0, Math.floor(raw))) : 0;
    return id === 'cannon' ? Math.max(1, level) : level;
}

function normalised(owned: Readonly<WeaponLevels>): WeaponLevels {
    return {
        cannon: levelOf(owned, 'cannon'),
        split: levelOf(owned, 'split'),
        pierce: levelOf(owned, 'pierce'),
        missile: levelOf(owned, 'missile'),
        electric: levelOf(owned, 'electric'),
        laser: levelOf(owned, 'laser'),
    };
}

/** `owned`, repaired, with `weapon` one level up: not owned → 1, never past its max. */
function plusOne(owned: Readonly<WeaponLevels>, weapon: WeaponId): WeaponLevels {
    const next = normalised(owned);
    next[weapon] = next[weapon] === 0 ? 1 : Math.min(maxOf(weapon), next[weapon] + 1);
    return next;
}

/**
 * What one quiz for a weapon capsule earned (rows 1-8 of the outcome table).
 *   first answer wrong (or nothing answered)  → none
 *   first right, fewer than 3 right           → none
 *   3 right                                   → plus1
 *   4 right                                   → plus1-pick, `choices` = every weapon below its max after
 *                                                the +1 (the capsule's own included); plus1 when none is
 */
export function scoreUpgradeQuiz(results: QuizResults, weapon: WeaponId, owned: Readonly<WeaponLevels>): UpgradeOutcome {
    if (results[0] !== true) return { kind: 'none' };
    const right = rightCount(results);
    if (right < PLUS1_RIGHT) return { kind: 'none' };
    if (right < QUIZ_LENGTH) return { kind: 'plus1' };
    const after = plusOne(owned, weapon);
    const choices = WEAPON_IDS.filter(id => after[id] < maxOf(id));
    return choices.length > 0 ? { kind: 'plus1-pick', choices } : { kind: 'plus1' };
}

/**
 * What one quiz for a star capsule earned (rows 11 and 12): bonus points, never a weapon or a pick.
 * 3 right → STAR_POINTS_3 × level, 4 right → STAR_POINTS_4 × level, the level capped at LEVEL_CAP
 * (whole, and a level below 1 or not a finite number counts as 1); fewer, or the first wrong → none.
 */
export function scoreStarQuiz(results: QuizResults, level: number): UpgradeOutcome {
    if (results[0] !== true) return { kind: 'none' };
    const right = rightCount(results);
    if (right < PLUS1_RIGHT) return { kind: 'none' };
    const whole = Number.isFinite(level) && level >= 1 ? Math.floor(level) : 1;
    const capped = Math.min(whole, LEVEL_CAP);
    return { kind: 'star', points: (right >= QUIZ_LENGTH ? STAR_POINTS_4 : STAR_POINTS_3) * capped };
}

/**
 * The player's weapons after an outcome, as a NEW object (the input is never touched), every level
 * repaired (an integer in 0..its max, the cannon at least 1). plus1 and plus1-pick give `weapon` its +1
 * (not owned → 1, at the max → unchanged); none and star change nothing. The pick comes after (applyPick).
 */
export function applyUpgrade(owned: Readonly<WeaponLevels>, weapon: WeaponId, outcome: UpgradeOutcome): WeaponLevels {
    if (outcome.kind === 'plus1' || outcome.kind === 'plus1-pick') return plusOne(owned, weapon);
    return normalised(owned);
}

/**
 * The pick screen's answer (rows 9 and 10), as a NEW object, every level repaired: a tile gives that
 * weapon +1 (not owned → 1, never past its max); "No thanks" (null), or a pick not in `choices`, nothing.
 */
export function applyPick(owned: Readonly<WeaponLevels>, pick: WeaponId | null, choices: readonly WeaponId[]): WeaponLevels {
    if (pick === null || !choices.includes(pick)) return normalised(owned);
    return plusOne(owned, pick);
}

/**
 * The continue quiz: CONTINUE_REQUIRED right of QUIZ_LENGTH buys another
 * round. It ends early both ways: passed at the third right answer, failed as
 * soon as passing is out of reach (the second miss).
 */
export function continueVerdict(results: QuizResults): ContinueVerdict {
    const answers = counted(results);
    const right = answers.filter(Boolean).length;
    if (right >= CONTINUE_REQUIRED) return 'passed';
    if (answers.length - right > QUIZ_LENGTH - CONTINUE_REQUIRED) return 'failed';
    return 'pending';
}

/** The upgrade quiz stops at a first-question miss; otherwise all QUIZ_LENGTH are asked. */
export function upgradeVerdict(results: QuizResults): UpgradeVerdict {
    if (results[0] === false) return 'stopped';
    return results.length >= QUIZ_LENGTH ? 'done' : 'pending';
}
