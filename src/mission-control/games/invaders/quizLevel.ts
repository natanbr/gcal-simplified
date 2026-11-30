// ============================================================
// Microbe Patrol — game level -> quiz difficulty
// The one mapping the quiz surfaces (upgrade quiz, continue quiz)
// and the cross-game Quiz Level Map (games/quizLevelMap.ts) both
// call. Pure. It returns a new object, so call it when a quiz opens,
// never from the per-frame loop.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { MAX_MATH_LEVEL } from '../quiz/additionQuiz';

export interface InvadersQuizLevel {
    /** Math level handed to engine.setDifficulty (0..MAX_MATH_LEVEL). */
    mathLevel: number;
    /** Stage (steers reading stretch depth). Equal to mathLevel, as in every game. */
    stage: number;
}

/**
 * The game level at which each math rung starts (index = math level), read
 * against levels.ts:
 *   L1-L3   rung 0 (warm-up): static formation, then the first slow sway
 *   L4-L7   rung 1: tier C joins (L4), the first bombs (L5)
 *   L8-L12  rung 2: from L8 the base cannon alone has a hard time (balance.test.ts);
 *           stage 2 also turns on the deep reading stretch
 *   L13+    rung 3 (top), well before LEVEL_CAP (20)
 * One entry per rung of the ladder: quizLevel.test.ts fails when the math
 * ladder grows, so a new rung is placed here by decision, not by accident.
 */
export const MATH_RUNG_START_LEVELS: readonly number[] = [1, 4, 8, 13];

/** Game level 1.. -> quiz level. Below 1 or NaN reads as level 1; fractions floor. */
export function invadersQuizLevel(gameLevel: number): InvadersQuizLevel {
    const level = Number.isNaN(gameLevel) ? 1 : Math.max(1, Math.floor(gameLevel));
    let rung = 0;
    for (let r = 1; r < MATH_RUNG_START_LEVELS.length; r++) {
        if (level >= MATH_RUNG_START_LEVELS[r]) rung = r;
    }
    const mathLevel = Math.min(MAX_MATH_LEVEL, rung);
    return { mathLevel, stage: mathLevel };
}
