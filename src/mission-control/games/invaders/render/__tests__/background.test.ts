// Microbe Patrol — the scrolling background: one-time paint and the per-frame drawImage pairs.
import { describe, expect, it } from 'vitest';
import { WORLD_H, WORLD_W } from '../../types';
import { LAYER_SPEEDS, createBackground, drawBackground, layerOffset } from '../background';
import { createView, fitView } from '../view';
import { bgSurfaces, fakeBackground, recordingPaint2D, type Call } from './mockCanvas';

const dy = (c: Call): number => Number(c.args[6]);
const dh = (c: Call): number => Number(c.args[8]);

describe('layerOffset', () => {
    it('wraps into [0, WORLD_H) and grows with scroll, so the content moves down', () => {
        expect(layerOffset(0, 1)).toBe(0);
        expect(layerOffset(100, 1)).toBe(100);
        expect(layerOffset(100, 0.25)).toBe(25);
        expect(layerOffset(WORLD_H + 30, 1)).toBe(30);
        expect(layerOffset(-30, 1)).toBe(WORLD_H - 30);
        for (let s = 0; s < 5000; s += 37) {
            const o = layerOffset(s, 0.55);
            expect(o).toBeGreaterThanOrEqual(0);
            expect(o).toBeLessThan(WORLD_H);
        }
    });
});

describe('drawBackground (per frame)', () => {
    const view = createView();
    fitView(view, 900, 1200); // 1.5 canvas px per world px

    it('draws the gradient once and each tile twice: 7 drawImage calls, nothing else', () => {
        const { ctx, rec } = recordingPaint2D();
        drawBackground(ctx, fakeBackground(), 1234, view);
        expect(rec.calls.map(c => c.name)).toEqual(Array(7).fill('drawImage'));
        expect(rec.sets).toEqual([]);
    });

    it('stretches the gradient strip over the whole field', () => {
        const { ctx, rec } = recordingPaint2D();
        const bg = fakeBackground();
        drawBackground(ctx, bg, 0, view);
        expect(rec.calls[0].args).toEqual([bg.base.image, 0, 0, bg.base.sw, bg.base.sh, 0, 0, WORLD_W, WORLD_H]);
    });

    it('butts each pair of tiles at the seam and covers the field top to bottom, at any scroll', () => {
        const bg = fakeBackground();
        for (const scroll of [0, 1, 333.3, 799.9, 800, 12345.6]) {
            const { ctx, rec } = recordingPaint2D();
            drawBackground(ctx, bg, scroll, view);
            for (let layer = 0; layer < 3; layer++) {
                const upper = rec.calls[1 + layer * 2];
                const lower = rec.calls[2 + layer * 2];
                expect(upper.args[0]).toBe(bg.layers[layer].image);
                expect(lower.args[0]).toBe(bg.layers[layer].image);
                expect(dy(upper) + dh(upper)).toBeCloseTo(dy(lower), 9);
                expect(dy(upper)).toBeLessThanOrEqual(0);
                expect(dy(lower) + dh(lower)).toBeGreaterThanOrEqual(WORLD_H);
                // Whole canvas px under the 1.5 scale: no sub-pixel seams.
                expect(Number.isInteger(Math.round(dy(lower) * 1.5 * 1e6) / 1e6)).toBe(true);
            }
        }
    });

    it('moves the near tile down faster than the mid, the mid faster than the far (parallax, flying forward)', () => {
        const seams = (scroll: number): number[] => {
            const { ctx, rec } = recordingPaint2D();
            drawBackground(ctx, fakeBackground(), scroll, view);
            return [2, 4, 6].map(i => dy(rec.calls[i]));
        };
        const before = seams(100);
        const after = seams(140);
        const moved = after.map((s, i) => s - before[i]);
        expect(moved.every(m => m > 0)).toBe(true);
        expect(moved[0]).toBeLessThan(moved[1]);
        expect(moved[1]).toBeLessThan(moved[2]);
        expect(LAYER_SPEEDS.far).toBeLessThan(LAYER_SPEEDS.mid);
    });
});

describe('createBackground (one-time paint)', () => {
    it('paints a gradient strip and three field-sized tiles at the given scale', () => {
        const surfaces = bgSurfaces();
        const bg = createBackground(1.5, surfaces.make);
        expect(surfaces.made.map(m => [m.w, m.h])).toEqual([[3, 1200], [900, 1200], [900, 1200], [900, 1200]]);
        expect(bg.layers.map(l => l.speed)).toEqual([LAYER_SPEEDS.far, LAYER_SPEEDS.mid, LAYER_SPEEDS.near]);
        expect(bg.layers.map(l => l.image)).toEqual(surfaces.made.slice(1).map(m => m.canvas));
        expect(bg.base.image).toBe(surfaces.made[0].canvas);
        const base = surfaces.made[0].rec.calls;
        expect(base.filter(c => c.name === 'addColorStop').map(c => c.args)).toEqual([[0, '#2A0F35'], [1, '#0D3945']]);
    });

    it('paints every shape three times (one tile up, in place, one down), so the tile wraps', () => {
        const surfaces = bgSurfaces();
        createBackground(1, surfaces.make);
        const [, far, mid, near] = surfaces.made;
        const count = (calls: readonly Call[], name: string) => calls.filter(c => c.name === name).length;
        // bg-far: 21 pink + 21 teal specks, 14 streaks.
        expect(count(far.rec.calls, 'arc')).toBe(42 * 3);
        expect(count(far.rec.calls, 'fillRect')).toBe(14 * 3);
        // bg-mid: 10 cells, each a disc fill and a dimple fill.
        expect(count(mid.rec.calls, 'fill')).toBe(10 * 2 * 3);
        // bg-near: 6 wall/cell shapes, 6 + 4 streaks.
        expect(count(near.rec.calls, 'ellipse')).toBe(6 * 3);
        expect(count(near.rec.calls, 'fillRect')).toBe(10 * 3);
        const shifts = new Set(far.rec.calls.filter(c => c.name === 'arc').map(c => Number(c.args[1]) - 96));
        expect(shifts.has(-WORLD_H) && shifts.has(0) && shifts.has(WORLD_H)).toBe(true);
    });

    it('uses source-atop only around a cell dimple and puts source-over back each time', () => {
        const surfaces = bgSurfaces();
        createBackground(1, surfaces.make);
        for (const { rec } of surfaces.made) {
            const modes = rec.sets.filter(s => s.name === 'globalCompositeOperation').map(s => s.value);
            if (modes.length > 0) expect(modes[modes.length - 1]).toBe('source-over');
            expect(modes.filter(m => m !== 'source-over' && m !== 'source-atop')).toEqual([]);
        }
        // Only the mid layer (the cells) composites at all.
        expect(surfaces.made.map(m => m.rec.sets.some(s => s.name === 'globalCompositeOperation'))).toEqual([false, false, true, false]);
    });
});
