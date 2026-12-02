// ============================================================
// Quiz Module — one N-question run (pure reducer)
// Scores a fixed-length quiz in which only the FIRST try of each
// question counts. The caller's `verdict` decides when the run
// ends (pass or fail early, stop at a first miss, ...); reaching
// N answers always ends it. Game-agnostic: no game's rules here.
// Today's callers: Microbe Patrol's continue quiz passes or fails
// early; its upgrade quiz always asks all N (owner, 2026-12-01).
// ⚠️  Internal to src/mission-control/games/quiz/ only.
// ============================================================

/**
 * Where a run stands. Everything but 'pending' ends it. No production verdict returns 'stopped' since
 * 2026-12-01 (Microbe Patrol's upgrade quiz no longer stops at a first miss); it stays for a caller that
 * ends a run early with neither a pass nor a fail, and the quiz module's tests still play it.
 */
export type QuizBatchVerdict = 'pending' | 'passed' | 'failed' | 'stopped' | 'done';
export type QuizRunEnd = Exclude<QuizBatchVerdict, 'pending'>;
export type QuizVerdictFn = (results: readonly boolean[]) => QuizBatchVerdict;

export interface QuizRunPolicy {
    /** Questions in the run, N. */
    length: number;
    verdict: QuizVerdictFn;
}

export interface QuizRunState {
    /** Questions answered so far (always `results.length`): also the index of the next one. */
    readonly asked: number;
    /** First-try correctness, in the order asked. */
    readonly results: readonly boolean[];
    readonly status: QuizBatchVerdict;
}

export type QuizRunAction = { type: 'answered'; firstTryCorrect: boolean };
export type QuizRunReducer = (state: QuizRunState, action: QuizRunAction) => QuizRunState;

export const QUIZ_RUN_START: QuizRunState = { asked: 0, results: [], status: 'pending' };

/**
 * N as a whole number of at least 1. A length of 0, NaN or Infinity would make
 * "N answers reached" unreachable: an endless quiz on an overlay the child
 * cannot close.
 */
export function quizRunLength(length: number): number {
    return Number.isFinite(length) && length >= 1 ? Math.floor(length) : 1;
}

/**
 * The reducer for one run under `policy`. An answer after the run has ended
 * returns the same state. A verdict still 'pending' at N answers ends as 'done'.
 */
export function quizRunReducer(policy: QuizRunPolicy): QuizRunReducer {
    const limit = quizRunLength(policy.length);
    return (state, action) => {
        if (state.status !== 'pending') return state;
        const results = [...state.results, action.firstTryCorrect];
        const verdict = policy.verdict(results);
        const status = verdict !== 'pending' ? verdict : results.length >= limit ? 'done' : 'pending';
        return { asked: results.length, results, status };
    };
}
