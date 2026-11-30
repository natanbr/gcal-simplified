// Weapons v2, WP3b: flight in the whole step (design-v2-weapons.md 5.5, 5.8 and 4.9 B5, B6, B9).
// From L3 the hooks force the child to move: a parked ship loses its lives to them, and a ship that
// runs to the free lane loses none. No bomb is ever in the air while a germ is in the ship's band,
// there is never more than one hook, and flying never changes how many hits a germ takes.
import { describe, it, expect } from 'vitest';
import type { Input, World } from '../types';
import { WORLD_W } from '../types';
import { BAND_TOP, FREE_LANE_FROM, HOOK_REACH } from '../pathLibrary';
import { BUBBLE_HP, ENEMY_HP, SHIP_MAX_X } from '../config';
import { createRng } from '../rng';
import { BASE, IDLE, dodgeInput, flightTick, flying, live, quiet } from '../__tests__/flightRig';
import { resolveShipHazards } from './collisions';
import { createWorld } from './world';
import { step } from './step';

/** The free lane's centre for a hook on the left wall (x 473); 127 for one on the right. */
const LANE_CENTRE = (FREE_LANE_FROM + SHIP_MAX_X) / 2;

/** The hook (React) answers a lost life or a caught capsule at once, and the world plays on. */
function answer(world: World): void {
    const type = world.signal?.type;
    if (type === 'life-lost' || type === 'pickup') world.signal = null;
}

const lostLife = (world: World): boolean => world.signal?.type === 'life-lost' || world.signal?.type === 'lives-out';

/** Rows flying the hook (leaving for it, or on it) this tick. */
const hookRows = (world: World): number =>
    new Set(live(world).filter(e => e.flight === 'leave' || (e.flight === 'path' && e.path === 'hook')).map(e => e.row)).size;

describe('flight — the hooks force the ship to move (B5, G8)', () => {
    it('a parked ship at x 300 loses its first life to the entry hook, at every flying level', () => {
        for (const level of [3, 4, 6, 8, 12, 16, 20]) {
            const world = flying(level);
            const rng = createRng(level);
            let lostWhileEntering = false;
            for (let f = 0; f < 2000 && world.lives === 3; f++) {
                quiet(world, IDLE, rng);
                if (lostLife(world)) lostWhileEntering = world.entering && world.bandBusy;
                answer(world);
            }
            expect([world.lives, lostWhileEntering], `L${level}`).toEqual([2, true]);
        }
    });

    it('a parked ship at L3 reaches lives-out, one life per hook and never two (invulnerability waits while the band is busy)', () => {
        const world = flying(3);
        const rng = createRng(3);
        let hooks = 0;
        let lostThisHook = 0;
        let wasActive = false;
        for (let f = 0; f < 12_000 && world.signal?.type !== 'lives-out'; f++) {
            quiet(world, IDLE, rng);
            if (lostLife(world)) lostThisHook++;
            expect(lostThisHook, `hook ${hooks}`).toBeLessThanOrEqual(1);
            answer(world);
            if (world.hook.active && !wasActive) {
                hooks++;
                lostThisHook = 0;
            }
            wasActive = world.hook.active;
        }
        expect(world.signal?.type).toBe('lives-out');
        expect(hooks).toBe(3);
    });

    it('a ship that runs to the free lane loses no life to a hook at L3-L20, and no germ in the band passes HOOK_REACH', () => {
        const input: Input = { left: false, right: false };
        for (let level = 3; level <= 20; level++) {
            const world = flying(level, level, level);
            const rng = createRng(level);
            for (let f = 0; f < 3000; f++) {
                dodgeInput(world, LANE_CENTRE, input);
                quiet(world, input, rng);
                // The reach rule is not what this test is about: the formation never descends here.
                world.formation.offsetY = 0;
                for (const e of live(world)) {
                    if (e.y < BAND_TOP) continue;
                    const fromWall = world.hook.side > 0 ? e.x : WORLD_W - e.x;
                    expect(fromWall, `L${level} frame ${f}`).toBeLessThanOrEqual(HOOK_REACH);
                }
                if (world.signal?.type === 'level-clear') break;
                expect(lostLife(world), `L${level} frame ${f}`).toBe(false);
                answer(world);
            }
            expect(world.lives, `L${level}`).toBe(3);
        }
        // 18 levels of up to 3000 ticks: about 5.6 s alone, past vitest's 5 s default under a full run.
    }, 30_000);
});

describe('flight — the safe band (B9, G1, G7)', () => {
    it('no bomb is in the air on any tick a germ is in the band, and two hooks are never in play', () => {
        const input: Input = { left: false, right: false };
        for (const level of [5, 8, 10, 14]) {
            const world = flying(level, level, level);
            const rng = createRng(level);
            let thrown = 0;
            let busy = 0;
            for (let f = 0; f < 6000; f++) {
                dodgeInput(world, LANE_CENTRE, input);
                const before = world.bombs.filter(b => b.active).length;
                step(world, input, rng);
                if (world.bombs.filter(b => b.active).length > before) thrown++;
                if (world.bandBusy) {
                    busy++;
                    expect(world.bombs.some(b => b.active), `L${level} frame ${f}`).toBe(false);
                }
                expect(hookRows(world), `L${level} frame ${f}`).toBeLessThanOrEqual(1);
                if (world.signal?.type === 'level-clear') break;
                if (world.signal?.type === 'lives-out') world.lives = 3;
                world.signal = null;
            }
            expect([thrown > 0, busy > 0], `L${level}`).toEqual([true, true]);
        }
    });
});

describe('flight — hits per tier never change (B6, 5.7)', () => {
    it('every flying germ spawns at ENEMY_HP of its tier with its bubble, and flying or touching the ship never changes it', () => {
        for (let level = 3; level <= 20; level++) {
            for (const rung of [level - 2, level, level + 2]) {
                const world = createWorld(level, rung, BASE, 3, 0, createRng(rung));
                const rng = createRng(level);
                for (const e of live(world)) expect([e.maxHp, e.hp, e.shield]).toEqual([ENEMY_HP[e.tier], ENEMY_HP[e.tier], BUBBLE_HP[e.bubble]]);
                const spawned = JSON.stringify(world.enemies.map(e => [e.tier, e.hp, e.maxHp, e.shield, e.bubble]));
                for (let f = 0; f < 1500; f++) {
                    flightTick(world, rng);
                    resolveShipHazards(world);
                    world.signal = null;
                    world.lives = 3;
                }
                expect(JSON.stringify(world.enemies.map(e => [e.tier, e.hp, e.maxHp, e.shield, e.bubble])), `L${level} rung ${rung}`).toBe(spawned);
            }
        }
    });
});
