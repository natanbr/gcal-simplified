// ============================================================
// Microbe Patrol — Full-Screen Overlay
// Entry-point component rendered by MissionControl (same shell as the
// other quick games: 90vw x 90vh modal, header with the title, the HUD
// and Close; ESC closes). Composes the canvas, the HUD, the screens
// and the two quizzes (upgrade, another round) around the phase state
// machine in useInvadersGame. `onClose(score)` fires once per game.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { QuizBatchOverlay } from '../quiz/QuizBatchOverlay';
import type { QuizEngineApi } from '../quiz/types';
import { QUIZ_LENGTH } from './types';
import { continueVerdict, upgradeVerdict } from './upgradeRules';
import { useInvadersGame } from './useInvadersGame';
import { InvadersCanvas, type CanvasStatus } from './InvadersCanvas';
import { releaseGameAssets } from './render/assets';
import { InvadersHud, WeaponStrip } from './InvadersHud';
import { ContinueOfferScreen, LevelClearBanner, PausedScreen, WaitingScreen } from './InvadersScreens';
import { UpgradePickScreen } from './UpgradePickScreen';
import {
    CONTINUE_QUIZ_TITLE, continueResultLine, upgradeQuizHint, upgradeQuizTitle, upgradeResultLine, upgradeRunHint,
} from './weaponInfo';

/**
 * A miss on the last question ends the quiz: its right answer stays up this long (not the usual
 * 1.8 s) so a young reader sees it before the result line takes its place. No other miss ends
 * the upgrade quiz (owner, 2026-12-01: all 4 questions are always asked).
 */
const LAST_MISS_REVEAL_MS = 3000;

interface InvadersGameOverlayProps {
    open: boolean;
    onClose: (score: number) => void;
    engine: QuizEngineApi;
}

export function InvadersGameOverlay({ open, onClose, engine }: InvadersGameOverlayProps) {
    const game = useInvadersGame(open, engine);
    const { screen, hud, closeGame } = game;
    const [status, setStatus] = useState<CanvasStatus>('loading');
    const [loadAttempt, setLoadAttempt] = useState(0);
    const retryLoad = useCallback(() => setLoadAttempt(n => n + 1), []);

    // This overlay stays mounted while Mission Control is, so a second game in one visit draws at once;
    // leaving Mission Control unmounts it, and the kept sprites and background (29-117 MB) go with it.
    useEffect(() => releaseGameAssets, []);

    // onClose fires once per opening, whichever of Close, ESC or Done comes first.
    const closedRef = useRef(false);
    useEffect(() => {
        if (open) closedRef.current = false;
    }, [open]);
    const handleClose = useCallback(() => {
        if (closedRef.current) return;
        closedRef.current = true;
        onClose(closeGame());
    }, [onClose, closeGame]);

    useEffect(() => {
        if (!open) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') handleClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, handleClose]);

    // The quiz is scored against the loadout from before it: the HUD is not pushed while the quiz is up.
    const capsule = screen.phase === 'upgrade-quiz' ? screen.capsule : 'cannon';
    const upgradeLabel = useCallback(
        (results: readonly boolean[]) => upgradeResultLine(results, capsule, hud.weapons, hud.level),
        [capsule, hud.weapons, hud.level],
    );
    // The line under the title: what 1 and 3 right earn on the first question, then, from the answers so far, the
    // cards 3 right adds while it can be reached, else the power-up won or what 1 right earns. One line (weaponInfo.test.ts).
    const upgradeHint = screen.phase === 'upgrade-quiz' ? upgradeQuizHint(capsule, hud.weapons) : undefined;
    const runHint = useCallback(
        (results: readonly boolean[]) => upgradeRunHint(results, capsule, hud.weapons),
        [capsule, hud.weapons],
    );

    return (
        <AnimatePresence>
            {open && (
                <motion.div
                    className="fixed inset-0 z-[1000] bg-black/85 flex items-center justify-center"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25 }}
                >
                    <motion.div
                        className="bg-gradient-to-br from-slate-800 to-slate-900 border-2 border-teal-300/15 rounded-[28px] shadow-[0_25px_80px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.06)] flex flex-col overflow-hidden w-[90vw] h-[90vh]"
                        initial={{ scale: 0.88, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.92, opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 300, damping: 24 }}
                    >
                        {/* ── Header: title, HUD, close ── */}
                        <div className="flex items-center justify-between gap-4 py-2.5 px-5 border-b border-white/5">
                            <div className="font-sans text-[20px] font-black text-slate-50 tracking-[0.02em] whitespace-nowrap">
                                🦠 Microbe Patrol
                            </div>
                            <InvadersHud hud={hud} />
                            <button
                                type="button"
                                className="min-h-[44px] bg-red-500/15 border-[1.5px] border-red-500/35 rounded-xl px-4 font-sans text-[15px] font-extrabold text-red-300 cursor-pointer transition-colors hover:bg-red-500/30 hover:text-red-200"
                                onClick={handleClose}
                            >
                                ✕ Close
                            </button>
                        </div>

                        {/* ── Game area ── */}
                        <div className="relative flex-1 min-h-0 overflow-hidden">
                            <InvadersCanvas
                                worldRef={game.worldRef}
                                rendererRef={game.rendererRef}
                                running={game.running}
                                phase={screen.phase}
                                attempt={loadAttempt}
                                pointer={game.pointer}
                                onStatus={setStatus}
                            />
                            <WeaponStrip weapons={hud.weapons} />

                            {screen.phase === 'waiting' && <WaitingScreen status={status} onPlay={game.start} onRetry={retryLoad} />}
                            {screen.phase === 'playing' && game.paused && <PausedScreen onResume={game.resume} />}
                            {screen.phase === 'level-clear' && <LevelClearBanner level={screen.level} />}
                            {screen.phase === 'continue-offer' && (
                                <ContinueOfferScreen
                                    score={hud.score}
                                    retry={screen.retry}
                                    onAgain={game.startContinueQuiz}
                                    onDone={handleClose}
                                />
                            )}
                            {screen.phase === 'upgrade-pick' && (
                                <UpgradePickScreen
                                    weapon={screen.weapon}
                                    choices={screen.choices}
                                    weapons={hud.weapons}
                                    onPick={game.pickExtra}
                                />
                            )}

                            {/* Neither quiz can be cancelled; Close (or ESC) ends the whole game. */}
                            <QuizBatchOverlay
                                open={screen.phase === 'upgrade-quiz'}
                                title={upgradeQuizTitle(capsule)}
                                length={QUIZ_LENGTH}
                                generator={game.quizGenerator}
                                verdict={upgradeVerdict}
                                onAnswered={engine.onAnswered}
                                onClosed={engine.notifyQuizClosed}
                                onFinish={game.finishUpgradeQuiz}
                                resultLabel={upgradeLabel}
                                tone="reward"
                                hint={upgradeHint}
                                runHint={runHint}
                                endRevealMs={LAST_MISS_REVEAL_MS}
                            />
                            <QuizBatchOverlay
                                open={screen.phase === 'continue-quiz'}
                                title={CONTINUE_QUIZ_TITLE}
                                length={QUIZ_LENGTH}
                                generator={game.quizGenerator}
                                verdict={continueVerdict}
                                onAnswered={engine.onAnswered}
                                onClosed={engine.notifyQuizClosed}
                                onFinish={game.finishContinueQuiz}
                                resultLabel={(_, verdict) => continueResultLine(verdict)}
                            />
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
