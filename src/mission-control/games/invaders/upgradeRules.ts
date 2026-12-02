// ============================================================
// Microbe Patrol — quiz rules (pure; no React, no DOM, no timers)
// What a 4-question capsule quiz earns, how that changes the player's
// weapons, and when the upgrade and continue quizzes end. The reward
// rule (owner, 2026-12-01; it replaced review-brief-v2.md 6.1, where a
// wrong first answer ended the quiz): all 4 questions are always asked;
// 1 right gives the base step, the cannon and then the head of the fixed
// upgrade path (upgradePath.ts); 3 right adds 1 of the path's next 2
// cards. Nothing is random. Only the first try of each question counts,
// and an unanswered question counts as not right.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { LEVEL_CAP, STAR_POINTS_BASE, STAR_POINTS_BONUS } from './config';
import {
    CONTINUE_REQUIRED,
    QUIZ_LENGTH,
    WEAPON_TRACK,
    type QuizResults,
    type UpgradeOutcome,
    type WeaponId,
    type WeaponLevels,
} from './types';
import { mainStepOf, upgradeWindow } from './upgradePath';

/** Right answers (of QUIZ_LENGTH) for the base step; none earns nothing (owner, 2026-12-01). */
const BASE_RIGHT = 1;
/** Right answers for the base step and then the pick (owner, 2026-12-01). */
const BONUS_RIGHT = 3;

export type ContinueVerdict = 'passed' | 'failed' | 'pending';
export type UpgradeVerdict = 'done' | 'pending';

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

/** The pick's cards after `weapon`'s +1: the path window, never `weapon` itself (one step per weapon per quiz, 5.5). */
function cardsAfter(repaired: Readonly<WeaponLevels>, weapon: WeaponId): WeaponId[] {
    return upgradeWindow(plusOne(repaired, weapon), weapon).map(step => step.weapon);
}

/**
 * What one quiz for a weapon capsule earned, from the loadout alone (the capsule shows the same step).
 *   0 right (or nothing answered)  → none
 *   1-2 right                      → plus1 on the cannon; once it is maxed, on the path head (the base step)
 *   3-4 right                      → plus1-pick: the same +1, `choices` = the first 2 eligible path entries
 *                                     without that weapon (1 when one is left); plus1 when none is
 * Which questions were right does not matter, only how many. Everything maxed → none: that capsule is a
 * star (scoreStarQuiz).
 */
export function scoreUpgradeQuiz(results: QuizResults, owned: Readonly<WeaponLevels>): UpgradeOutcome {
    const right = rightCount(results);
    if (right < BASE_RIGHT) return { kind: 'none' };
    const repaired = normalised(owned);
    const weapon = mainStepOf(repaired);
    if (weapon === null) return { kind: 'none' };
    if (right < BONUS_RIGHT) return { kind: 'plus1', weapon };
    const choices = cardsAfter(repaired, weapon);
    return choices.length > 0 ? { kind: 'plus1-pick', weapon, choices } : { kind: 'plus1', weapon };
}

/** What 3 right would offer on top of the +1 (the quiz card names them); empty when nothing is left to offer. */
export function bonusChoices(owned: Readonly<WeaponLevels>): WeaponId[] {
    const repaired = normalised(owned);
    const weapon = mainStepOf(repaired);
    return weapon === null ? [] : cardsAfter(repaired, weapon);
}

/** 3 right can still be reached: the right answers so far plus the questions still to come. */
export function bonusInReach(results: QuizResults): boolean {
    const answers = counted(results);
    return answers.filter(Boolean).length + (QUIZ_LENGTH - answers.length) >= BONUS_RIGHT;
}

/** 1 right is reached: the base step (a star's lower points) is won, whatever the questions still to come. */
export function baseWon(results: QuizResults): boolean {
    return rightCount(results) >= BASE_RIGHT;
}

/**
 * What one quiz for a star capsule earned (rows 11 and 12): bonus points, never a weapon or a pick.
 * 1-2 right → STAR_POINTS_BASE × level, 3-4 right → STAR_POINTS_BONUS × level, the level capped at
 * LEVEL_CAP (whole, and a level below 1 or not a finite number counts as 1); 0 right → none.
 */
export function scoreStarQuiz(results: QuizResults, level: number): UpgradeOutcome {
    const right = rightCount(results);
    if (right < BASE_RIGHT) return { kind: 'none' };
    const whole = Number.isFinite(level) && level >= 1 ? Math.floor(level) : 1;
    const capped = Math.min(whole, LEVEL_CAP);
    return { kind: 'star', points: (right >= BONUS_RIGHT ? STAR_POINTS_BONUS : STAR_POINTS_BASE) * capped };
}

/**
 * The player's weapons after an outcome, as a NEW object (the input is never touched), every level
 * repaired (an integer in 0..its max, the cannon at least 1). plus1 and plus1-pick give the outcome's
 * `weapon` its +1 (not owned → 1, at the max → unchanged); none and star change nothing. The pick
 * comes after (applyPick).
 */
export function applyUpgrade(owned: Readonly<WeaponLevels>, outcome: UpgradeOutcome): WeaponLevels {
    if (outcome.kind === 'plus1' || outcome.kind === 'plus1-pick') return plusOne(owned, outcome.weapon);
    return normalised(owned);
}

/**
 * The pick screen's answer, as a NEW object, every level repaired: a card gives that weapon +1 (not
 * owned → 1, never past its max); "No thanks" (null), or a pick not in `choices`, nothing.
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

/** The upgrade quiz always asks all QUIZ_LENGTH questions: no answer ends it early (owner, 2026-12-01). */
export function upgradeVerdict(results: QuizResults): UpgradeVerdict {
    return results.length >= QUIZ_LENGTH ? 'done' : 'pending';
}
