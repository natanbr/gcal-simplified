// The loop half of useInvadersGame: when frames run, how many steps each
// takes, pausing, cancelling, StrictMode, and how often React hears of it.
// The REAL simulation runs; only the clock, rAF and the renderer are fake.
import { StrictMode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { stubEngine } from '../quiz/quizTestKit';
import type { QuizEngineApi } from '../quiz/types';
import { STEP_MS } from './types';
import { createRng } from './rng';
import { HUD_EVERY_FRAMES, MAX_STEPS_PER_FRAME } from './invadersSession';
import { useInvadersGame } from './useInvadersGame';
import { fakeRenderer, installFrameClock, resetVisibility, setVisibility, type FrameClock } from './__tests__/gameHarness';

let clock: FrameClock;
beforeEach(() => { clock = installFrameClock(); });
afterEach(() => {
    clock.restore();
    resetVisibility();
});

function setup({ strict = false, engine = stubEngine() }: { strict?: boolean; engine?: QuizEngineApi } = {}) {
    const renderer = fakeRenderer();
    const rng = createRng(7);
    let renders = 0;
    const hook = renderHook(
        ({ open }: { open: boolean }) => {
            renders += 1;
            return useInvadersGame(open, engine, { rng });
        },
        { initialProps: { open: true }, wrapper: strict ? StrictMode : undefined },
    );
    hook.result.current.rendererRef.current = renderer;
    const world = () => hook.result.current.worldRef.current;
    const start = () => act(() => hook.result.current.start());
    return { hook, renderer, world, start, renders: () => renders };
}

describe('useInvadersGame — the frame loop', () => {
    it('runs no loop before Play, then one step per 1/60 s frame, drawing every frame', () => {
        const { hook, world, start, renderer } = setup();
        expect(hook.result.current.screen.phase).toBe('waiting');
        expect(clock.pending()).toBe(0);

        start();
        expect(hook.result.current.running).toBe(true);
        expect(clock.pending()).toBe(1);
        clock.frame();
        expect(world().frame).toBe(1);
        clock.frames(9);
        expect(world().frame).toBe(10);
        expect(renderer.render).toHaveBeenCalledTimes(10);
        expect(renderer.render).toHaveBeenLastCalledWith(world());
        expect(clock.pending()).toBe(1);
    });

    it('a 120 Hz display steps (and draws) every other frame; a 30 Hz one steps twice a frame', () => {
        const { world, start, renderer } = setup();
        start();
        clock.frames(10, 1000 / 120);
        expect(world().frame).toBe(5);
        // A frame that ran no step would draw the same picture again: it draws nothing.
        expect(renderer.render).toHaveBeenCalledTimes(5);
        clock.frames(5, 1000 / 30);
        expect(world().frame).toBe(15);
        expect(renderer.render).toHaveBeenCalledTimes(10);
    });

    it('a jittery 60 Hz display (frames 15.5 to 17.9 ms apart) steps exactly once a frame: no 0-then-2 stutter', () => {
        const { world, start } = setup();
        start();
        clock.frame();
        const gaps = [16.1, 17.3, 16.9, 16.4, 17.0, 16.2, 15.9, 17.4, 16.6, 16.8, 15.5, 17.9, 16.1, 16.1, 17.2];
        const steps = gaps.map(gap => {
            const before = world().frame;
            clock.frame(gap);
            return world().frame - before;
        });
        expect(steps).toEqual(gaps.map(() => 1));
    });

    it('steps by the timestamp the frame is handed, not by when its callback happens to run', () => {
        const { world, start } = setup();
        start();
        clock.frame();
        const before = world().frame;
        clock.frame(STEP_MS, 30); // one vsync on, but the callback started 30 ms late (a busy main thread)
        expect(world().frame).toBe(before + 1);
        clock.frame();
        expect(world().frame).toBe(before + 2);
    });

    it(`a long stall runs at most ${MAX_STEPS_PER_FRAME} steps and drops the rest (no catch-up burst)`, () => {
        const { world, start } = setup();
        start();
        clock.frame();
        const before = world().frame;
        clock.frame(3000);
        expect(world().frame).toBe(before + MAX_STEPS_PER_FRAME);
        clock.frame();
        expect(world().frame).toBe(before + MAX_STEPS_PER_FRAME + 1);
    });

    // Changed deliberately (review 2026-11-26): showing the window or focusing it used to resume play at
    // once, before the child was looking. Now the game says it is paused and waits for a touch (resume()).
    it('a hidden document pauses the game; shown again it waits for a touch, then plays on with no catch-up', () => {
        const { hook, world, start } = setup();
        start();
        clock.frame();
        const before = world().frame;

        setVisibility('hidden');
        expect(hook.result.current.paused).toBe(true);
        expect(hook.result.current.running).toBe(false);
        expect(clock.pending()).toBe(0);
        clock.advance(10_000);
        clock.frames(3);
        expect(world().frame).toBe(before);

        setVisibility('visible');
        expect(clock.pending()).toBe(0); // nobody has touched it yet
        act(() => hook.result.current.resume());
        expect(hook.result.current.paused).toBe(false);
        expect(clock.pending()).toBe(1);
        clock.frame();
        expect(world().frame).toBe(before + 1);
    });

    it('a blurred window pauses the game; focus alone does not resume it, a touch does, with one loop', () => {
        const { hook, world, start } = setup();
        start();
        clock.frame();
        const before = world().frame;

        act(() => { window.dispatchEvent(new Event('blur')); });
        expect(hook.result.current.paused).toBe(true);
        expect(clock.pending()).toBe(0);
        clock.advance(5000);
        act(() => { window.dispatchEvent(new Event('focus')); });
        expect(clock.pending()).toBe(0);
        act(() => {
            hook.result.current.resume();
            hook.result.current.resume();
        });
        expect(clock.pending()).toBe(1);
        clock.frame();
        expect(world().frame).toBe(before + 1);
    });

    it('only a playing game pauses, and resume() anywhere else does nothing', () => {
        const { hook } = setup();
        act(() => { window.dispatchEvent(new Event('blur')); });
        act(() => hook.result.current.resume());
        expect(hook.result.current.paused).toBe(false);
        expect(hook.result.current.screen.phase).toBe('waiting');
        expect(clock.pending()).toBe(0);
    });

    it('closing a paused game and opening a new one starts unpaused', () => {
        const { hook, start } = setup();
        start();
        clock.frame();
        act(() => { window.dispatchEvent(new Event('blur')); });
        act(() => { hook.result.current.closeGame(); });
        hook.rerender({ open: false });
        hook.rerender({ open: true });
        act(() => hook.result.current.start());
        expect(hook.result.current.paused).toBe(false);
        expect(clock.pending()).toBe(1);
    });

    it('closing mid-play cancels the frame: nothing is left scheduled', () => {
        const { hook, world, start } = setup();
        start();
        clock.frames(3);
        world().score = 120;
        let score = -1;
        act(() => { score = hook.result.current.closeGame(); });
        expect(score).toBe(120);
        expect(hook.result.current.screen.phase).toBe('closed');
        expect(clock.pending()).toBe(0);
        const frozen = world().frame;
        clock.frames(5);
        expect(world().frame).toBe(frozen);
    });

    it('the parent shutting the overlay (open=false) cancels the frame as well', () => {
        const { hook, start } = setup();
        start();
        clock.frame();
        hook.rerender({ open: false });
        expect(hook.result.current.running).toBe(false);
        expect(clock.pending()).toBe(0);
    });

    it('unmounting mid-play cancels the frame', () => {
        const { hook, start } = setup();
        start();
        clock.frame();
        hook.unmount();
        expect(clock.pending()).toBe(0);
    });

    it('StrictMode (effects run twice) still runs exactly one loop', () => {
        const { world, start } = setup({ strict: true });
        start();
        expect(clock.pending()).toBe(1);
        clock.frame();
        expect(world().frame).toBe(1);
        expect(clock.pending()).toBe(1);
    });

    it('reopening starts a fresh game on the start screen', () => {
        const { hook, world, start } = setup();
        start();
        clock.frames(4);
        const old = world();
        hook.rerender({ open: false });
        hook.rerender({ open: true });
        expect(hook.result.current.screen.phase).toBe('waiting');
        expect(world()).not.toBe(old);
        expect(world().frame).toBe(0);
        expect(clock.pending()).toBe(0);
    });
});

describe('useInvadersGame — React stays out of the loop', () => {
    it('frames whose HUD numbers did not change render nothing', () => {
        const { world, start, renders } = setup();
        start();
        const afterStart = renders();
        clock.frames(3 * HUD_EVERY_FRAMES);
        // Precondition: nothing has been hit yet (the first shot is still in flight).
        expect(world().score).toBe(0);
        expect(renders()).toBe(afterStart);
    });

    it(`a changed number reaches React on the next ${HUD_EVERY_FRAMES}th frame, not before, and once`, () => {
        const { hook, world, start, renders } = setup();
        start();
        clock.frames(HUD_EVERY_FRAMES - 1);
        const base = renders();
        world().score = 500;
        clock.frame(); // frame 6
        expect(hook.result.current.hud.score).toBe(500);
        expect(renders()).toBe(base + 1);

        world().score = 600;
        clock.frames(HUD_EVERY_FRAMES - 1); // frames 7..11
        expect(hook.result.current.hud.score).toBe(500);
        expect(renders()).toBe(base + 1);
        clock.frame(); // frame 12
        expect(hook.result.current.hud.score).toBe(600);
        expect(renders()).toBe(base + 2);
    });

    it(`over a long stretch of real play React renders at most once per ${HUD_EVERY_FRAMES} frames`, () => {
        const { hook, world, start, renders } = setup();
        start();
        const base = renders();
        const frames = 40 * HUD_EVERY_FRAMES;
        clock.frames(frames);
        expect(world().score).toBeGreaterThan(0); // the cannon has been hitting
        expect(hook.result.current.screen.phase).toBe('playing');
        expect(renders() - base).toBeLessThanOrEqual(frames / HUD_EVERY_FRAMES);
        expect(hook.result.current.hud.score).toBe(world().score);
    });
});
