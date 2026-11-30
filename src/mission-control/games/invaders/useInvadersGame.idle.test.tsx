// An abandoned game pauses itself (review of 0982653, perf F2). Every weapon
// fires by itself, so a game the child walked away from (the window still
// focused) cleared L1-L2 alone with its frame loop running for minutes. After
// IDLE_PAUSE_FRAMES of play with neither left nor right held, play stops on
// the Paused card, which only a touch resumes. No timer: the loop counts its
// own simulation frames. The count runs on across a level clear and starts
// again at anything the child does (a move, a touch on the card, a quiz).
// The REAL simulation runs, with invaders that cannot die (no clear, no
// capsule) unless a test stages one; rAF, the clock and the renderer are fake.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubEngine } from '../quiz/quizTestKit';
import type { World } from './types';
import { IDLE_PAUSE_FRAMES } from './config';
import { createRng } from './rng';
import { LEVEL_CLEAR_MS } from './invadersSession';
import { useInvadersGame } from './useInvadersGame';
import { capsuleOnShip, clearFormation, fakeRenderer, installFrameClock, type FrameClock } from './__tests__/gameHarness';

let clock: FrameClock;
beforeEach(() => {
    clock = installFrameClock();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
    vi.useRealTimers();
    clock.restore();
});

/** Invaders that never die: no level clear, no carrier's capsule, unless the test stages one. */
function unkillable(world: World): void {
    for (const e of world.enemies) {
        e.hp = 1e9;
        e.maxHp = 1e9;
    }
}

function playing() {
    const hook = renderHook(() => useInvadersGame(true, stubEngine(), { rng: createRng(5) }));
    hook.result.current.rendererRef.current = fakeRenderer();
    unkillable(hook.result.current.worldRef.current);
    act(() => hook.result.current.start());
    const game = () => hook.result.current;
    const world = () => game().worldRef.current;
    return { game, world };
}

const key = (type: 'keydown' | 'keyup', name: string) => act(() => { window.dispatchEvent(new KeyboardEvent(type, { key: name })); });

describe('useInvadersGame — an abandoned game pauses itself', () => {
    it(`after ${IDLE_PAUSE_FRAMES} frames (20 s) of play with no left or right: the Paused card, no frame scheduled`, () => {
        expect(IDLE_PAUSE_FRAMES).toBe(1200);
        const { game, world } = playing();
        clock.frames(IDLE_PAUSE_FRAMES - 1);
        expect(game().paused).toBe(false);
        expect(clock.pending()).toBe(1);

        clock.frame();
        expect(world().frame).toBe(IDLE_PAUSE_FRAMES);
        expect(game().paused).toBe(true);
        expect(game().running).toBe(false);
        expect(clock.pending()).toBe(0);
        clock.frames(30);
        expect(world().frame).toBe(IDLE_PAUSE_FRAMES);
    });

    it('a touch on the card plays on, with a fresh 20 s', () => {
        const { game } = playing();
        clock.frames(IDLE_PAUSE_FRAMES);
        expect(game().paused).toBe(true);
        act(() => game().resume());
        clock.frames(IDLE_PAUSE_FRAMES - 1);
        expect(game().paused).toBe(false);
        clock.frame();
        expect(game().paused).toBe(true);
    });

    it('a left or right held starts the count again', () => {
        const { game } = playing();
        clock.frames(IDLE_PAUSE_FRAMES - 10);
        key('keydown', 'ArrowRight');
        clock.frame();
        key('keyup', 'ArrowRight');
        clock.frames(IDLE_PAUSE_FRAMES - 1);
        expect(game().paused).toBe(false);
        clock.frame();
        expect(game().paused).toBe(true);
    });

    it('the count runs on across a level clear: the next level does not get a fresh 20 s on its own', () => {
        const { game, world } = playing();
        clock.frames(1000);
        clearFormation(world());
        clock.frame();
        expect(game().screen.phase).toBe('level-clear');
        act(() => { vi.advanceTimersByTime(LEVEL_CLEAR_MS); });
        expect(game().screen.phase).toBe('playing');
        unkillable(world());
        clock.frames(IDLE_PAUSE_FRAMES - 1000 - 2);
        expect(game().paused).toBe(false);
        clock.frame();
        expect(game().paused).toBe(true);
    });

    it('a quiz answered is the child back: play after it gets a fresh 20 s', () => {
        const { game, world } = playing();
        clock.frames(1000);
        capsuleOnShip(world());
        clock.frame();
        expect(game().screen.phase).toBe('upgrade-quiz');
        act(() => game().finishUpgradeQuiz([false]));
        expect(game().screen.phase).toBe('playing');
        clock.frames(IDLE_PAUSE_FRAMES - 1);
        expect(game().paused).toBe(false);
        clock.frame();
        expect(game().paused).toBe(true);
    });
});
