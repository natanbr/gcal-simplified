// ============================================================
// Quiz Module — Batch quiz shell (presentation only)
// The dimmed backdrop, the card, the title, the per-question
// result slots and the two text lines of QuizBatchOverlay. No
// state, no timers. Colours come only from the --mc-quiz-*
// tokens (translucency through color-mix, never a raw value).
// ⚠️  Internal to src/mission-control/games/quiz/ only.
// ============================================================

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';

/** Card accent. 'reward' tints the frame with the "correct" green (an upgrade quiz). */
export type QuizBatchTone = 'neutral' | 'reward';

const FONT = "'Nunito', sans-serif";
const mix = (token: string, percent: number) => `color-mix(in srgb, var(${token}) ${percent}%, transparent)`;

const FRAME: Record<QuizBatchTone, string> = {
    neutral: `2px solid ${mix('--mc-quiz-text-muted', 20)}`,
    reward: `2px solid ${mix('--mc-quiz-correct', 55)}`,
};

interface QuizBatchCardProps {
    title: string;
    tone: QuizBatchTone;
    /** A smaller line under the title; none when absent. */
    hint?: string;
    children: ReactNode;
}

export function QuizBatchCard({ title, tone, hint, children }: QuizBatchCardProps) {
    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            style={{
                position: 'absolute',
                inset: 0,
                background: mix('--mc-quiz-surface-lo', 88),
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 20,
                backdropFilter: 'blur(4px)',
            }}
        >
            <motion.div
                role="dialog"
                aria-modal="true"
                aria-label={title}
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 22 }}
                style={{
                    background: 'linear-gradient(145deg, var(--mc-quiz-surface-hi), var(--mc-quiz-surface-lo))',
                    borderRadius: 28,
                    border: FRAME[tone],
                    padding: 'var(--mc-quiz-card-pad, 32px 36px 36px)',
                    margin: 'var(--mc-quiz-card-margin, 40px)',
                    width: 'min(440px, calc(90vw - 80px))',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 'var(--mc-quiz-card-gap, 14px)',
                    boxShadow: `0 20px 60px ${mix('--mc-quiz-surface-lo', 70)}`,
                    position: 'relative',
                    overflow: 'hidden',
                    // Touch display: no double-tap zoom delay, no text selection on a long press.
                    touchAction: 'manipulation',
                    userSelect: 'none',
                }}
            >
                <div style={{ fontSize: 18, fontWeight: 900, color: 'var(--mc-quiz-text)', fontFamily: FONT, textAlign: 'center' }}>
                    {title}
                </div>
                {hint && (
                    <div style={{ marginTop: -6, fontSize: 18, fontWeight: 800, color: 'var(--mc-quiz-text-soft)', fontFamily: FONT, textAlign: 'center' }}>
                        {hint}
                    </div>
                )}
                {children}
            </motion.div>
        </motion.div>
    );
}

interface QuizBatchDotsProps {
    length: number;
    results: readonly boolean[];
    /** Index of the question on screen, ringed; null when none is being asked. */
    current: number | null;
}

/** One slot per question: green right, red wrong, empty not answered yet. */
export function QuizBatchDots({ length, results, current }: QuizBatchDotsProps) {
    return (
        <ol aria-label="Answers" style={{ display: 'flex', gap: 10, listStyle: 'none', margin: 0, padding: 0 }}>
            {Array.from({ length }, (_, i) => {
                const result = results[i];
                const state = result === undefined ? 'not answered yet' : result ? 'right' : 'wrong';
                const fill = result === undefined
                    ? mix('--mc-quiz-text', 15)
                    : result ? 'var(--mc-quiz-correct)' : 'var(--mc-quiz-wrong)';
                return (
                    <li
                        key={i}
                        aria-label={`Question ${i + 1}: ${state}`}
                        style={{
                            width: 16,
                            height: 16,
                            borderRadius: '50%',
                            background: fill,
                            border: i === current
                                ? '2px solid var(--mc-quiz-text-soft)'
                                : `2px solid ${mix('--mc-quiz-text', 20)}`,
                            transition: 'background 0.3s, border-color 0.3s',
                        }}
                    />
                );
            })}
        </ol>
    );
}

/** Fixed-height line under the dots: the right answer after a numeric miss. Holds its
 *  height while empty so the numpad does not jump when the answer appears. */
export function RevealLine({ text }: { text: string | null }) {
    return (
        <div
            role={text ? 'status' : undefined}
            style={{
                minHeight: 28,
                fontSize: 20,
                fontWeight: 800,
                color: 'var(--mc-quiz-correct)',
                fontFamily: FONT,
                textAlign: 'center',
            }}
        >
            {text}
        </div>
    );
}

/** The caller's verdict line, shown after the last answer in place of the panel. */
export function ResultLine({ text }: { text: string }) {
    return (
        <div
            role="status"
            style={{
                padding: '28px 8px',
                fontSize: 26,
                fontWeight: 900,
                color: 'var(--mc-quiz-text)',
                fontFamily: FONT,
                textAlign: 'center',
                lineHeight: 1.25,
            }}
        >
            {text}
        </div>
    );
}
