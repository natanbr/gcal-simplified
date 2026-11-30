// The upgrade half of useInvadersGame (design-v2-weapons.md sections 7 and 8): a caught capsule's quiz,
// the +1, the pick screen of a 4-of-4 (a tile, "No thanks", a pick outside the choices), the star
// capsule's bonus points, and a close on the pick screen. The REAL simulation catches the capsule;
// only rAF, the clock and the renderer are fake.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubEngine } from '../quiz/quizTestKit';
import { createRng } from './rng';
import { applyUpgrade } from './upgradeRules';
import { BASE_WEAPONS, RESUME_GRACE_FRAMES } from './invadersSession';
import { useInvadersGame } from './useInvadersGame';
import { capsuleOnShip, fakeRenderer, installFrameClock, type FrameClock } from './__tests__/gameHarness';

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

describe('useInvadersGame — a capsule and its upgrade quiz', () => {
    it('a caught capsule opens the upgrade quiz for its weapon and stops the loop', () => {
        const { game, world } = playing();
        capsuleOnShip(world(), 'split');
        clock.frame();
        expect(game().screen).toEqual({ phase: 'upgrade-quiz', capsule: 'split' });
        expect(game().running).toBe(false);
        expect(clock.pending()).toBe(0);
        const frozen = world().frame;
        clock.frames(10);
        expect(world().frame).toBe(frozen);
    });

    it('3 of 4 right: the weapon goes up through applyUpgrade, no pick screen, play resumes with a moment of safety', () => {
        const { game, world } = playing();
        world().weapons.split = 1;
        capsuleOnShip(world(), 'split');
        clock.frame();
        act(() => game().finishUpgradeQuiz([true, true, false, true]));
        expect(world().weapons).toEqual(applyUpgrade({ ...BASE_WEAPONS, split: 1 }, 'split', { kind: 'plus1' }));
        expect(world().weapons.split).toBe(2);
        expect(game().hud.weapons.split).toBe(2);
        expect(game().screen.phase).toBe('playing');
        expect(world().signal).toBeNull();
        expect(world().ship.invulnerable).toBeGreaterThanOrEqual(RESUME_GRACE_FRAMES);
        expect(clock.pending()).toBe(1);
    });

    it('3 of 4 on a weapon not owned: it joins at level 1', () => {
        const { game, world } = playing();
        capsuleOnShip(world(), 'laser');
        clock.frame();
        act(() => game().finishUpgradeQuiz([true, true, true, false]));
        expect(world().weapons).toEqual({ ...BASE_WEAPONS, laser: 1 });
    });

    it('2 of 4 right (first right) earns nothing and play resumes', () => {
        const { game, world } = playing();
        capsuleOnShip(world(), 'laser');
        clock.frame();
        act(() => game().finishUpgradeQuiz([true, false, true, false]));
        expect(world().weapons).toEqual(BASE_WEAPONS);
        expect(game().screen.phase).toBe('playing');
        expect(clock.pending()).toBe(1);
    });

    it('a wrong first answer gives nothing and play resumes', () => {
        const { game, world } = playing();
        capsuleOnShip(world(), 'laser');
        clock.frame();
        act(() => game().finishUpgradeQuiz([false]));
        expect(world().weapons).toEqual(BASE_WEAPONS);
        expect(game().screen.phase).toBe('playing');
    });

    it('4 of 4: the +1 first, then the pick screen with the exact choices; a tile gives that weapon +1', () => {
        const { game, world } = playing();
        capsuleOnShip(world(), 'missile');
        clock.frame();
        act(() => game().finishUpgradeQuiz([true, true, true, true]));
        expect(game().screen).toEqual({
            phase: 'upgrade-pick', weapon: 'missile', choices: ['cannon', 'split', 'pierce', 'missile', 'electric', 'laser'],
        });
        expect(world().weapons).toEqual({ ...BASE_WEAPONS, missile: 1 });
        expect(game().hud.weapons.missile).toBe(1); // the tiles show the new levels
        expect(clock.pending()).toBe(0);

        act(() => game().pickExtra('electric'));
        expect(world().weapons).toEqual({ ...BASE_WEAPONS, missile: 1, electric: 1 });
        expect(game().screen.phase).toBe('playing');
        expect(world().signal).toBeNull();
        expect(world().ship.invulnerable).toBeGreaterThanOrEqual(RESUME_GRACE_FRAMES);
        expect(clock.pending()).toBe(1);
    });

    it('4 of 4, picking the capsule\'s own weapon again: +2 on it in all', () => {
        const { game, world } = playing();
        capsuleOnShip(world(), 'electric');
        clock.frame();
        act(() => game().finishUpgradeQuiz([true, true, true, true]));
        act(() => game().pickExtra('electric'));
        expect(world().weapons.electric).toBe(2);
    });

    it('"No thanks" keeps the +1 and nothing more', () => {
        const { game, world } = playing();
        capsuleOnShip(world(), 'split');
        clock.frame();
        act(() => game().finishUpgradeQuiz([true, true, true, true]));
        act(() => game().pickExtra(null));
        expect(world().weapons).toEqual({ ...BASE_WEAPONS, split: 1 });
        expect(game().screen.phase).toBe('playing');
        expect(clock.pending()).toBe(1);
    });

    it('a pick outside the choices is ignored: the pick screen stays and nothing grows', () => {
        const { game, world } = playing();
        world().weapons.cannon = 5;
        capsuleOnShip(world(), 'split');
        clock.frame();
        act(() => game().finishUpgradeQuiz([true, true, true, true]));
        const screen = game().screen;
        if (screen.phase !== 'upgrade-pick') throw new Error(`expected the pick screen, got ${screen.phase}`);
        expect(screen.choices).not.toContain('cannon'); // maxed: never a tile
        act(() => game().pickExtra('cannon'));
        expect(game().screen).toBe(screen);
        expect(world().weapons).toEqual({ ...BASE_WEAPONS, cannon: 5, split: 1 });
    });

    it('4 of 4 when nothing else can grow (row 8): the +1, then straight back to play', () => {
        const { game, world } = playing();
        Object.assign(world().weapons, { cannon: 5, split: 5, pierce: 3, missile: 7, electric: 10, laser: 9 });
        capsuleOnShip(world(), 'laser');
        clock.frame();
        act(() => game().finishUpgradeQuiz([true, true, true, true]));
        expect(world().weapons.laser).toBe(10);
        expect(game().screen.phase).toBe('playing');
    });

    it('a star capsule opens its quiz; 4 of 4 adds 1000 × level to the score, with no pick screen and no weapon change', () => {
        const { game, world } = playing();
        world().level = 6;
        world().score = 120;
        capsuleOnShip(world(), 'cannon');
        world().pickups[0].capsule = 'star';
        clock.frame();
        expect(game().screen).toEqual({ phase: 'upgrade-quiz', capsule: 'star' });
        const before = { ...world().weapons };
        const score = world().score; // the catch itself scored PICKUP_POINTS
        act(() => game().finishUpgradeQuiz([true, true, true, true]));
        expect(world().score).toBe(score + 6000);
        expect(game().hud.score).toBe(score + 6000);
        expect(world().weapons).toEqual(before);
        expect(game().screen.phase).toBe('playing');
        expect(world().signal).toBeNull();
    });

    it('a star with 3 right adds 500 × level; with a first miss, nothing', () => {
        const { game, world } = playing();
        world().level = 3;
        capsuleOnShip(world(), 'cannon');
        world().pickups[0].capsule = 'star';
        clock.frame();
        const score = world().score;
        act(() => game().finishUpgradeQuiz([true, false, true, true]));
        expect(world().score).toBe(score + 1500);

        capsuleOnShip(world(), 'cannon');
        world().pickups[0].capsule = 'star';
        clock.frame();
        const again = world().score;
        act(() => game().finishUpgradeQuiz([false]));
        expect(world().score).toBe(again);
        expect(game().screen.phase).toBe('playing');
    });

    it('a late or repeated quiz result outside its phase changes nothing', () => {
        const { game, world } = playing();
        act(() => game().finishUpgradeQuiz([true, true, true, true]));
        act(() => game().pickExtra('laser'));
        act(() => game().pickExtra(null));
        act(() => game().finishContinueQuiz([true, true, true]));
        expect(world().weapons).toEqual(BASE_WEAPONS);
        expect(game().screen.phase).toBe('playing');
    });

    it('a second finishUpgradeQuiz on the pick screen changes nothing (one +1 per capsule)', () => {
        const { game, world } = playing();
        capsuleOnShip(world(), 'split');
        clock.frame();
        act(() => game().finishUpgradeQuiz([true, true, true, true]));
        act(() => game().finishUpgradeQuiz([true, true, true, true]));
        expect(world().weapons.split).toBe(1);
        expect(game().screen.phase).toBe('upgrade-pick');
    });
});

describe('useInvadersGame — closing on the pick screen', () => {
    it('closing on the pick screen keeps the +1 already applied; reopening starts fresh, with no stale pick screen', () => {
        const { hook, game, world } = playing();
        capsuleOnShip(world(), 'laser');
        clock.frame();
        act(() => game().finishUpgradeQuiz([true, true, true, true]));
        const closed = world();
        expect(game().screen.phase).toBe('upgrade-pick');
        act(() => { game().closeGame(); });
        hook.rerender({ open: false });
        expect(closed.weapons.laser).toBe(1);
        hook.rerender({ open: true });
        expect(game().screen).toEqual({ phase: 'waiting' });
        expect(world()).not.toBe(closed);
        expect(world().weapons).toEqual(BASE_WEAPONS);
        act(() => game().pickExtra('missile')); // a late tap from the old screen
        expect(world().weapons).toEqual(BASE_WEAPONS);
        expect(clock.pending()).toBe(0);
        expect(vi.getTimerCount()).toBe(0);
    });
});
