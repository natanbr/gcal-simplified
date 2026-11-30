// Weapons v2, WP3b: what a flight must never do, and its lifecycle (design-v2-weapons.md 5.4, 5.5 G9).
// The rules: targetable only inside the field and above the nose; only a hook enters the ship's band;
// the formation offset never moves a flying germ; every flight ends in the germ's own slot.
import { describe, it, expect } from 'vitest';
import { START_LIVES, WORLD_W } from '../types';
import { BAND_TOP } from '../pathLibrary';
import { SHIP_NOSE_DY, SHIP_Y, TRAIN_GAP } from '../config';
import { createRng } from '../rng';
import { BASE, IDLE, atSlot, flightTick as tick, flying, germ, landWave, live } from '../__tests__/flightRig';
import { LEVEL_CLEAR_SIGNAL } from './preallocated';
import { createWorld } from './world';
import { step } from './step';

describe('movePaths — negative', () => {
    it('targetable is exactly "inside the field and above the nose": false off the field and at y 660 or below', () => {
        const world = flying(4);
        const rng = createRng(5);
        let off = 0;
        let low = 0;
        for (let f = 0; f < 2600; f++) {
            tick(world, rng);
            for (const e of live(world)) {
                const inside = e.x >= 0 && e.x <= WORLD_W && e.y >= 0 && e.y < SHIP_Y + SHIP_NOSE_DY;
                expect(e.targetable, `${e.row}/${e.col} at ${e.x}, ${e.y}`).toBe(inside);
                if (!inside && e.y < SHIP_Y + SHIP_NOSE_DY) off++;
                if (!inside && e.y >= SHIP_Y + SHIP_NOSE_DY) low++;
            }
        }
        expect([off > 0, low > 0]).toEqual([true, true]);
    });

    it('bandBusy comes only from a hook: no loop, settle or leave ever enters the band', () => {
        const world = flying(8);
        const rng = createRng(5);
        let busy = 0;
        for (let f = 0; f < 3000; f++) {
            tick(world, rng);
            // No reach rule runs here (it would have stopped the descent at y 638): hold the slots at home.
            world.formation.offsetY = 0;
            const inBand = live(world).filter(e => e.y >= BAND_TOP);
            expect(inBand.every(e => e.flight === 'path' && e.path === 'hook'), `frame ${f}`).toBe(true);
            expect(world.bandBusy).toBe(inBand.length > 0);
            if (world.bandBusy) busy++;
        }
        expect(busy).toBeGreaterThan(0);
    });

    it('the formation offset (sway and descent) never moves a germ on a path or leaving its slot', () => {
        const a = flying(8, 8, 3);
        const b = flying(8, 8, 3);
        for (let f = 0; f < 120; f++) {
            tick(a, createRng(f));
            tick(b, createRng(f));
        }
        b.formation.offsetX += 20;
        b.formation.offsetY += 120;
        tick(a, createRng(9));
        tick(b, createRng(9));
        const moving = live(a).filter(e => e.flight === 'path' || e.flight === 'leave');
        expect(moving.length).toBeGreaterThan(0);
        for (const e of moving) expect([e.x, e.y]).toEqual([germ(b, e.row, e.col).x, germ(b, e.row, e.col).y]);
    });

    it('no invader ever ends a flight anywhere but its own slot, through the entry and the dives', () => {
        const world = flying(6);
        const rng = createRng(5);
        let hooks = 0;
        let wasActive = world.hook.active;
        for (let f = 0; f < 5000; f++) {
            tick(world, rng);
            for (const e of live(world)) if (e.flight === 'hold') expect(atSlot(world, e), `${e.row}/${e.col} frame ${f}`).toBe(true);
            if (world.hook.active && !wasActive) hooks++;
            wasActive = world.hook.active;
        }
        expect(hooks).toBeGreaterThanOrEqual(2);
    });
});

describe('movePaths — lifecycle', () => {
    it('a paused world (a pending signal) advances no path, settle or age', () => {
        const world = flying(3);
        for (let f = 0; f < 50; f++) step(world, IDLE, createRng(f));
        world.signal = LEVEL_CLEAR_SIGNAL;
        const before = JSON.stringify(world);
        for (let f = 0; f < 100; f++) step(world, IDLE, createRng(f));
        expect(JSON.stringify(world)).toBe(before);
    });

    it('a killed train member leaves a gap; the others fly on and the wave still settles', () => {
        const world = flying(3);
        const rng = createRng(5);
        for (let f = 0; f < 150; f++) tick(world, rng);
        const dead = germ(world, 0, 2);
        dead.active = false;
        const frozenAt = dead.pathPos;
        for (let f = 0; f < 1500 && world.entering; f++) {
            tick(world, rng);
            const a = germ(world, 0, 1);
            const b = germ(world, 0, 3);
            if (a.flight === 'path' && b.flight === 'path') expect(a.pathPos - b.pathPos).toBeCloseTo(2 * TRAIN_GAP, 6);
        }
        expect([world.entering, dead.pathPos, live(world).length]).toEqual([false, frozenAt, 19]);
    });

    it('a new wave or a new level starts the flight state afresh: hook, hush, dive timer and preview', () => {
        const world = flying(3, 4); // rung 4: two waves
        const rng = createRng(5);
        landWave(world);
        world.diveTimer = 77;
        for (const e of world.enemies) e.active = false;
        for (let f = 0; f < 200 && world.wave === 0; f++) step(world, IDLE, rng);
        expect(world.wave).toBe(1);
        // The new wave spawned early in that step (advanceWaves), and its first flight phase ran after it.
        expect([world.waveAge, world.diveTimer, world.hush, world.entering, world.hook.active]).toEqual([1, 0, true, true, true]);
        const next = createWorld(2, 3, BASE, START_LIVES, 0, createRng(5));
        expect([next.waveAge, next.diveTimer, next.hush, next.hook.active, next.waveLoop, next.bandBusy]).toEqual([0, 0, false, false, null, false]);
        const flyingNext = createWorld(4, 4, BASE, START_LIVES, 0, createRng(5));
        expect([flyingNext.waveAge, flyingNext.diveTimer, flyingNext.hush, flyingNext.hook.active]).toEqual([0, 0, true, true]);
    });
});
