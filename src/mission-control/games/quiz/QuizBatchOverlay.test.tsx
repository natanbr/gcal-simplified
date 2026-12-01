import React, { StrictMode } from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { QuizBatchOverlay } from './QuizBatchOverlay';
import { stubEngine } from './quizTestKit';
import type { ChoiceQuizQuestion, QuizQuestion } from './types';
import type { QuizVerdictFn } from './quizRun';
// Test-only: the two real policies of the first caller. Production quiz code
// never imports a game (the module stays game-agnostic).
import { continueVerdict, upgradeVerdict } from '../invaders/upgradeRules';

vi.mock('./Fireworks', () => ({
    Fireworks: () => <div data-testid="fireworks-mock" />,
}));

const upgradePolicy: QuizVerdictFn = results => upgradeVerdict(results);
const continuePolicy: QuizVerdictFn = results => continueVerdict(results);

// The overlay's dwell timings (QuizBatchOverlay.tsx).
const RIGHT_DWELL = 600;
const REVEAL = 1800;
const RESULT = 1200;

/** "n + n = ?" with a fresh question per call, so a regeneration is visible. */
function countingNumeric() {
    const served: QuizQuestion[] = [];
    const generator = vi.fn((): QuizQuestion => {
        const n = served.length + 1;
        const question: QuizQuestion = { kind: 'numeric', skill: 'math-add', level: 0, text: `${n} + ${n} = ?`, answer: 2 * n };
        served.push(question);
        return question;
    });
    return { generator, served, current: () => served[served.length - 1] };
}

function choiceQuestion(wordId = 'dog'): ChoiceQuizQuestion {
    return {
        kind: 'choice', skill: 'read-pic-word', level: 3, wordId,
        prompt: { display: 'emoji', emoji: '🐶' },
        choices: [
            { label: 'dig', render: 'word' }, { label: 'dog', render: 'word' },
            { label: 'dot', render: 'word' }, { label: 'dug', render: 'word' },
        ],
        correctIndex: 1,
    };
}

type Props = React.ComponentProps<typeof QuizBatchOverlay>;

function setup(overrides: Partial<Props> = {}, { strict = false } = {}) {
    const numeric = countingNumeric();
    const props: Props = {
        open: true,
        title: 'Power-up quiz',
        length: 4,
        generator: numeric.generator,
        verdict: upgradePolicy,
        onAnswered: vi.fn(),
        onFinish: vi.fn(),
        resultLabel: (results, verdict) => `${verdict}: ${results.filter(Boolean).length} right`,
        ...overrides,
    };
    const tree = (p: Props) => (strict ? <StrictMode><QuizBatchOverlay {...p} /></StrictMode> : <QuizBatchOverlay {...p} />);
    const utils = render(tree(props));
    return { ...utils, props, numeric, rerenderWith: (patch: Partial<Props>) => utils.rerender(tree({ ...props, ...patch })) };
}

function submitNumber(value: number) {
    for (const digit of String(value)) fireEvent.click(screen.getByRole('button', { name: digit }));
    fireEvent.click(screen.getByRole('button', { name: '✓' }));
}

type Numeric = ReturnType<typeof countingNumeric>;
const answerOf = (numeric: Numeric) => {
    const question = numeric.current();
    if (question.kind !== 'numeric') throw new Error('expected a numeric question');
    return question.answer;
};
const answerRight = (numeric: Numeric) => submitNumber(answerOf(numeric));
const answerWrong = (numeric: Numeric) => submitNumber(answerOf(numeric) + 1);
const dots = () => screen.getAllByRole('listitem').map(li => li.getAttribute('aria-label'));
/** One act per stage: React commits (and arms the next stage's timer) only when an act ends. */
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

describe('QuizBatchOverlay', { timeout: 20000 }, () => {
    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });

    it('renders nothing and asks nothing while closed', () => {
        const { container, numeric } = setup({ open: false });
        expect(container.firstChild).toBeNull();
        expect(numeric.generator).not.toHaveBeenCalled();
    });

    it('shows the title, N empty slots, no cancel button, and asks one question', () => {
        const { numeric } = setup();
        expect(screen.getByText('Power-up quiz')).toBeDefined();
        expect(dots()).toEqual([1, 2, 3, 4].map(n => `Question ${n}: not answered yet`));
        expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
        expect(numeric.generator).toHaveBeenCalledTimes(1);
    });

    it('StrictMode does not burn a question', () => {
        const { numeric } = setup({}, { strict: true });
        expect(numeric.generator).toHaveBeenCalledTimes(1);
    });

    it('a right first try is reported once, fills the slot green, and moves on after the dwell', () => {
        const { props, numeric } = setup();
        answerRight(numeric);
        expect(props.onAnswered).toHaveBeenCalledTimes(1);
        expect(props.onAnswered).toHaveBeenLastCalledWith(numeric.served[0], true);
        expect(dots()[0]).toBe('Question 1: right');
        wait(RIGHT_DWELL - 1);
        expect(numeric.generator).toHaveBeenCalledTimes(1);
        wait(1);
        expect(numeric.generator).toHaveBeenCalledTimes(2);
        expect(props.onAnswered).toHaveBeenCalledTimes(1);
    });

    it('a wrong first try is final: the answer is shown, a later right answer is not reported and not counted', () => {
        const { props, numeric } = setup({ verdict: continuePolicy });
        answerWrong(numeric);
        expect(props.onAnswered).toHaveBeenCalledTimes(1);
        expect(props.onAnswered).toHaveBeenLastCalledWith(numeric.served[0], false);
        expect(screen.getByText('The answer is 2')).toBeDefined();
        expect(dots()[0]).toBe('Question 1: wrong');

        submitNumber(2); // the right answer, during the reveal
        expect(props.onAnswered).toHaveBeenCalledTimes(1);
        expect(dots()[0]).toBe('Question 1: wrong');

        wait(REVEAL - 1);
        expect(numeric.generator).toHaveBeenCalledTimes(1); // no retry, no replacement question
        wait(1);
        expect(numeric.generator).toHaveBeenCalledTimes(2);
        expect(screen.queryByText(/The answer is/)).toBeNull();
    });

    it('choice: a wrong tap is final, the right choice is revealed, and tapping it does not report again', () => {
        const generator = vi.fn(() => choiceQuestion());
        const { props } = setup({ generator });
        fireEvent.click(screen.getByRole('button', { name: 'dig' }));
        expect(props.onAnswered).toHaveBeenCalledTimes(1);
        expect(vi.mocked(props.onAnswered).mock.calls[0][1]).toBe(false);

        const right = screen.getByRole('button', { name: 'dog' });
        expect(right.getAttribute('style')).toContain('--mc-quiz-correct');
        fireEvent.click(right);
        fireEvent.keyDown(window, { key: '2' });
        expect(props.onAnswered).toHaveBeenCalledTimes(1);
        // Upgrade policy: no miss ends the run, so a new question follows the reveal.
        wait(REVEAL);
        expect(generator).toHaveBeenCalledTimes(2);
        expect(props.onAnswered).toHaveBeenCalledTimes(1);
        expect(props.onFinish).not.toHaveBeenCalled();
    });

    it('choice: the 1-4 keys answer, once', () => {
        const generator = vi.fn(() => choiceQuestion());
        const { props } = setup({ generator });
        fireEvent.keyDown(window, { key: '2' });
        fireEvent.keyDown(window, { key: '1' });
        expect(props.onAnswered).toHaveBeenCalledTimes(1);
        expect(vi.mocked(props.onAnswered).mock.calls[0][1]).toBe(true);
    });

    describe('upgrade policy (all four, whatever the answers; owner, 2026-12-01)', () => {
        it('a first miss does not stop it: the next question follows; four misses end the run once, as done', () => {
            const { props, numeric } = setup();
            answerWrong(numeric);
            wait(REVEAL - 1);
            expect(numeric.generator).toHaveBeenCalledTimes(1);
            wait(1);
            expect(numeric.generator).toHaveBeenCalledTimes(2);
            expect(screen.queryByRole('status')).toBeNull();
            answerWrong(numeric); wait(REVEAL);
            answerWrong(numeric); wait(REVEAL);
            answerWrong(numeric); wait(REVEAL);
            expect(screen.getByRole('status').textContent).toBe('done: 0 right');
            expect(props.onFinish).not.toHaveBeenCalled();
            wait(RESULT - 1);
            expect(props.onFinish).not.toHaveBeenCalled();
            wait(1);
            expect(props.onFinish).toHaveBeenCalledTimes(1);
            expect(props.onFinish).toHaveBeenCalledWith([false, false, false, false], 'done');
            wait(10_000);
            expect(props.onFinish).toHaveBeenCalledTimes(1);
            expect(numeric.generator).toHaveBeenCalledTimes(4);
        });

        it('a later miss does not stop it: all four are asked, each reported once', () => {
            const { props, numeric } = setup();
            answerRight(numeric); wait(RIGHT_DWELL);
            answerWrong(numeric); wait(REVEAL);
            answerRight(numeric); wait(RIGHT_DWELL);
            answerRight(numeric); wait(RIGHT_DWELL); wait(RESULT);
            expect(numeric.generator).toHaveBeenCalledTimes(4);
            expect(vi.mocked(props.onAnswered).mock.calls.map(([q, first]) => [q, first]))
                .toEqual(numeric.served.map((q, i) => [q, i !== 1]));
            expect(props.onFinish).toHaveBeenCalledTimes(1);
            expect(props.onFinish).toHaveBeenCalledWith([true, false, true, true], 'done');
            expect(dots()).toEqual(['right', 'wrong', 'right', 'right'].map((s, i) => `Question ${i + 1}: ${s}`));
        });
    });

    describe('continue policy (3 of 4, early pass or fail)', () => {
        it('passes at the third right answer without asking a fourth', () => {
            const { props, numeric } = setup({ verdict: continuePolicy });
            for (let i = 0; i < 3; i++) { answerRight(numeric); wait(RIGHT_DWELL); }
            expect(screen.getByRole('status').textContent).toBe('passed: 3 right');
            wait(RESULT);
            expect(props.onFinish).toHaveBeenCalledWith([true, true, true], 'passed');
            expect(numeric.generator).toHaveBeenCalledTimes(3);
        });

        it('fails at the second miss', () => {
            const { props, numeric } = setup({ verdict: continuePolicy });
            answerWrong(numeric); wait(REVEAL);
            answerWrong(numeric); wait(REVEAL); wait(RESULT);
            expect(props.onFinish).toHaveBeenCalledWith([false, false], 'failed');
            expect(numeric.generator).toHaveBeenCalledTimes(2);
        });
    });

    it('a parent re-render with new callbacks neither restarts the result timer nor reports twice', () => {
        const { props, numeric, rerenderWith } = setup({ verdict: continuePolicy });
        answerWrong(numeric); wait(REVEAL);
        answerWrong(numeric); wait(REVEAL); // the second miss fails the continue quiz
        wait(RESULT / 2);
        const onFinish = vi.fn();
        rerenderWith({ onFinish, verdict: results => continueVerdict(results), resultLabel: () => 'new copy' });
        wait(RESULT / 2);
        expect(onFinish).toHaveBeenCalledTimes(1);
        expect(props.onFinish).not.toHaveBeenCalled();
    });

    it('unmounting mid-dwell cancels the dwell', () => {
        const { props, numeric, unmount } = setup();
        answerRight(numeric);
        unmount();
        wait(10_000);
        expect(numeric.generator).toHaveBeenCalledTimes(1);
        expect(props.onFinish).not.toHaveBeenCalled();
    });

    it('unmounting during the result line never reports into the gone game', () => {
        const { props, numeric, unmount } = setup({ verdict: continuePolicy });
        answerWrong(numeric); wait(REVEAL);
        answerWrong(numeric); wait(REVEAL);
        expect(screen.getByRole('status').textContent).toBe('failed: 0 right');
        unmount();
        wait(10_000);
        expect(props.onFinish).not.toHaveBeenCalled();
    });

    it('closing mid-result reports nothing; reopening starts a fresh run', () => {
        const onClosed = vi.fn();
        const { props, numeric, rerenderWith } = setup({ onClosed, verdict: continuePolicy });
        answerWrong(numeric); wait(REVEAL);
        answerWrong(numeric); wait(REVEAL);
        rerenderWith({ open: false });
        expect(onClosed).toHaveBeenCalledTimes(1);
        wait(10_000);
        expect(props.onFinish).not.toHaveBeenCalled();

        rerenderWith({ open: true });
        expect(numeric.generator).toHaveBeenCalledTimes(3);
        expect(dots()[0]).toBe('Question 1: not answered yet');
        answerRight(numeric);
        expect(props.onAnswered).toHaveBeenLastCalledWith(numeric.served[2], true);
    });

    it('unmounting while open ends the engine scope (onClosed), like QuizOverlay', () => {
        const engine = stubEngine();
        const { unmount } = setup({ generator: engine.generator, onAnswered: engine.onAnswered, onClosed: engine.notifyQuizClosed });
        submitNumber(2);
        expect(engine.onAnswered).toHaveBeenCalledTimes(1);
        unmount();
        expect(engine.notifyQuizClosed).toHaveBeenCalledTimes(1);
    });
});
