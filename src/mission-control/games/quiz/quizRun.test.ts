import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    QUIZ_RUN_START,
    quizRunLength,
    quizRunReducer,
    type QuizBatchVerdict,
    type QuizRunState,
} from './quizRun';

// Two policies written here by hand so the quiz module's test does not lean on
// any one game: stop at a first-question miss, and an early pass/fail at 3 of 4.
const stopOnFirstMiss = (results: readonly boolean[]): QuizBatchVerdict =>
    results[0] === false ? 'stopped' : results.length >= 4 ? 'done' : 'pending';
const threeOfFour = (results: readonly boolean[]): QuizBatchVerdict => {
    const right = results.filter(Boolean).length;
    if (right >= 3) return 'passed';
    return results.length - right >= 2 ? 'failed' : 'pending';
};
const neverDecides = (): QuizBatchVerdict => 'pending';

function play(reduce: ReturnType<typeof quizRunReducer>, answers: boolean[], from: QuizRunState = QUIZ_RUN_START) {
    return answers.reduce((state, firstTryCorrect) => reduce(state, { type: 'answered', firstTryCorrect }), from);
}

describe('quizRun — one N-question run', () => {
    it('starts pending with nothing asked', () => {
        expect(QUIZ_RUN_START).toEqual({ asked: 0, results: [], status: 'pending' });
    });

    it('records each first-try answer in order and counts it as asked', () => {
        const reduce = quizRunReducer({ length: 4, verdict: neverDecides });
        const state = play(reduce, [true, false]);
        expect(state).toEqual({ asked: 2, results: [true, false], status: 'pending' });
    });

    it('ends as soon as the verdict leaves pending', () => {
        const stopRun = quizRunReducer({ length: 4, verdict: stopOnFirstMiss });
        expect(play(stopRun, [false])).toEqual({ asked: 1, results: [false], status: 'stopped' });
        expect(play(stopRun, [true, false, false, true]).status).toBe('done');

        const continueRun = quizRunReducer({ length: 4, verdict: threeOfFour });
        expect(play(continueRun, [true, true, true])).toEqual({ asked: 3, results: [true, true, true], status: 'passed' });
        expect(play(continueRun, [false, true, false]).status).toBe('failed');
        expect(play(continueRun, [true, false, true, true]).status).toBe('passed');
    });

    it('a later miss does not stop the stop-on-first-miss policy', () => {
        const reduce = quizRunReducer({ length: 4, verdict: stopOnFirstMiss });
        expect(play(reduce, [true, false, false]).status).toBe('pending');
    });

    it('reaching N with the verdict still pending ends the run as done', () => {
        const reduce = quizRunReducer({ length: 3, verdict: neverDecides });
        expect(play(reduce, [true, true]).status).toBe('pending');
        expect(play(reduce, [true, true, false])).toEqual({ asked: 3, results: [true, true, false], status: 'done' });
    });

    it('ignores answers once the run has ended (the same state comes back)', () => {
        const reduce = quizRunReducer({ length: 4, verdict: stopOnFirstMiss });
        const ended = play(reduce, [false]);
        expect(reduce(ended, { type: 'answered', firstTryCorrect: true })).toBe(ended);
    });

    it('never mutates the state it is given', () => {
        const reduce = quizRunReducer({ length: 4, verdict: neverDecides });
        const before: QuizRunState = Object.freeze({ asked: 1, results: Object.freeze([true]), status: 'pending' });
        const after = reduce(before, { type: 'answered', firstTryCorrect: false });
        expect(before).toEqual({ asked: 1, results: [true], status: 'pending' });
        expect(after.results).toEqual([true, false]);
        expect(QUIZ_RUN_START.results).toEqual([]);
    });

    it('an unusable length still gives a finite run, never an endless quiz', () => {
        expect(quizRunLength(4)).toBe(4);
        expect(quizRunLength(2.7)).toBe(2);
        for (const bad of [0, -3, Number.NaN, Number.POSITIVE_INFINITY]) {
            expect(quizRunLength(bad)).toBe(1);
            const reduce = quizRunReducer({ length: bad, verdict: neverDecides });
            expect(play(reduce, [true]).status).toBe('done');
        }
    });

    it('every policy ends within N answers', () => {
        for (const verdict of [stopOnFirstMiss, threeOfFour, neverDecides]) {
            const reduce = quizRunReducer({ length: 4, verdict });
            for (let mask = 0; mask < 16; mask++) {
                const answers = [0, 1, 2, 3].map(bit => Boolean(mask & (1 << bit)));
                const state = play(reduce, answers);
                expect(state.status).not.toBe('pending');
                expect(state.asked).toBe(state.results.length);
                expect(state.asked).toBeLessThanOrEqual(4);
            }
        }
    });

    it('is pure: no React, no timers, no imports at all', () => {
        const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'quizRun.ts'), 'utf-8');
        expect(source).not.toMatch(/^\s*import\s/m);
        expect(source).not.toMatch(/\bset(Timeout|Interval)\s*\(/);
    });
});
