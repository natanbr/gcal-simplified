// QuizBatchOverlay's caller knobs for a young reader: a hint under the title
// on the first question, a run hint on the same line after it (from the
// answers so far), and a longer reveal when a miss ends the run (the child
// reads the right answer before the result line replaces it).
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QuizBatchOverlay } from './QuizBatchOverlay';
import type { QuizQuestion } from './types';
import type { QuizVerdictFn } from './quizRun';

vi.mock('./Fireworks', () => ({ Fireworks: () => null }));

// The overlay's dwell timings (QuizBatchOverlay.tsx).
const RIGHT_DWELL = 600;
const REVEAL = 1800;

/**
 * Stops at a first-question miss, else asks all 4: the shortest way to a miss that ends the run. Microbe Patrol's
 * upgrade quiz had this shape until 2026-12-01; no game has it now, and these tests are of the card alone.
 */
const stopAtFirstMiss: QuizVerdictFn = results => (results[0] === false ? 'stopped' : results.length >= 4 ? 'done' : 'pending');

type Props = React.ComponentProps<typeof QuizBatchOverlay>;

function setup(overrides: Partial<Props> = {}) {
    let n = 0;
    const generator = vi.fn((): QuizQuestion => {
        n += 1;
        return { kind: 'numeric', skill: 'math-add', level: 0, text: `${n} + ${n} = ?`, answer: 2 * n };
    });
    const props: Props = {
        open: true,
        title: 'Power-up quiz',
        length: 4,
        generator,
        verdict: stopAtFirstMiss,
        onAnswered: vi.fn(),
        onFinish: vi.fn(),
        resultLabel: () => 'The result line',
        ...overrides,
    };
    render(<QuizBatchOverlay {...props} />);
    const submit = (value: number) => {
        for (const digit of String(value)) fireEvent.click(screen.getByRole('button', { name: digit }));
        fireEvent.click(screen.getByRole('button', { name: '✓' }));
    };
    return { generator, right: () => submit(2 * n), wrong: () => submit(2 * n + 1) };
}

const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const HINT = 'Get the first one right!';

describe('QuizBatchOverlay — hint and end reveal', () => {
    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });

    it('shows the hint under the title on the first question only', () => {
        const quiz = setup({ hint: HINT });
        expect(screen.getByText(HINT)).toBeDefined();
        quiz.right();
        expect(screen.queryByText(HINT)).toBeNull();
        wait(RIGHT_DWELL);
        expect(quiz.generator).toHaveBeenCalledTimes(2);
        expect(screen.queryByText(HINT)).toBeNull();
    });

    it('no hint unless the caller gives one', () => {
        setup();
        expect(screen.queryByText(HINT)).toBeNull();
    });

    it('the run hint takes the hint\'s line after the first answer, from the answers so far, while the run goes on', () => {
        const runHint = vi.fn((results: readonly boolean[]) => (results.every(Boolean) ? 'All 4 right: a bonus!' : undefined));
        const quiz = setup({ hint: HINT, runHint });
        expect(screen.getByText(HINT)).toBeDefined();
        expect(screen.queryByText('All 4 right: a bonus!')).toBeNull();
        quiz.right();
        expect(screen.queryByText(HINT)).toBeNull();
        expect(screen.getByText('All 4 right: a bonus!')).toBeDefined();
        wait(RIGHT_DWELL);
        expect(screen.getByText('All 4 right: a bonus!')).toBeDefined();
        quiz.wrong(); // the bonus is out of reach: the caller's function says so
        expect(screen.queryByText('All 4 right: a bonus!')).toBeNull();
        expect(runHint).toHaveBeenLastCalledWith([true, false]);
    });

    it('no run hint once the run has ended: neither after a first miss nor on the result line', () => {
        const runHint = () => 'Still going';
        const stopped = setup({ runHint });
        stopped.wrong();
        expect(screen.queryByText('Still going')).toBeNull();
        wait(REVEAL);
        expect(screen.getByText('The result line')).toBeDefined();
        expect(screen.queryByText('Still going')).toBeNull();
    });

    it('the run hint shows from the second question to the last answer, then the result line stands alone', () => {
        const quiz = setup({ runHint: () => 'Still going' });
        for (let q = 0; q < 3; q++) { quiz.right(); expect(screen.getByText('Still going')).toBeDefined(); wait(RIGHT_DWELL); }
        quiz.right();
        expect(screen.queryByText('Still going')).toBeNull();
        wait(RIGHT_DWELL);
        expect(screen.getByText('The result line')).toBeDefined();
        expect(screen.queryByText('Still going')).toBeNull();
    });

    it(`a miss that ends the run keeps the answer up for endRevealMs, not ${REVEAL} ms`, () => {
        const quiz = setup({ endRevealMs: 3000 });
        quiz.wrong();
        expect(screen.getByText('The answer is 2')).toBeDefined();
        wait(REVEAL);
        expect(screen.getByText('The answer is 2')).toBeDefined();
        expect(screen.queryByText('The result line')).toBeNull();
        wait(3000 - REVEAL - 1);
        expect(screen.getByText('The answer is 2')).toBeDefined();
        wait(1);
        expect(screen.getByText('The result line')).toBeDefined();
    });

    it(`by default a run-ending miss reveals for ${REVEAL} ms, as before`, () => {
        const quiz = setup();
        quiz.wrong();
        wait(REVEAL - 1);
        expect(screen.getByText('The answer is 2')).toBeDefined();
        wait(1);
        expect(screen.getByText('The result line')).toBeDefined();
    });

    it(`a miss the run goes on after still reveals for ${REVEAL} ms, even with endRevealMs`, () => {
        const quiz = setup({ endRevealMs: 3000 });
        quiz.right();
        wait(RIGHT_DWELL);
        quiz.wrong();
        wait(REVEAL - 1);
        expect(quiz.generator).toHaveBeenCalledTimes(2);
        wait(1);
        expect(quiz.generator).toHaveBeenCalledTimes(3);
    });
});
