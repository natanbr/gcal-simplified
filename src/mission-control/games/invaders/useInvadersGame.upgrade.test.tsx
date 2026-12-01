// The upgrade half of useInvadersGame (the owner's rule of 2026-12-01, upgradeRules.ts): a caught capsule's
// quiz, the +1 on the base step that 1 right gives (the cannon, then the path head), the 2-card pick screen
// that 3 right adds (a card, "No thanks", a pick outside the cards), the star capsule's bonus points, and a
// close on the pick screen.
// The REAL simulation catches the capsule; only rAF, the clock and the renderer are fake.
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

const ALL_RIGHT = [true, true, true, true];
/** 3 right after a first miss: the first answer no longer decides anything. */
const THREE_RIGHT = [false, true, true, true];

describe('useInvadersGame — a capsule and its upgrade quiz', () => {
    it('a caught capsule opens the upgrade quiz for its base step, and stops the loop', () => {
        const { game, world } = playing();
        capsuleOnShip(world());
        clock.frame();
        expect(game().screen).toEqual({ phase: 'upgrade-quiz', capsule: 'cannon' });
        expect(game().running).toBe(false);
        expect(clock.pending()).toBe(0);
        const frozen = world().frame;
        clock.frames(10);
        expect(world().frame).toBe(frozen);
    });

    it('2 of 4 right: the Power Cannon goes up through applyUpgrade, no pick screen, play resumes with a moment of safety', () => {
        const { game, world } = playing();
        world().weapons.missile = 2;
        capsuleOnShip(world());
        clock.frame();
        act(() => game().finishUpgradeQuiz([true, false, false, true]));
        expect(world().weapons).toEqual(applyUpgrade({ ...BASE_WEAPONS, missile: 2 }, { kind: 'plus1', weapon: 'cannon' }));
        expect(world().weapons).toEqual({ ...BASE_WEAPONS, cannon: 2, missile: 2 });
        expect(game().hud.weapons.cannon).toBe(2);
        expect(game().screen.phase).toBe('playing');
        expect(world().signal).toBeNull();
        expect(world().ship.invulnerable).toBeGreaterThanOrEqual(RESUME_GRACE_FRAMES);
        expect(clock.pending()).toBe(1);
    });

    it('1 of 4 right with the cannon maxed: the path head (Drill 1) joins at level 1, no pick screen', () => {
        const { game, world } = playing();
        world().weapons.cannon = 6;
        capsuleOnShip(world());
        clock.frame();
        expect(game().screen).toEqual({ phase: 'upgrade-quiz', capsule: 'pierce' });
        act(() => game().finishUpgradeQuiz([false, false, true, false]));
        expect(world().weapons).toEqual({ ...BASE_WEAPONS, cannon: 6, pierce: 1 });
        expect(game().screen.phase).toBe('playing');
    });

    it('0 of 4 right earns nothing and play resumes', () => {
        const { game, world } = playing();
        capsuleOnShip(world());
        clock.frame();
        act(() => game().finishUpgradeQuiz([false, false, false, false]));
        expect(world().weapons).toEqual(BASE_WEAPONS);
        expect(game().screen.phase).toBe('playing');
        expect(clock.pending()).toBe(1);
    });

    it('3 of 4 right after a first miss: the +1, then the pick screen with the path\'s 2 cards', () => {
        const { game, world } = playing();
        capsuleOnShip(world());
        clock.frame();
        act(() => game().finishUpgradeQuiz(THREE_RIGHT));
        expect(game().screen).toEqual({ phase: 'upgrade-pick', weapon: 'cannon', choices: ['pierce', 'missile'] });
        expect(world().weapons).toEqual({ ...BASE_WEAPONS, cannon: 2 });
        expect(clock.pending()).toBe(0);
    });

    it('4 of 4: the +1 first, then the pick screen with the path\'s 2 cards; a card gives that weapon +1', () => {
        const { game, world } = playing();
        capsuleOnShip(world());
        clock.frame();
        act(() => game().finishUpgradeQuiz(ALL_RIGHT));
        expect(game().screen).toEqual({ phase: 'upgrade-pick', weapon: 'cannon', choices: ['pierce', 'missile'] });
        expect(world().weapons).toEqual({ ...BASE_WEAPONS, cannon: 2 });
        expect(game().hud.weapons.cannon).toBe(2); // the cards show the new levels
        expect(clock.pending()).toBe(0);

        act(() => game().pickExtra('missile'));
        expect(world().weapons).toEqual({ ...BASE_WEAPONS, cannon: 2, missile: 1 }); // one rocket: Rockets 1
        expect(game().screen.phase).toBe('playing');
        expect(world().signal).toBeNull();
        expect(world().ship.invulnerable).toBeGreaterThanOrEqual(RESUME_GRACE_FRAMES);
        expect(clock.pending()).toBe(1);
    });

    it('the rockets regression (5.5 test c): Rockets 1 as the base step, then the pick never gives Rockets 2 in the same quiz', () => {
        const { game, world } = playing();
        Object.assign(world().weapons, { cannon: 6, pierce: 2, electric: 1 });
        capsuleOnShip(world());
        clock.frame();
        expect(game().screen).toEqual({ phase: 'upgrade-quiz', capsule: 'missile' });
        act(() => game().finishUpgradeQuiz(THREE_RIGHT));
        expect(game().screen).toEqual({ phase: 'upgrade-pick', weapon: 'missile', choices: ['laser', 'electric'] });
        expect(world().weapons.missile).toBe(1);
        act(() => game().pickExtra('missile')); // not a card: ignored
        expect(game().screen.phase).toBe('upgrade-pick');
        act(() => game().pickExtra('laser'));
        expect(world().weapons).toEqual({ ...BASE_WEAPONS, cannon: 6, pierce: 2, electric: 1, missile: 1, laser: 1 });
    });

    it('"No thanks" keeps the +1 and nothing more; the card not chosen is first in line next time', () => {
        const { game, world } = playing();
        capsuleOnShip(world());
        clock.frame();
        act(() => game().finishUpgradeQuiz(ALL_RIGHT));
        act(() => game().pickExtra(null));
        expect(world().weapons).toEqual({ ...BASE_WEAPONS, cannon: 2 });
        expect(game().screen.phase).toBe('playing');
        expect(clock.pending()).toBe(1);
        capsuleOnShip(world());
        clock.frame();
        act(() => game().finishUpgradeQuiz(ALL_RIGHT));
        expect(game().screen).toEqual({ phase: 'upgrade-pick', weapon: 'cannon', choices: ['pierce', 'missile'] });
    });

    it('a pick outside the cards is ignored: the pick screen stays and nothing grows', () => {
        const { game, world } = playing();
        capsuleOnShip(world());
        clock.frame();
        act(() => game().finishUpgradeQuiz(ALL_RIGHT));
        const screen = game().screen;
        if (screen.phase !== 'upgrade-pick') throw new Error(`expected the pick screen, got ${screen.phase}`);
        for (const pick of ['cannon', 'laser', 'split'] as const) {
            act(() => game().pickExtra(pick));
            expect(game().screen).toBe(screen);
        }
        expect(world().weapons).toEqual({ ...BASE_WEAPONS, cannon: 2 });
    });

    it('3 or more right when no card is left: the +1, then straight back to play', () => {
        const { game, world } = playing();
        Object.assign(world().weapons, { cannon: 6, split: 3, pierce: 3, missile: 5, electric: 5, laser: 4 });
        capsuleOnShip(world());
        clock.frame();
        expect(game().screen).toEqual({ phase: 'upgrade-quiz', capsule: 'laser' });
        act(() => game().finishUpgradeQuiz(ALL_RIGHT));
        expect(world().weapons.laser).toBe(5);
        expect(game().screen.phase).toBe('playing');
    });

    it('a quiz that maxes the cannon turns a capsule still falling into the path head', () => {
        const { game, world } = playing();
        world().weapons.cannon = 5;
        capsuleOnShip(world());
        const second = world().pickups[1];
        Object.assign(second, { active: true, capsule: 'cannon', x: 40, y: 100 });
        clock.frame();
        act(() => game().finishUpgradeQuiz([true, false, false, false]));
        expect(world().weapons.cannon).toBe(6);
        expect(second.capsule).toBe('pierce');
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

    it('a star with 3 right after a first miss adds 1000 × level; with 1-2 right 500 × level; with none, nothing', () => {
        const { game, world } = playing();
        world().level = 3;
        const star = (results: boolean[]) => {
            capsuleOnShip(world(), 'cannon');
            world().pickups[0].capsule = 'star';
            clock.frame();
            const score = world().score;
            act(() => game().finishUpgradeQuiz(results));
            expect(game().screen.phase).toBe('playing');
            return world().score - score;
        };
        expect(star(THREE_RIGHT)).toBe(3000);
        expect(star([false, true, false, false])).toBe(1500);
        expect(star([false, false, false, false])).toBe(0);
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
        capsuleOnShip(world());
        clock.frame();
        act(() => game().finishUpgradeQuiz(ALL_RIGHT));
        act(() => game().finishUpgradeQuiz(ALL_RIGHT));
        expect(world().weapons.cannon).toBe(2);
        expect(game().screen.phase).toBe('upgrade-pick');
    });
});

describe('useInvadersGame — closing on the pick screen', () => {
    it('closing on the pick screen keeps the +1 already applied; reopening starts fresh, with no stale pick screen', () => {
        const { hook, game, world } = playing();
        capsuleOnShip(world());
        clock.frame();
        act(() => game().finishUpgradeQuiz(ALL_RIGHT));
        const closed = world();
        expect(game().screen.phase).toBe('upgrade-pick');
        act(() => { game().closeGame(); });
        hook.rerender({ open: false });
        expect(closed.weapons.cannon).toBe(2);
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
