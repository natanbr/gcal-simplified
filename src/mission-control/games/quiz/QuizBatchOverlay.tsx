// ============================================================
// Quiz Module — Batch Quiz Overlay (N questions, first try final)
// Asks a fixed run of questions one by one and reports, per
// question, whether the FIRST attempt was right. Unlike
// QuizOverlay there is no retry: a wrong first attempt shows the
// right answer for a moment and the next question follows. The
// caller's `verdict` may end the run early (pass or fail early;
// 'stopped' too, which no game returns since 2026-12-01: the
// upgrade quiz asks all N); then a result line, then `onFinish`. A
// caller may add a `hint` under the title for the first question,
// a `runHint` on that line after it while the run goes on, and hold
// a run-ending miss's answer longer (`endRevealMs`).
// Not cancellable: the engine's pending-question pin makes a
// back-out a non-reroll anyway, and both callers need an answer.
//
// Scoring contract (as QuizOverlay): `onAnswered` fires exactly
// once per question, at the first-attempt moment. It is the only
// thing that clears the engine's pending-question slot.
// ⚠️  Internal to src/mission-control/games/quiz/ only.
// ============================================================

import { useCallback, useEffect, useRef, useState } from 'react';
import type { QuizFeedback, QuizGenerator, QuizQuestion } from './types';
import { Fireworks } from './Fireworks';
import { NumericPanel } from './NumericPanel';
import { ChoicePanel } from './ChoicePanel';
import { QuizBatchCard, QuizBatchDots, ResultLine, RevealLine, type QuizBatchTone } from './QuizBatchShell';
import {
    QUIZ_RUN_START,
    quizRunLength,
    quizRunReducer,
    type QuizRunEnd,
    type QuizRunState,
    type QuizVerdictFn,
} from './quizRun';

export type { QuizBatchTone } from './QuizBatchShell';

/** Success flash before the next question (QuizOverlay's dwell). */
const RIGHT_DWELL_MS = 600;
/** How long the right answer stays up after a wrong first attempt. */
const REVEAL_MS = 1800;
/** How long the result line shows before `onFinish`. */
const RESULT_MS = 1200;

/**
 * next     → a question is due (the generation effect serves it)
 * asking   → waiting for the first attempt
 * right    → first attempt right: fireworks, then next / result
 * reveal   → first attempt wrong: the answer is shown, then next / result
 * result   → the run has ended: the caller's line, then onFinish
 * finished → onFinish has fired; the card waits for the caller to close it
 */
type Stage = 'next' | 'asking' | 'right' | 'reveal' | 'result' | 'finished';

const NO_DEAD_CHOICES: number[] = [];
const ignoreDirty = () => {};

export interface QuizBatchOverlayProps {
    open: boolean;
    title: string;
    /** Questions in the run (N). */
    length: number;
    /** The engine's generator; called once per question, inside an effect. */
    generator: QuizGenerator;
    /** Decides when the run ends; 'pending' keeps asking (up to N). */
    verdict: QuizVerdictFn;
    /** The engine's recorder. REQUIRED: fired once per question at the first attempt. */
    onAnswered: (question: QuizQuestion, firstTry: boolean) => void;
    /** Fired when the overlay closes or unmounts while open: ends the engine's mercy scope. */
    onClosed?: () => void;
    /** Fired once per run, after the result line. Not fired if the overlay closes first. */
    onFinish: (results: boolean[], verdict: QuizRunEnd) => void;
    /** The caller's copy for the result line. */
    resultLabel: (results: readonly boolean[], verdict: QuizRunEnd) => string;
    tone?: QuizBatchTone;
    /** A line under the title while the first question is asked. */
    hint?: string;
    /**
     * The same line after the first answer, while the run goes on, from the answers so far (undefined: none).
     * It never shows once the run has ended, so the result line stands alone.
     */
    runHint?: (results: readonly boolean[]) => string | undefined;
    /** How long the right answer stays up after a miss that ENDS the run (default REVEAL_MS, as any miss). */
    endRevealMs?: number;
}

export function QuizBatchOverlay({
    open,
    title,
    length,
    generator,
    verdict,
    onAnswered,
    onClosed,
    onFinish,
    resultLabel,
    tone = 'neutral',
    hint,
    runHint,
    endRevealMs = REVEAL_MS,
}: QuizBatchOverlayProps) {
    const [question, setQuestion] = useState<QuizQuestion | null>(null);
    const [run, setRun] = useState<QuizRunState>(QUIZ_RUN_START);
    const [stage, setStage] = useState<Stage>('next');
    /** The wrong choice tapped (choice questions), shown crossed out during the reveal. */
    const [missedChoice, setMissedChoice] = useState<number | null>(null);
    /** The first attempt of the question on screen has been taken (and reported). */
    const answeredRef = useRef(false);

    // Callbacks read at timer time, so a parent re-render with new lambdas
    // neither restarts a dwell nor reports to a stale callback.
    const onFinishRef = useRef(onFinish);
    onFinishRef.current = onFinish;
    const openRef = useRef(open);
    openRef.current = open;

    // One question per slot. Generation happens here (never in render) because
    // the engine's generator advances session state per call; the key guard
    // makes the effect idempotent, so StrictMode's double-invoke cannot burn a
    // question. Closing resets the run, so the next open is a fresh quiz.
    const generatedForRef = useRef<number | null>(null);
    useEffect(() => {
        if (!open) {
            generatedForRef.current = null;
            setQuestion(null);
            setRun(QUIZ_RUN_START);
            setStage('next');
            setMissedChoice(null);
            return;
        }
        if (stage !== 'next' || generatedForRef.current === run.asked) return;
        generatedForRef.current = run.asked;
        answeredRef.current = false;
        setQuestion(generator());
        setMissedChoice(null);
        setStage('asking');
    }, [open, stage, run.asked, generator]);

    // Closing ends the engine's mercy scope for this quiz (as QuizOverlay).
    const wasOpen = useRef(open);
    useEffect(() => {
        if (wasOpen.current && !open) onClosed?.();
        wasOpen.current = open;
    }, [open, onClosed]);
    const onClosedRef = useRef(onClosed);
    onClosedRef.current = onClosed;
    useEffect(() => () => { if (wasOpen.current) onClosedRef.current?.(); }, []);

    // Dwells. Effect-scoped, so closing or unmounting cancels them. `run` only
    // changes at a first attempt, together with `stage`, so no dwell restarts.
    useEffect(() => {
        if (!open) return;
        if (stage === 'right' || stage === 'reveal') {
            const goesOn = run.status === 'pending';
            const dwell = stage === 'right' ? RIGHT_DWELL_MS : goesOn ? REVEAL_MS : endRevealMs;
            const timer = setTimeout(() => setStage(goesOn ? 'next' : 'result'), dwell);
            return () => clearTimeout(timer);
        }
        const status = run.status;
        if (stage === 'result' && status !== 'pending') {
            const results = run.results;
            const timer = setTimeout(() => {
                if (!openRef.current) return;
                setStage('finished');
                onFinishRef.current([...results], status);
            }, RESULT_MS);
            return () => clearTimeout(timer);
        }
    }, [open, stage, run, endRevealMs]);

    /** The first attempt of the question on screen: final, reported once. */
    const settle = useCallback((correct: boolean, missed: number | null) => {
        if (!question || stage !== 'asking' || answeredRef.current) return;
        answeredRef.current = true;
        onAnswered(question, correct);
        const reduce = quizRunReducer({ length, verdict });
        setRun(prev => reduce(prev, { type: 'answered', firstTryCorrect: correct }));
        setMissedChoice(missed);
        setStage(correct ? 'right' : 'reveal');
    }, [question, stage, onAnswered, length, verdict]);

    const handleNumericSubmit = useCallback((answer: number) => {
        if (question?.kind !== 'numeric') return;
        settle(answer === question.answer, null);
    }, [question, settle]);

    const handlePick = useCallback((index: number) => {
        if (question?.kind !== 'choice') return;
        const correct = index === question.correctIndex;
        settle(correct, correct ? null : index);
    }, [question, settle]);

    if (!open || !question) return null;

    const status = run.status;
    const ended = (stage === 'result' || stage === 'finished') && status !== 'pending';
    // Choice: 'found' is the panel's "right answer shown" state (it highlights the
    // right choice and disables the grid). Numeric: 'wrong' shows the ✗.
    const lineUnderTitle = run.results.length === 0 ? hint : status === 'pending' ? runHint?.(run.results) : undefined;
    const feedback: QuizFeedback = stage === 'right' ? 'correct'
        : stage === 'reveal' ? (question.kind === 'choice' ? 'found' : 'wrong')
            : null;

    return (
        <QuizBatchCard title={title} tone={tone} hint={lineUnderTitle}>
            <Fireworks trigger={stage === 'right'} />
            <QuizBatchDots
                length={quizRunLength(length)}
                results={run.results}
                current={stage === 'asking' ? run.asked : null}
            />
            {ended ? (
                <ResultLine text={resultLabel(run.results, status)} />
            ) : question.kind === 'numeric' ? (
                <>
                    <RevealLine text={stage === 'reveal' ? `The answer is ${question.answer}` : null} />
                    <NumericPanel
                        question={question}
                        feedback={feedback}
                        onDirty={ignoreDirty}
                        onSubmit={handleNumericSubmit}
                    />
                </>
            ) : (
                <ChoicePanel
                    question={question}
                    feedback={feedback}
                    deadChoices={missedChoice === null ? NO_DEAD_CHOICES : [missedChoice]}
                    locked={stage !== 'asking'}
                    onPick={handlePick}
                />
            )}
        </QuizBatchCard>
    );
}
