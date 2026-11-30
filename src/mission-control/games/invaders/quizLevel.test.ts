// ============================================================
// Microbe Patrol — game level -> quiz difficulty (invadersQuizLevel).
// The ramp is a design decision, so its rungs are pinned here by name;
// the properties below (monotone, inside the ladder, every rung reached
// before LEVEL_CAP, bad input repaired) hold whatever the rungs become.
// ============================================================

import { describe, it, expect } from 'vitest';
import { MAX_MATH_LEVEL } from '../quiz/additionQuiz';
import { DEEP_STRETCH_STAGE } from '../quiz/quizEngine';
import { LEVEL_CAP } from './config';
import { invadersQuizLevel, MATH_RUNG_START_LEVELS } from './quizLevel';

const GAME_LEVELS = Array.from({ length: LEVEL_CAP }, (_, i) => i + 1);

describe('invadersQuizLevel — the ramp', () => {
    it('starts every rung at its design level: 1 warm-up, 4 tier C, 8 the "needs upgrades" wall, 13 top', () => {
        expect(MATH_RUNG_START_LEVELS).toEqual([1, 4, 8, 13]);
        const mathAt = (level: number) => invadersQuizLevel(level).mathLevel;
        expect([1, 2, 3].map(mathAt)).toEqual([0, 0, 0]);
        expect([4, 5, 6, 7].map(mathAt)).toEqual([1, 1, 1, 1]);
        expect([8, 9, 10, 11, 12].map(mathAt)).toEqual([2, 2, 2, 2, 2]);
        expect([13, 14, LEVEL_CAP].map(mathAt)).toEqual([3, 3, 3]);
    });

    it('has one start level per rung of the math ladder, so a new rung is a decision here', () => {
        expect(MATH_RUNG_START_LEVELS).toHaveLength(MAX_MATH_LEVEL + 1);
        expect(MATH_RUNG_START_LEVELS[0]).toBe(1);
    });

    it('never gets easier as the game level rises, and reaches the top rung by LEVEL_CAP', () => {
        const ramp = GAME_LEVELS.map(level => invadersQuizLevel(level).mathLevel);
        for (let i = 1; i < ramp.length; i++) expect(ramp[i]).toBeGreaterThanOrEqual(ramp[i - 1]);
        expect(ramp[0]).toBe(0);
        expect(ramp[ramp.length - 1]).toBe(MAX_MATH_LEVEL);
    });

    it('stays inside the ladder past LEVEL_CAP (the game is endless)', () => {
        for (const level of [LEVEL_CAP + 1, 50, 1000, Number.POSITIVE_INFINITY]) {
            expect(invadersQuizLevel(level).mathLevel).toBe(MAX_MATH_LEVEL);
        }
    });

    it('hands the engine stage = mathLevel, like the other games, so the deep reading stretch comes with rung 2', () => {
        for (const level of GAME_LEVELS) {
            const { mathLevel, stage } = invadersQuizLevel(level);
            expect(stage).toBe(mathLevel);
        }
        expect(invadersQuizLevel(MATH_RUNG_START_LEVELS[DEEP_STRETCH_STAGE]).stage).toBe(DEEP_STRETCH_STAGE);
    });
});

describe('invadersQuizLevel — input it must repair (negative)', () => {
    it('reads a level below 1 as level 1', () => {
        for (const level of [0, -1, -50, Number.NEGATIVE_INFINITY]) {
            expect(invadersQuizLevel(level)).toEqual({ mathLevel: 0, stage: 0 });
        }
    });

    it('reads NaN as level 1, never as NaN difficulty', () => {
        expect(invadersQuizLevel(Number.NaN)).toEqual({ mathLevel: 0, stage: 0 });
    });

    it('floors a fractional level', () => {
        expect(invadersQuizLevel(3.99).mathLevel).toBe(0);
        expect(invadersQuizLevel(4.01).mathLevel).toBe(1);
    });
});
