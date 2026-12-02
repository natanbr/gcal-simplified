// The pure session helpers: the play time a frame adds, the HUD numbers handed
// to React, and what one world hands on to the next.
import { describe, expect, it } from 'vitest';
import { STEP_MS, type WeaponLevels } from './types';
import { createRng } from './rng';
import { createWorld } from './sim/world';
import { firepower } from './firepower';
import { planRung } from './levelPlan';
import {
    BASE_WEAPONS, MAX_STEPS_PER_FRAME, anotherRoundWorld, frameTime, hudOf, newGameWorld, nextLevelWorld, setWeapons,
} from './invadersSession';

const STRONG_L8: WeaponLevels = { cannon: 4, split: 2, pierce: 3, missile: 3, electric: 4, laser: 3 };
const MAXED: WeaponLevels = { cannon: 6, split: 3, pierce: 3, missile: 5, electric: 5, laser: 5 };

describe('frameTime', () => {
    it('snaps a gap within 2 ms of whole steps to them, and leaves others as they are', () => {
        expect(frameTime(16.1)).toBe(STEP_MS);
        expect(frameTime(17.9)).toBe(STEP_MS);
        expect(frameTime(2 * STEP_MS + 1.5)).toBe(2 * STEP_MS);
        expect(frameTime(1000 / 120)).toBeCloseTo(1000 / 120); // half a step: no whole step to snap to
        expect(frameTime(25)).toBe(25);
    });

    it('is never negative and never more than the per-frame cap', () => {
        expect(frameTime(-5)).toBe(0);
        expect(frameTime(Number.NaN)).toBe(0);
        expect(frameTime(3000)).toBe(MAX_STEPS_PER_FRAME * STEP_MS);
    });
});

describe('hudOf', () => {
    it('hands back the same weapons object while the levels are the same (a memoised strip stays put)', () => {
        const world = newGameWorld(createRng(1));
        const first = hudOf(world);
        world.score = 300;
        const second = hudOf(world, first);
        expect(second.score).toBe(300);
        expect(second.weapons).toBe(first.weapons);
    });

    it('a changed level gives a new weapons object, and the HUD never shares the world\'s own', () => {
        const world = newGameWorld(createRng(1));
        const first = hudOf(world);
        world.weapons.laser = 1;
        const second = hudOf(world, first);
        expect(second.weapons).not.toBe(first.weapons);
        expect(second.weapons.laser).toBe(1);
        expect(second.weapons).not.toBe(world.weapons);
    });
});

describe('a new game', () => {
    it('starts with the cannon at level 1 and nothing else, frozen', () => {
        expect(BASE_WEAPONS).toEqual({ cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 });
        expect(Object.isFrozen(BASE_WEAPONS)).toBe(true);
    });

    it('plays level 1 at the rung its loadout plans (rung 1 for the base cannon)', () => {
        const world = newGameWorld(createRng(1));
        expect(world.level).toBe(1);
        expect(world.rung).toBe(planRung(1, firepower(BASE_WEAPONS)));
        expect(world.rung).toBe(1);
        expect(world.weapons).toEqual(BASE_WEAPONS);
    });
});

describe('every new world replans its rung from the loadout it has at that moment', () => {
    it('the next level: a loadout that grew mid-level plays a higher rung than the one it started with', () => {
        const weak = createWorld(7, planRung(7, firepower(BASE_WEAPONS)), BASE_WEAPONS, 3, 0, createRng(2));
        const strong = createWorld(7, planRung(7, firepower(BASE_WEAPONS)), BASE_WEAPONS, 3, 0, createRng(2));
        setWeapons(strong, STRONG_L8);
        const weakNext = nextLevelWorld(weak, createRng(5));
        const strongNext = nextLevelWorld(strong, createRng(5));
        expect(weakNext.level).toBe(8);
        expect(weakNext.rung).toBe(planRung(8, firepower(BASE_WEAPONS)));
        expect(weakNext.rung).toBe(6);
        expect(strongNext.rung).toBe(planRung(8, firepower(STRONG_L8)));
        expect(strongNext.rung).toBe(9);
    });

    it('another round: the same level, replanned from the loadout it has now', () => {
        const world = createWorld(5, planRung(5, firepower(BASE_WEAPONS)), BASE_WEAPONS, 0, 100, createRng(3));
        expect(world.rung).toBe(4);
        setWeapons(world, MAXED);
        const next = anotherRoundWorld(world, createRng(4));
        expect(next.level).toBe(5);
        expect(next.rung).toBe(planRung(5, firepower(MAXED)));
        expect(next.rung).toBe(9);
        expect(next.weapons).toEqual(MAXED);
    });
});

describe('what a world hands on', () => {
    function withFallingCapsule() {
        const world = newGameWorld(createRng(3));
        const p = world.pickups[0];
        p.active = true;
        p.capsule = 'electric';
        p.x = 200;
        p.y = 250;
        return world;
    }

    // It holds the base step, what 1 right gives (v4, 6.5): the start loadout's cannon, whatever it held before.
    it('the next level keeps a capsule that was still falling when the level cleared', () => {
        const next = nextLevelWorld(withFallingCapsule(), createRng(4));
        expect(next.level).toBe(2);
        expect(next.pickups.filter(p => p.active)).toEqual([{ active: true, capsule: 'cannon', x: 200, y: 250, carried: true }]);
    });

    it('another round keeps it too', () => {
        const next = anotherRoundWorld(withFallingCapsule(), createRng(4));
        expect(next.pickups.filter(p => p.active)).toEqual([{ active: true, capsule: 'cannon', x: 200, y: 250, carried: true }]);
    });
});
