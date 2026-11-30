// The phase half of useInvadersGame: what each signal of the REAL simulation
// leads to, the continue flow, the level-clear banner, and that nothing (frame
// or timer) outlives a close. The upgrade flow is useInvadersGame.upgrade.test.tsx.
// Only rAF, the clock and the renderer are fake; the world is staged one step
// before each event.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubEngine } from '../quiz/quizTestKit';
import { START_LIVES } from './types';
import { createRng } from './rng';
import { invadersQuizLevel } from './quizLevel';
import { LEVEL_CLEAR_MS, RESUME_GRACE_FRAMES } from './invadersSession';
import { useInvadersGame } from './useInvadersGame';
import { bombOnShip, capsuleOnShip, clearFormation, fakeRenderer, installFrameClock, type FrameClock } from './__tests__/gameHarness';

let clock: FrameClock;
beforeEach(() => {
    clock = installFrameClock();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
    vi.useRealTimers();
    clock.restore();
});

function playing() {
    const engine = stubEngine();
    const hook = renderHook(({ open }: { open: boolean }) => useInvadersGame(open, engine, { rng: createRng(11) }), {
        initialProps: { open: true },
    });
    hook.result.current.rendererRef.current = fakeRenderer();
    act(() => hook.result.current.start());
    clock.frame();
    const game = () => hook.result.current;
    const world = () => game().worldRef.current;
    return { hook, engine, game, world };
}

describe('useInvadersGame — the quiz generator', () => {
    it('the quiz generator applies the game level difficulty when it generates, then asks the engine', () => {
        const { game, world, engine } = playing();
        const order: string[] = [];
        vi.mocked(engine.setDifficulty).mockImplementation(() => { order.push('difficulty'); });
        const generator = vi.spyOn(engine, 'generator').mockImplementation(() => {
            order.push('generate');
            return { kind: 'numeric', skill: 'math-add', level: 2, text: '2 + 3 = ?', answer: 5 };
        });
        world().level = 6;
        game().quizGenerator();
        const expected = invadersQuizLevel(6);
        expect(engine.setDifficulty).toHaveBeenCalledWith(expected.mathLevel, expected.stage);
        expect(generator).toHaveBeenCalledTimes(1);
        expect(order).toEqual(['difficulty', 'generate']);
    });
});

describe('useInvadersGame — lives and another round', () => {
    it('a lost life (not the last) keeps playing: the sim reset the ship, the HUD follows', () => {
        const { game, world } = playing();
        bombOnShip(world());
        clock.frame();
        expect(world().lives).toBe(START_LIVES - 1);
        expect(world().signal).toBeNull();
        expect(game().screen.phase).toBe('playing');
        clock.frames(6);
        expect(game().hud.lives).toBe(START_LIVES - 1);
        expect(clock.pending()).toBe(1);
    });

    it('the last life lost: "Another round?" and the loop stops', () => {
        const { game, world } = playing();
        world().lives = 1;
        bombOnShip(world());
        clock.frame();
        expect(game().screen).toEqual({ phase: 'continue-offer', retry: false });
        expect(game().hud.lives).toBe(0);
        expect(clock.pending()).toBe(0);
    });

    it('a failed continue quiz returns to the offer (retry), lives still 0, no loop', () => {
        const { game, world } = playing();
        world().lives = 1;
        bombOnShip(world());
        clock.frame();
        act(() => game().startContinueQuiz());
        expect(game().screen.phase).toBe('continue-quiz');
        expect(clock.pending()).toBe(0);
        act(() => game().finishContinueQuiz([true, false, false]));
        expect(game().screen).toEqual({ phase: 'continue-offer', retry: true });
        expect(world().lives).toBe(0);
        expect(clock.pending()).toBe(0);
    });

    it('a passed continue quiz: 3 lives, the same level rebuilt fresh, upgrades and score kept', () => {
        const { game, world } = playing();
        const w = world();
        w.level = 4;
        w.score = 1234;
        w.weapons.laser = 2;
        w.enemies[0].active = false;
        w.lives = 1;
        bombOnShip(w);
        clock.frame();
        act(() => game().startContinueQuiz());
        act(() => game().finishContinueQuiz([true, false, true, true]));

        const next = world();
        expect(next).not.toBe(w);
        expect(game().screen.phase).toBe('playing');
        expect(next.lives).toBe(START_LIVES);
        expect(next.level).toBe(4);
        expect(next.score).toBe(1234);
        expect(next.weapons.laser).toBe(2);
        expect(next.enemies.filter(e => e.active)).toHaveLength(20);
        expect(next.ship.invulnerable).toBeGreaterThanOrEqual(RESUME_GRACE_FRAMES);
        expect(game().hud).toMatchObject({ lives: START_LIVES, level: 4, score: 1234 });
        expect(clock.pending()).toBe(1);
    });
});

describe('useInvadersGame — level clear', () => {
    it('shows the banner, then builds the next level and plays on', () => {
        const { game, world } = playing();
        const w = world();
        w.score = 300;
        w.weapons.split = 1;
        clearFormation(w);
        clock.frame();
        expect(game().screen).toEqual({ phase: 'level-clear', level: 1 });
        expect(clock.pending()).toBe(0);

        act(() => { vi.advanceTimersByTime(LEVEL_CLEAR_MS - 1); });
        expect(game().screen.phase).toBe('level-clear');
        act(() => { vi.advanceTimersByTime(1); });
        expect(game().screen.phase).toBe('playing');
        expect(world().level).toBe(2);
        expect(world()).toMatchObject({ score: 300, lives: START_LIVES });
        expect(world().weapons.split).toBe(1);
        expect(game().hud.level).toBe(2);
        expect(clock.pending()).toBe(1);
    });
});

describe('useInvadersGame — closing leaves nothing running', () => {
    it('closing mid-quiz: no frame, no timer', () => {
        const { game, world } = playing();
        capsuleOnShip(world(), 'split');
        clock.frame();
        act(() => { game().closeGame(); });
        expect(game().screen.phase).toBe('closed');
        expect(clock.pending()).toBe(0);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('closing during the level-clear banner cancels its timer: the next level never starts', () => {
        const { hook, game, world } = playing();
        clearFormation(world());
        clock.frame();
        expect(vi.getTimerCount()).toBe(1);
        act(() => { game().closeGame(); });
        hook.rerender({ open: false });
        expect(vi.getTimerCount()).toBe(0);
        act(() => { vi.advanceTimersByTime(LEVEL_CLEAR_MS * 2); });
        expect(world().level).toBe(1);
        expect(clock.pending()).toBe(0);
    });
});
