// ============================================================
// Microbe Patrol — the phase state machine and the ONE rAF loop.
// React holds only the screen (InvadersScreen) and the HUD numbers;
// the world lives in a ref and is mutated in place by the simulation.
// Performance contract (docs/tasks/space-invaders/design.md):
//  * the loop runs only while open AND playing; every other phase
//    leaves the last frame on the canvas (InvadersCanvas draws one);
//  * fixed 60 Hz steps from the frame timestamps rAF hands over (a
//    gap within 2 ms of whole steps is snapped to them, so vsync jitter
//    does not stutter), at most 5 per frame, a longer stall is dropped
//    (no catch-up burst, no spiral); a frame that ran no step draws
//    nothing (120 / 144 Hz displays);
//  * a hidden document or a blurred window pauses play (`paused`), and
//    only resume() — the child touching the Paused card — plays on,
//    with the clock re-synced (focus alone never restarts the game);
//  * so does IDLE_PAUSE_FRAMES (20 s) of play with neither left nor
//    right held (an abandoned game), counted by the loop, no timer; the
//    count runs on across a level clear and starts again at anything
//    the child does (a move, a touch on the card, any screen they answer);
//  * HUD numbers reach React only when they changed and at most every
//    6th frame (immediately at a phase change);
//  * the loop effect is idempotent under StrictMode's double run.
// The signal the sim raises pauses the world (step() is inert while
// it is set): life-lost is cleared at once, the others end the loop
// and move to their screen; resuming clears them.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { QuizEngineApi, QuizGenerator } from '../quiz/types';
import type { Renderer } from './render/renderer';
import { step } from './sim/step';
import { STEP_MS, type Rng, type WeaponId, type World, type WorldSignal } from './types';
import { applyPick, applyUpgrade, continueVerdict, scoreStarQuiz, scoreUpgradeQuiz } from './upgradeRules';
import { invadersQuizLevel } from './quizLevel';
import { IDLE_PAUSE_FRAMES } from './config';
import {
    HUD_EVERY_FRAMES, LEVEL_CLEAR_MS, MAX_STEPS_PER_FRAME,
    anotherRoundWorld, frameTime, hudMatches, hudOf, newGameWorld, nextLevelWorld, resumePlay, setWeapons,
    type InvadersHud, type InvadersScreen,
} from './invadersSession';
import { useInvadersInput, type InvadersPointerHandlers } from './useInvadersInput';

/** Float slack so a frame of exactly STEP_MS is exactly one step. */
const STEP_EPSILON = 1e-6;

export interface InvadersGameOptions {
    /** Randomness for the world. Default Math.random (never inside sim/). */
    rng?: Rng;
}

export interface InvadersGame {
    readonly screen: InvadersScreen;
    readonly hud: InvadersHud;
    /** open && playing && not paused: the loop is (or may be) running. */
    readonly running: boolean;
    /** Playing, but stopped by a hidden document or a window blur until resume(). */
    readonly paused: boolean;
    /** The live world. Read it; only this hook replaces it. */
    readonly worldRef: Readonly<MutableRefObject<World>>;
    /** Set by InvadersCanvas once its renderer exists; the loop draws through it. */
    readonly rendererRef: MutableRefObject<Renderer | null>;
    readonly pointer: InvadersPointerHandlers;
    /** engine.generator with the game level's difficulty applied at generation time. */
    readonly quizGenerator: QuizGenerator;
    start(): void;
    /** Plays on after a pause (the child touched "Paused — touch to continue"). */
    resume(): void;
    finishUpgradeQuiz(results: readonly boolean[]): void;
    /** The pick screen's answer: a weapon of its choices gets one more +1; null is "No thanks". */
    pickExtra(pick: WeaponId | null): void;
    startContinueQuiz(): void;
    finishContinueQuiz(results: readonly boolean[]): void;
    /** Shuts the game and returns its final score. */
    closeGame(): number;
}

export function useInvadersGame(open: boolean, engine: QuizEngineApi, options: InvadersGameOptions = {}): InvadersGame {
    const rngRef = useRef<Rng>(options.rng ?? Math.random);
    const [firstWorld] = useState(() => newGameWorld(rngRef.current));
    const worldRef = useRef<World>(firstWorld);
    const rendererRef = useRef<Renderer | null>(null);

    const [screen, setScreen] = useState<InvadersScreen>(() => ({ phase: open ? 'waiting' : 'closed' }));
    const screenRef = useRef(screen);
    const [hud, setHud] = useState<InvadersHud>(() => hudOf(firstWorld));
    const hudRef = useRef(hud);

    /** Play was interrupted (hidden, blurred) and waits for resume(). Only ever true while playing. */
    const [paused, setPaused] = useState(false);
    const running = open && screen.phase === 'playing' && !paused;
    const { input, pointer } = useInvadersInput(running, open);
    /** Steps played since the child last did anything; at IDLE_PAUSE_FRAMES the loop pauses play. */
    const idleStepsRef = useRef(0);

    const pushHud = useCallback(() => {
        const world = worldRef.current;
        if (hudMatches(hudRef.current, world)) return;
        const next = hudOf(world, hudRef.current);
        hudRef.current = next;
        setHud(next);
    }, []);

    const go = useCallback((next: InvadersScreen) => {
        screenRef.current = next;
        // Every screen but play and the level-clear banner waits for the child: play after it is theirs.
        if (next.phase !== 'playing' && next.phase !== 'level-clear') idleStepsRef.current = 0;
        pushHud();
        setPaused(false); // a pause belongs to the play it interrupted
        setScreen(next);
    }, [pushHud]);

    const onSignal = useCallback((signal: WorldSignal) => {
        if (signal.type === 'pickup') go({ phase: 'upgrade-quiz', capsule: signal.capsule });
        else if (signal.type === 'level-clear') go({ phase: 'level-clear', level: worldRef.current.level });
        else if (signal.type === 'lives-out') go({ phase: 'continue-offer', retry: false });
    }, [go]);

    // A fresh game every time the overlay opens; a shut overlay is 'closed'. The ref makes
    // it run once per real change (StrictMode's second run finds nothing to do).
    const wasOpenRef = useRef(open);
    useEffect(() => {
        if (wasOpenRef.current === open) return;
        wasOpenRef.current = open;
        if (open) worldRef.current = newGameWorld(rngRef.current);
        go({ phase: open ? 'waiting' : 'closed' });
    }, [open, go]);

    // ---- the loop ----
    useEffect(() => {
        if (!running) return;
        let raf = 0;
        let last = 0;
        let acc = 0;
        let frames = 0;

        const frame = (now: number) => {
            raf = 0;
            acc += frameTime(now - last);
            last = now;
            const world = worldRef.current;
            let steps = 0;
            while (acc + STEP_EPSILON >= STEP_MS && steps < MAX_STEPS_PER_FRAME) {
                step(world, input, rngRef.current);
                idleStepsRef.current = input.left || input.right ? 0 : idleStepsRef.current + 1;
                acc -= STEP_MS;
                steps += 1;
                const signal = world.signal;
                if (signal === null) continue;
                if (signal.type === 'life-lost') {
                    world.signal = null; // the sim already reset the ship; the HUD shows the life
                    continue;
                }
                break;
            }
            if (acc + STEP_EPSILON >= STEP_MS) acc = 0; // over the cap: drop the backlog
            // No step, nothing moved (a 120 or 144 Hz display between steps): the canvas already shows it.
            if (steps > 0) rendererRef.current?.render(world);
            frames += 1;
            const signal = world.signal;
            if (signal !== null) {
                onSignal(signal); // the phase change stops this loop: no next frame
                return;
            }
            if (idleStepsRef.current >= IDLE_PAUSE_FRAMES) {
                pause(); // nobody has steered for 20 s: the Paused card, which only a touch resumes
                return;
            }
            if (frames % HUD_EVERY_FRAMES === 0) pushHud();
            raf = requestAnimationFrame(frame);
        };

        const schedule = () => {
            last = performance.now(); // re-sync: time spent stopped or paused is not played
            acc = 0;
            raf = requestAnimationFrame(frame);
        };
        const halt = () => {
            if (raf !== 0) cancelAnimationFrame(raf);
            raf = 0;
        };
        // Hidden, blurred or idle: stop now and say so; only resume() (a touch on the card) plays on.
        const pause = () => {
            halt();
            setPaused(true);
        };
        const onVisibility = () => {
            if (document.visibilityState === 'hidden') pause();
        };

        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('blur', pause);
        if (document.visibilityState === 'hidden') pause();
        else schedule();
        return () => {
            document.removeEventListener('visibilitychange', onVisibility);
            window.removeEventListener('blur', pause);
            halt();
        };
    }, [running, input, onSignal, pushHud]);

    // ---- the level-clear banner, then the next level ----
    useEffect(() => {
        if (!open || screen.phase !== 'level-clear') return;
        const timer = setTimeout(() => {
            if (screenRef.current.phase !== 'level-clear') return;
            worldRef.current = nextLevelWorld(worldRef.current, rngRef.current);
            go({ phase: 'playing' });
        }, LEVEL_CLEAR_MS);
        return () => clearTimeout(timer);
    }, [open, screen.phase, go]);

    // ---- handlers (each acts only in its own phase, so a late or doubled call does nothing) ----
    const start = useCallback(() => {
        if (screenRef.current.phase === 'waiting') go({ phase: 'playing' });
    }, [go]);

    const resume = useCallback(() => {
        if (screenRef.current.phase !== 'playing') return;
        idleStepsRef.current = 0; // the child touched the card
        setPaused(false);
    }, []);

    // The owner's rule of 2026-12-01 (upgradeRules.ts). A star adds its points; otherwise 1 right gives the
    // loadout's base step (the cannon, then the path head) its +1 at once (closing on the pick screen keeps it),
    // and 3 right then opens the pick screen with the path's next 1-2 cards.
    const finishUpgradeQuiz = useCallback((results: readonly boolean[]) => {
        const current = screenRef.current;
        if (current.phase !== 'upgrade-quiz') return;
        const world = worldRef.current;
        const { capsule } = current;
        if (capsule === 'star') {
            const star = scoreStarQuiz(results, world.level);
            if (star.kind === 'star') world.score += star.points;
        } else {
            const outcome = scoreUpgradeQuiz(results, world.weapons);
            setWeapons(world, applyUpgrade(world.weapons, outcome));
            if (outcome.kind === 'plus1-pick') {
                go({ phase: 'upgrade-pick', weapon: outcome.weapon, choices: outcome.choices });
                return;
            }
        }
        resumePlay(world);
        go({ phase: 'playing' });
    }, [go]);

    const pickExtra = useCallback((pick: WeaponId | null) => {
        const current = screenRef.current;
        if (current.phase !== 'upgrade-pick') return;
        if (pick !== null && !current.choices.includes(pick)) return; // not a tile: the screen stays
        const world = worldRef.current;
        setWeapons(world, applyPick(world.weapons, pick, current.choices));
        resumePlay(world);
        go({ phase: 'playing' });
    }, [go]);

    const startContinueQuiz = useCallback(() => {
        if (screenRef.current.phase === 'continue-offer') go({ phase: 'continue-quiz' });
    }, [go]);

    const finishContinueQuiz = useCallback((results: readonly boolean[]) => {
        if (screenRef.current.phase !== 'continue-quiz') return;
        if (continueVerdict(results) !== 'passed') {
            go({ phase: 'continue-offer', retry: true });
            return;
        }
        worldRef.current = anotherRoundWorld(worldRef.current, rngRef.current);
        go({ phase: 'playing' });
    }, [go]);

    const closeGame = useCallback(() => {
        const score = worldRef.current.score;
        go({ phase: 'closed' });
        return score;
    }, [go]);

    // Applied when the quiz overlay asks for a question, not in an effect: the child
    // overlay generates before this component's effects run (FruitMergeGameOverlay).
    const quizGenerator = useCallback<QuizGenerator>(() => {
        const { mathLevel, stage } = invadersQuizLevel(worldRef.current.level);
        engine.setDifficulty(mathLevel, stage);
        return engine.generator();
    }, [engine]);

    return {
        screen, hud, running, paused, worldRef, rendererRef, pointer, quizGenerator,
        start, resume, finishUpgradeQuiz, pickExtra, startContinueQuiz, finishContinueQuiz, closeGame,
    };
}
