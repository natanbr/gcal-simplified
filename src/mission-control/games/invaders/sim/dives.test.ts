// Weapons v2, WP3b: dives (design-v2-weapons.md 5.4 "Dives", 5.5 G1, G3 and G7). A held wave sends one
// row at a time down the wall nearer the ship, after diveFrames of calm hold, and only once no bomb is
// in the air; nobody throws from the moment a dive is due until its hook has left the ship's band.
import { describe, it, expect } from 'vitest';
import type { World } from '../types';
import { BAND_TOP, PATHS, PATH_STEP } from '../pathLibrary';
import { levelSpec } from '../levels';
import { createRng } from '../rng';
import { BASE, IDLE, flightOf, flightTick as tick, flying, germ, landWave, live, quiet } from '../__tests__/flightRig';
import { dropBombs } from './bombs';
import { createWorld } from './world';
import { movePaths } from './paths';
import { updateDives } from './dives';

/** A wave at `level` landed in its slots with its dive due now (hush set, timer reset). */
function due(level: number, seed = 1): World {
    const world = flying(level, level, seed);
    landWave(world);
    world.hush = true;
    return world;
}

const divingRows = (world: World): number[] =>
    [...new Set(live(world).filter(e => e.flight !== 'hold').map(e => e.row))].sort();

describe('updateDives — when a dive starts', () => {
    it('L1-L2 never dive: thousands of frames in hold, no hook, no hush, the timer never counts', () => {
        for (const level of [1, 2]) {
            const world = createWorld(level, 4, BASE, 3, 0, createRng(2));
            const rng = createRng(3);
            for (let f = 0; f < 3000; f++) {
                quiet(world, IDLE, rng);
                world.signal = null;
            }
            expect([world.hook.active, world.hush, world.diveTimer]).toEqual([false, false, 0]);
            expect(live(world).every(e => e.flight === 'hold')).toBe(true);
        }
    });

    it('diveTimer counts only while every live invader holds; at diveFrames the dive is due (hush) and it resets', () => {
        const world = flying(4);
        const spec = levelSpec(4);
        const rng = createRng(4);
        for (let f = 0; f < 100; f++) tick(world, rng);
        expect(world.diveTimer).toBe(0);
        landWave(world);
        live(world)[3].flight = 'settle';
        updateDives(world, rng, spec);
        expect(world.diveTimer).toBe(0);
        live(world)[3].flight = 'hold';
        for (let f = 1; f < flightOf(4).diveFrames; f++) {
            updateDives(world, rng, spec);
            expect([world.diveTimer, world.hush]).toEqual([f, false]);
        }
        updateDives(world, rng, spec);
        expect([world.diveTimer, world.hush, world.hook.active]).toEqual([0, true, false]);
        updateDives(world, rng, spec);
        expect(world.hook.active).toBe(true);
    });

    it('a due dive waits while any bomb is in the air; nobody throws and no bomb timer runs meanwhile', () => {
        const world = due(8);
        const spec = levelSpec(8);
        const rng = createRng(4);
        world.bombs[5].active = true;
        for (const e of live(world)) e.bombCooldown = 1;
        for (let f = 0; f < 120; f++) {
            updateDives(world, rng, spec);
            dropBombs(world, spec, rng);
        }
        expect([world.hook.active, divingRows(world)]).toEqual([false, []]);
        expect(world.bombs.filter(b => b.active).length).toBe(1);
        expect(live(world).every(e => e.bombCooldown === 1)).toBe(true);
        world.bombs[5].active = false;
        updateDives(world, rng, spec);
        expect([world.hook.active, divingRows(world).length]).toEqual([true, 1]);
    });

    it('G1: one hook at a time; nothing starts while a hook is in play, however long the hold has been', () => {
        const world = due(6);
        const spec = levelSpec(6);
        const rng = createRng(4);
        updateDives(world, rng, spec);
        const first = divingRows(world);
        expect(first.length).toBe(1);
        world.hush = true;
        world.diveTimer = 10_000;
        for (let f = 0; f < 50; f++) updateDives(world, rng, spec);
        expect(divingRows(world)).toEqual(first);
        expect(world.diveTimer).toBe(10_000);
    });

    it('G3: the side comes from the ship at the start (x 300 or less: the left wall) and never changes after', () => {
        for (const [shipX, side] of [[120, 1], [300, 1], [301, -1], [520, -1]] as const) {
            const world = due(5);
            const rng = createRng(4);
            world.ship.x = shipX;
            tick(world, rng);
            expect(world.hook.side, `ship at ${shipX}`).toBe(side);
            const divers = live(world).filter(e => e.row === world.hook.row);
            for (let f = 0; f < 400 && world.hook.active; f++) {
                world.ship.x = side > 0 ? 520 : 80;
                tick(world, rng);
                expect(world.hook.side).toBe(side);
                for (const e of divers) expect(e.pathSign).toBe(side);
            }
        }
    });

    it('a row with no live invader is never chosen; every row that has one can be', () => {
        const picked = new Set<number>();
        for (let seed = 1; seed <= 60; seed++) {
            const world = due(5, seed);
            for (const e of world.enemies) if (e.row === 0 || e.row === 2) e.active = false;
            updateDives(world, createRng(seed), levelSpec(5));
            const rows = divingRows(world);
            expect(rows.length).toBe(1);
            picked.add(rows[0]);
            expect(world.hook.row).toBe(rows[0]);
        }
        expect([...picked].sort()).toEqual([1, 3]);
    });

    it('a dive takes the whole row (its live germs) and leaves every other row holding', () => {
        const world = due(7);
        germ(world, 2, 1).active = false;
        updateDives(world, () => 0.5, levelSpec(7));
        const row = world.hook.row;
        for (const e of live(world)) expect(e.flight, `${e.row}/${e.col}`).toBe(e.row === row ? 'leave' : 'hold');
    });
});

describe('updateDives — when the hook ends', () => {
    it('the hook ends, and hush lifts, the tick the row\'s last germ is past bandOut and out of the band', () => {
        const world = due(5);
        const rng = createRng(4);
        tick(world, rng);
        const divers = live(world).filter(e => e.row === world.hook.row);
        const bandOut = PATHS.hook.bandOut * PATH_STEP;
        /** A diver still keeping the hook in play: leaving, or on the hook before bandOut or inside the band. */
        const keeps = (): boolean => divers.some(e => e.flight === 'leave'
            || (e.flight === 'path' && (e.pathPos < bandOut || e.y >= BAND_TOP)));
        let ended = -1;
        for (let f = 0; f < 1000 && ended < 0; f++) {
            const kept = keeps();
            tick(world, rng);
            expect(world.hook.active, `frame ${f}`).toBe(keeps());
            if (world.hook.active) expect(world.hush).toBe(true);
            else ended = f;
            if (ended === f) expect(kept).toBe(true);
        }
        expect([ended > 0, world.hush, world.bandBusy]).toEqual([true, false, false]);
    });

    it('the hook ends, and hush lifts, when the row\'s last germ dies', () => {
        const world = due(5);
        const rng = createRng(4);
        for (let f = 0; f < 80; f++) tick(world, rng);
        expect([world.hook.active, world.hush]).toEqual([true, true]);
        for (const e of world.enemies) if (e.row === world.hook.row) e.active = false;
        movePaths(world);
        expect([world.hook.active, world.hush]).toEqual([false, false]);
    });

    it('after a hook the timer starts again only once the row is back in its slots: at least diveFrames of calm between hooks', () => {
        const world = due(9);
        const rng = createRng(4);
        const starts: number[] = [];
        let ends = -1;
        let wasActive = false;
        for (let f = 0; f < 5000; f++) {
            tick(world, rng);
            if (world.hook.active && !wasActive) starts.push(f);
            if (!world.hook.active && wasActive) ends = f;
            wasActive = world.hook.active;
        }
        expect(starts.length).toBeGreaterThanOrEqual(3);
        for (let k = 1; k < starts.length; k++) expect(starts[k] - starts[k - 1]).toBeGreaterThan(flightOf(9).diveFrames);
        expect(ends).toBeGreaterThan(0);
    });
});
