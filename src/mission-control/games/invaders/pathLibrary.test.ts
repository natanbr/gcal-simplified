// Weapons v2, WP3b: the path library (design-v2-weapons.md 5.2, 5.5 G2 and G9). The seven flight
// shapes are tables built once at import, sampled every PATH_STEP px of arc length; the per-tick
// sim only reads them. These tests pin the tables to table 5.2 and prove the dodge guarantees on
// the geometry itself: only the hook enters the ship's band, and a free lane always exists.
import { describe, it, expect } from 'vitest';
import type { PathId } from './types';
import { WORLD_W } from './types';
import { ENEMY_HALF, SHIP_HIT_HALF_H, SHIP_HIT_HALF_W, SHIP_MAX_X, SHIP_MIN_X, SHIP_Y } from './config';
import * as library from './pathLibrary';
import { BAND_BOTTOM, BAND_TOP, FREE_LANE_FROM, HOOK_REACH, PATHS, PATH_STEP, SWEEP_REACH } from './pathLibrary';

/** Table 5.2: samples, entry px, lap px, max y on the field, max x, off-field share of the lap. */
const TABLE_5_2: Readonly<Record<PathId, readonly [number, number, number, number, number, number]>> = {
    circle: [525, 358, 690, 350, 410, 0],
    ellipse: [652, 358, 944, 310, 500, 0],
    snake: [714, 256, 1170, 320, 500, 0],
    figure8: [748, 392, 1102, 310, 500, 0],
    wide: [895, 358, 1430, 270, 640, 0.15],
    loops: [743, 0, 1484, 245, 676, 0.16],
    hook: [650, 0, 1298, 700, 330, 0.05],
};
const IDS = Object.keys(TABLE_5_2) as PathId[];
const LOOPS = IDS.filter(id => id !== 'hook');
const BIGGEST_HALF = Math.max(...Object.values(ENEMY_HALF));
/** Contact between the ship's hull and the largest germ: |dx| and |dy| under these. */
const CONTACT_X = SHIP_HIT_HALF_W + BIGGEST_HALF;
const CONTACT_Y = SHIP_HIT_HALF_H + BIGGEST_HALF;

const onField = (x: number, y: number): boolean => x >= 0 && x <= WORLD_W && y >= 0;

describe('pathLibrary — the tables (table 5.2)', () => {
    it('holds the seven shapes as typed arrays, one sample every PATH_STEP px', () => {
        expect(PATH_STEP).toBe(2);
        expect(Object.keys(PATHS).sort()).toEqual([...IDS].sort());
        for (const id of IDS) {
            const t = PATHS[id];
            expect(t.id).toBe(id);
            expect(t.xs).toBeInstanceOf(Float32Array);
            expect(t.ys).toBeInstanceOf(Float32Array);
            expect([t.xs.length, t.ys.length], id).toEqual([t.end + 1, t.end + 1]);
        }
    });

    it('sample counts, entry and lap lengths, max y on the field, max x and the off-field share match table 5.2', () => {
        for (const id of IDS) {
            const t = PATHS[id];
            const [samples, entryPx, lapPx, maxY, maxX, offShare] = TABLE_5_2[id];
            expect(Math.abs(t.end + 1 - samples), `${id} samples ${t.end + 1}`).toBeLessThanOrEqual(1);
            expect(Math.abs(t.loopStart * PATH_STEP - entryPx), `${id} entry`).toBeLessThanOrEqual(PATH_STEP);
            expect(Math.abs((t.end - t.loopStart) * PATH_STEP - lapPx), `${id} lap`).toBeLessThanOrEqual(PATH_STEP);
            let fieldMaxY = Number.NEGATIVE_INFINITY;
            let off = 0;
            for (let i = 0; i <= t.end; i++) {
                if (t.xs[i] >= 0 && t.xs[i] <= WORLD_W) fieldMaxY = Math.max(fieldMaxY, t.ys[i]);
                if (i >= t.loopStart && !onField(t.xs[i], t.ys[i])) off++;
            }
            expect(Math.abs(fieldMaxY - maxY), `${id} max y ${fieldMaxY}`).toBeLessThanOrEqual(1);
            expect(Math.abs(Math.max(...t.xs) - maxX), `${id} max x`).toBeLessThanOrEqual(1);
            expect(Math.abs(off / (t.end - t.loopStart + 1) - offShare), `${id} off share`).toBeLessThanOrEqual(0.01);
            expect(t.closed, id).toBe(id !== 'hook' && id !== 'loops');
        }
    });

    it('consecutive samples are 2 px apart (± 0.01); only the snake\'s 3 lane-to-turn corners cut a chord shorter', () => {
        for (const id of IDS) {
            const t = PATHS[id];
            let short = 0;
            for (let i = 1; i <= t.end; i++) {
                const d = Math.hypot(t.xs[i] - t.xs[i - 1], t.ys[i] - t.ys[i - 1]);
                expect(d, `${id} sample ${i}`).toBeLessThanOrEqual(PATH_STEP + 0.01);
                if (d < PATH_STEP - 0.01) short++;
                // A 55° corner straddled by one step: the chord is at least 2 cos(27.5°) = 1.77 px.
                expect(d, `${id} sample ${i}`).toBeGreaterThan(1.75);
            }
            expect(short, id).toBeLessThanOrEqual(id === 'snake' ? 3 : 0);
        }
    });

    it('every path starts off the field: a loop off the left edge (x < 0), the hook above the top (y < 0)', () => {
        for (const id of LOOPS) expect(PATHS[id].xs[0], id).toBeLessThan(0);
        expect(PATHS.hook.ys[0]).toBeLessThan(0);
        expect([PATHS.hook.xs[0], PATHS.hook.ys[0]]).toEqual([50, -60]);
    });

    it('a closed loop\'s last sample lies within 2 px of its lap start, so a second lap goes on seamlessly', () => {
        for (const id of LOOPS.filter(l => PATHS[l].closed)) {
            const t = PATHS[id];
            const gap = Math.hypot(t.xs[t.end] - t.xs[t.loopStart], t.ys[t.end] - t.ys[t.loopStart]);
            expect(gap, id).toBeLessThan(PATH_STEP);
            expect(t.loopStart, id).toBeGreaterThan(0);
        }
    });
});

describe('pathLibrary — the ship\'s band (G9) and the derived constants', () => {
    it('BAND_TOP 648 and BAND_BOTTOM 752: where a germ can touch the hull, from SHIP_Y, the hull and the biggest germ', () => {
        expect(BAND_TOP).toBe(SHIP_Y - SHIP_HIT_HALF_H - BIGGEST_HALF);
        expect([BAND_TOP, BAND_BOTTOM]).toEqual([648, 752]);
    });

    it('no loop comes below y 480 or enters the band (bandIn = bandOut = -1); only the hook does', () => {
        for (const id of LOOPS) {
            const t = PATHS[id];
            expect(Math.max(...t.ys), id).toBeLessThanOrEqual(480);
            expect([t.bandIn, t.bandOut], id).toEqual([-1, -1]);
        }
        expect(PATHS.hook.bandIn).toBeGreaterThan(0);
    });

    it('the hook enters the band about 710 px along and leaves it about 1040 px along', () => {
        const hook = PATHS.hook;
        expect(Math.abs(hook.bandIn * PATH_STEP - 710)).toBeLessThanOrEqual(3);
        expect(Math.abs(hook.bandOut * PATH_STEP - 1040)).toBeLessThanOrEqual(3);
        for (let i = 0; i <= hook.end; i++) {
            const inBand = i >= hook.bandIn && i <= hook.bandOut;
            expect(hook.ys[i] >= BAND_TOP, `hook sample ${i}`).toBe(inBand);
        }
    });

    it('HOOK_REACH 330 (the hook\'s farthest x), SWEEP_REACH 360 (plus a germ) and FREE_LANE_FROM 390, read from the table', () => {
        expect(HOOK_REACH).toBe(Math.ceil(Math.max(...PATHS.hook.xs)));
        expect([HOOK_REACH, SWEEP_REACH, FREE_LANE_FROM]).toEqual([330, 360, 390]);
        expect(FREE_LANE_FROM).toBeLessThan(SHIP_MAX_X);
    });
});

describe('pathLibrary — the safe lane (G2)', () => {
    /** True when a ship centred at `shipX` touches the hook germ at sample i, the hook on `side`. */
    function touches(shipX: number, i: number, side: 1 | -1): boolean {
        const hook = PATHS.hook;
        const x = side > 0 ? hook.xs[i] : WORLD_W - hook.xs[i];
        return Math.abs(shipX - x) < CONTACT_X && Math.abs(SHIP_Y - hook.ys[i]) < CONTACT_Y;
    }

    it('no ship centre in the free lane touches any hook sample, for the largest germ, on either wall', () => {
        const hits: string[] = [];
        for (let shipX = FREE_LANE_FROM; shipX <= SHIP_MAX_X; shipX++) {
            for (let i = 0; i <= PATHS.hook.end; i++) {
                if (touches(shipX, i, 1)) hits.push(`left hook, ship ${shipX}, sample ${i}`);
                if (touches(WORLD_W - shipX, i, -1)) hits.push(`right hook, ship ${WORLD_W - shipX}, sample ${i}`);
            }
        }
        expect(hits).toEqual([]);
        expect(SHIP_MAX_X - FREE_LANE_FROM).toBeGreaterThanOrEqual(5 * 2 * SHIP_HIT_HALF_W);
        expect(WORLD_W - FREE_LANE_FROM).toBeGreaterThanOrEqual(SHIP_MIN_X);
    });

    it('a ship parked at x 300 is touched by both hooks (the premise of the parked-ship test, B5)', () => {
        let left = false;
        let right = false;
        for (let i = 0; i <= PATHS.hook.end; i++) {
            left = left || touches(WORLD_W / 2, i, 1);
            right = right || touches(WORLD_W / 2, i, -1);
        }
        expect([left, right]).toEqual([true, true]);
    });
});

describe('pathLibrary — data only (structural)', () => {
    it('exports no function, and no table holds one: per-tick code can only read it', () => {
        for (const [name, value] of Object.entries(library)) expect(typeof value, name).not.toBe('function');
        for (const id of IDS) {
            for (const [key, value] of Object.entries(PATHS[id])) expect(typeof value, `${id}.${key}`).not.toBe('function');
            expect(Object.isFrozen(PATHS[id]), id).toBe(true);
        }
        expect(Object.isFrozen(PATHS)).toBe(true);
    });
});
