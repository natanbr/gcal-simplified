// ============================================================
// Microbe Patrol — the screens over the field (no game logic)
// Start (with the two controls drawn as big arrows), "level cleared",
// "Another round?" and "Paused". Each covers the game area over the
// still frame and fades in once (no loop: nothing here may animate
// forever). Buttons are 56 px tall at least: the child plays on a
// touch display. "Another round?" ignores taps for a moment after it
// appears (useTapGuard): the child may still be mashing the field.
// The pick screen (3 or 4 right) is UpgradePickScreen.tsx.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import type { CanvasStatus } from './InvadersCanvas';
import { useTapGuard } from './useTapGuard';

const PRIMARY = 'min-h-[56px] min-w-[160px] rounded-2xl px-8 text-[20px] font-black text-white transition-colors '
    + 'bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-600 disabled:text-slate-300 disabled:cursor-not-allowed';
const SECONDARY = 'min-h-[56px] min-w-[140px] rounded-2xl px-8 text-[20px] font-black text-white transition-colors '
    + 'bg-slate-600 hover:bg-slate-500';
const ARROW = 'text-[64px] font-black leading-none text-teal-300';

export function ScreenCard({ label, children }: { label: string; children: ReactNode }) {
    return (
        <motion.div
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/60"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2 }}
        >
            <motion.div
                role="dialog"
                aria-label={label}
                className="mx-4 flex max-w-[560px] flex-col items-center gap-5 rounded-3xl border border-white/10 bg-slate-800 px-8 py-7 text-center shadow-lg"
                style={{ touchAction: 'manipulation' }}
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 24 }}
            >
                {children}
            </motion.div>
        </motion.div>
    );
}

interface WaitingProps {
    status: CanvasStatus;
    onPlay: () => void;
    /** Loads the field again. Closing instead would spend the quick-game token for nothing. */
    onRetry: () => void;
}

export function WaitingScreen({ status, onPlay, onRetry }: WaitingProps) {
    return (
        <ScreenCard label="Microbe Patrol">
            <h2 className="m-0 text-[34px] font-black text-slate-50">🦠 Microbe Patrol</h2>
            <div className="flex items-center justify-center gap-5">
                <span aria-hidden="true" className={ARROW}>◀</span>
                <p className="m-0 text-[22px] font-extrabold leading-snug text-slate-50">Touch the left or right side to move!</p>
                <span aria-hidden="true" className={ARROW}>▶</span>
            </div>
            <p className="m-0 text-[20px] font-bold leading-snug text-slate-300">
                Grab capsules, answer questions to power up!
            </p>
            {status === 'failed' ? (
                <>
                    <p role="alert" className="m-0 text-[18px] font-bold text-red-300">The game could not load.</p>
                    <button type="button" className={PRIMARY} onClick={onRetry}>Retry</button>
                </>
            ) : (
                <button type="button" className={PRIMARY} disabled={status !== 'ready'} onClick={onPlay}>
                    {status === 'ready' ? '▶ Play' : 'Loading…'}
                </button>
            )}
        </ScreenCard>
    );
}

export function LevelClearBanner({ level }: { level: number }) {
    return (
        <motion.div
            role="status"
            className="pointer-events-none absolute inset-x-0 top-1/3 z-30 flex justify-center"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
        >
            <div className="rounded-3xl border border-teal-300/40 bg-slate-900/85 px-10 py-5 text-center">
                <div className="text-[34px] font-black text-amber-300">🎉 Level {level} clear!</div>
                <div className="mt-1 text-[20px] font-bold text-slate-200">Get ready for level {level + 1}</div>
            </div>
        </motion.div>
    );
}

interface ContinueOfferProps {
    score: number;
    /** A continue quiz was just failed: the same offer, worded as a retry. */
    retry: boolean;
    onAgain: () => void;
    onDone: () => void;
}

export function ContinueOfferScreen({ score, retry, onAgain, onDone }: ContinueOfferProps) {
    const guard = useTapGuard();
    return (
        <ScreenCard label="Another round?">
            <div className="text-[44px] leading-none">{retry ? '🙈' : '💥'}</div>
            <h2 className="m-0 text-[30px] font-black text-slate-50">{retry ? 'Not this time!' : 'Out of lives!'}</h2>
            <p className="m-0 text-[22px] font-extrabold text-slate-300">
                Score <span className="tabular-nums text-amber-300">{Math.floor(score)}</span>
            </p>
            <p className="m-0 text-[20px] font-bold text-slate-200">Another round? Answer 3 of 4 right.</p>
            <div className="flex flex-wrap justify-center gap-4">
                <button type="button" className={PRIMARY} onClick={guard(onAgain)}>
                    {retry ? 'Try again' : 'Another round'}
                </button>
                <button type="button" className={SECONDARY} onClick={guard(onDone)}>Done</button>
            </div>
        </ScreenCard>
    );
}

/** The window lost focus or was hidden mid-play: the game waits for the child, not for the focus. */
export function PausedScreen({ onResume }: { onResume: () => void }) {
    return (
        <button
            type="button"
            aria-label="Paused — touch to continue"
            onClick={onResume}
            className="absolute inset-0 z-30 flex cursor-pointer items-center justify-center border-0 bg-black/40 p-0"
            style={{ touchAction: 'manipulation' }}
        >
            <span className="rounded-3xl border border-white/10 bg-slate-800 px-8 py-5 text-[24px] font-black text-slate-50 shadow-lg">
                ⏸ Paused — touch to continue
            </span>
        </button>
    );
}
