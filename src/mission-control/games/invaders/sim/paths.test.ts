// Weapons v2, WP3b: how a row flies (design-v2-weapons.md 5.4). launchEntry sets a flying wave off from
// spawnWave; movePaths flies it, settles it and makes a diving row leave. The rules it must never break
// and its lifecycle are paths.rules.test.ts. The tests run the flight phases of a step in step order
// (formation, paths, dives: flightTick) unless they need the whole step.
import { describe, it, expect } from 'vitest';
import type { Enemy, PathId, World } from '../types';
import { WORLD_W } from '../types';
import { PATHS, PATH_STEP } from '../pathLibrary';
import { LEAVE_FRAMES, PAIR_LEAD, PAIR_STAGGER, SETTLE_FRAMES, TRAIN_GAP } from '../config';
import { createRng } from '../rng';
import { atSlot, flightOf, flightTick as tick, flying, germ, landWave, live } from '../__tests__/flightRig';
import { launchEntry } from './paths';

/** The oracle: where `id` puts a germ `pos` px along it (a lerp between 2 px samples, x mirrored for sign -1). */
function at(id: PathId, pos: number, sign: 1 | -1): [number, number] {
    const t = PATHS[id];
    const idx = pos <= 0 ? 0 : pos / PATH_STEP;
    const i = Math.min(t.end - 1, Math.floor(idx));
    const f = Math.min(1, idx - i);
    const x = t.xs[i] + (t.xs[i + 1] - t.xs[i]) * f;
    return [sign > 0 ? x : WORLD_W - x, t.ys[i] + (t.ys[i + 1] - t.ys[i]) * f];
}

describe('launchEntry — a flying wave sets off (5.4)', () => {
    it('spawnWave launches it at L3: the bottom row on the hook, the others on the rolled loop, everyone off the field', () => {
        const world = flying(3);
        const flight = flightOf(3);
        expect(flight.loops).toContain(world.waveLoop);
        expect([world.waveAge, world.diveTimer, world.hush, world.entering]).toEqual([0, 0, true, true]);
        expect({ ...world.hook }).toEqual({ active: true, side: 1, row: 3 });
        for (const e of live(world)) {
            expect([e.flight, e.targetable], `${e.row}/${e.col}`).toEqual(['path', false]);
            expect(e.x < 0 || e.x > WORLD_W || e.y < 0, `${e.row}/${e.col} off the field`).toBe(true);
            if (e.row === 3) {
                expect([e.path, e.pathSign, e.pathSpeed]).toEqual(['hook', 1, flight.hookSpeed]);
                expect(e.pathPos).toBeCloseTo(-e.col * TRAIN_GAP, 9);
                expect([e.x, e.y]).toEqual([50, -60]);
                continue;
            }
            const pair = Math.floor(e.row / 2);
            expect([e.path, e.pathSign, e.pathSpeed, e.loopsLeft]).toEqual([world.waveLoop, e.row % 2 === 0 ? 1 : -1, flight.pathSpeed, flight.laps]);
            expect(e.pathPos).toBeCloseTo(-(PAIR_LEAD + PAIR_STAGGER * pair) * flight.pathSpeed - e.col * TRAIN_GAP, 9);
            expect([e.x, e.y]).toEqual(at(e.path, 0, e.pathSign));
        }
    });

    it('the hook comes down the wall nearer the ship: x 300 or less the left one, beyond it the right one (mirrored)', () => {
        const world = flying(4);
        world.ship.x = 301;
        launchEntry(world, createRng(3), flightOf(4));
        expect([world.hook.active, world.hook.side, world.hook.row]).toEqual([true, -1, 3]);
        for (const e of live(world).filter(x => x.row === 3)) expect([e.pathSign, e.x, e.y]).toEqual([-1, 550, -60]);
        world.ship.x = 300;
        launchEntry(world, createRng(3), flightOf(4));
        expect(world.hook.side).toBe(1);
    });

    it('L1-L2 stay static: every invader holds its slot, targetable; no loop, hook or hush', () => {
        for (const level of [1, 2]) {
            const world = flying(level, 3);
            expect([world.waveLoop, world.hook.active, world.hush, world.entering]).toEqual([null, false, false, false]);
            for (const e of live(world)) expect([e.flight, e.targetable, atSlot(world, e)]).toEqual(['hold', true, true]);
        }
    });

    it('the loop is rolled per wave from the level\'s list with the world\'s rng: 40 seeds at L9 fly all six', () => {
        const seen = new Set<string | null>();
        for (let seed = 1; seed <= 40; seed++) seen.add(flying(9, 9, seed).waveLoop);
        expect([...seen].sort()).toEqual([...flightOf(9).loops].sort());
    });
});

describe('movePaths — happy', () => {
    it('a train keeps its 64 px path gaps, each germ where the table puts it; waveAge counts the ticks', () => {
        const world = flying(3);
        const rng = createRng(5);
        for (let f = 1; f <= 400; f++) {
            tick(world, rng);
            expect(world.waveAge).toBe(f);
            for (let row = 0; row < 4; row++) {
                for (let col = 0; col < 5; col++) {
                    const e = germ(world, row, col);
                    if (e.flight !== 'path') continue;
                    const [x, y] = at(e.path, e.pathPos, e.pathSign);
                    expect([e.x - x, e.y - y].map(d => Math.abs(d) < 1e-3), `${row}/${col} frame ${f}`).toEqual([true, true]);
                    const next = col < 4 ? germ(world, row, col + 1) : null;
                    if (next !== null && next.flight === 'path') expect(e.pathPos - next.pathPos).toBeCloseTo(TRAIN_GAP, 6);
                }
            }
        }
    });

    it('pathSign -1 is the mirror: rows 0 and 1 fly the same loop at the same pathPos, x read as 600 - x', () => {
        const world = flying(4, 4, 2);
        const rng = createRng(5);
        let compared = 0;
        for (let f = 0; f < 300; f++) {
            tick(world, rng);
            for (let col = 0; col < 5; col++) {
                const a = germ(world, 0, col);
                const b = germ(world, 1, col);
                if (a.flight !== 'path' || b.flight !== 'path') continue;
                compared++;
                expect(b.pathPos).toBeCloseTo(a.pathPos, 9);
                expect(b.x).toBeCloseTo(WORLD_W - a.x, 3);
                expect(b.y).toBeCloseTo(a.y, 3);
            }
        }
        expect(compared).toBeGreaterThan(1000);
    });

    it('the pair delays: pair g leaves sample 0 PAIR_LEAD + PAIR_STAGGER × g frames after the spawn; the hook row at once', () => {
        const world = flying(9);
        const rng = createRng(5);
        const start = [0, 1, 2, 3, 4].map(row => [germ(world, row, 0).x, germ(world, row, 0).y]);
        const firstMove: number[] = [0, 0, 0, 0, 0];
        for (let f = 1; f <= 200; f++) {
            tick(world, rng);
            for (let row = 0; row < 5; row++) {
                const e = germ(world, row, 0);
                if (firstMove[row] === 0 && Math.hypot(e.x - start[row][0], e.y - start[row][1]) > 0.5) firstMove[row] = f;
            }
        }
        const due = (pair: number): number => PAIR_LEAD + PAIR_STAGGER * pair + 1;
        expect(firstMove).toEqual([due(0), due(0), due(1), due(1), 1]);
    });

    it('a closed loop flies loopsLeft laps then settles (L10: 2 laps, one step back); an open table never laps', () => {
        const wraps = (world: World): number => {
            const rng = createRng(5);
            const e = germ(world, 0, 0);
            let n = 0;
            for (let f = 0; f < 4000 && e.flight === 'path'; f++) {
                const before = e.pathPos;
                tick(world, rng);
                if (e.flight === 'path' && e.pathPos < before) n++;
            }
            expect(e.flight).not.toBe('path');
            return n;
        };
        expect(wraps(flying(3))).toBe(0);
        let seed = 1;
        while (flying(10, 10, seed).waveLoop === 'loops') seed++;
        expect(wraps(flying(10, 10, seed))).toBe(1);
        seed = 1;
        while (flying(10, 10, seed).waveLoop !== 'loops') seed++;
        expect(wraps(flying(10, 10, seed))).toBe(0);
    });

    it('a settle eases into its swaying slot and lands on it exactly, within SETTLE_FRAMES; entering ends when all hold', () => {
        const world = flying(3);
        const rng = createRng(5);
        const settling = new Map<Enemy, number>();
        let landed = 0;
        let swayed = false;
        for (let f = 0; f < 1500 && world.entering; f++) {
            const sway = world.formation.offsetX;
            tick(world, rng);
            for (const e of live(world)) {
                if (e.flight === 'settle') {
                    settling.set(e, (settling.get(e) ?? 0) + 1);
                    swayed = swayed || world.formation.offsetX !== sway;
                } else if (e.flight === 'hold' && settling.has(e)) {
                    expect(atSlot(world, e), `${e.row}/${e.col}`).toBe(true);
                    expect(settling.get(e)).toBeLessThan(SETTLE_FRAMES);
                    settling.delete(e);
                    landed++;
                }
            }
            if (world.entering) expect(live(world).every(e => e.flight === 'hold')).toBe(false);
        }
        expect([landed, world.entering, swayed]).toEqual([20, false, true]);
        expect(live(world).every(e => e.flight === 'hold' && atSlot(world, e))).toBe(true);
    });

    it('a leave eases from the slot to the top of the hook\'s wall in LEAVE_FRAMES, then flies the hook from there', () => {
        const world = flying(5);
        const rng = createRng(5);
        landWave(world);
        world.ship.x = 450;
        world.hush = true;
        tick(world, rng);
        const row = world.hook.row;
        const divers = live(world).filter(e => e.row === row);
        expect([world.hook.active, world.hook.side, divers.every(e => e.flight === 'leave')]).toEqual([true, -1, true]);
        for (let f = 1; f < LEAVE_FRAMES; f++) {
            tick(world, rng);
            expect(divers.every(e => e.flight === 'leave'), `frame ${f}`).toBe(true);
        }
        tick(world, rng);
        for (const e of divers) {
            expect([e.flight, e.path, e.pathSign, e.x, e.y]).toEqual(['path', 'hook', -1, 550, -60]);
            expect(e.pathPos).toBeCloseTo(-e.col * TRAIN_GAP, 9);
        }
    });
});
