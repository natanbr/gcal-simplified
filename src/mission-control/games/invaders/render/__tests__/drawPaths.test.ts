// Microbe Patrol — the flight cues (design-v2-weapons.md 5.6, G5): the loop preview in a wave's first
// second, the hook's path and wall chevrons while it comes, and from HOOK_WARN_FRAMES before the band
// the red danger strip, the green safe lane and an arrow pointing at it. Nothing on a static level and
// nothing once the hook has passed.
import { describe, expect, it } from 'vitest';
import type { World } from '../../types';
import { WORLD_W } from '../../types';
import { HOOK_WARN_FRAMES, PREVIEW_FRAMES } from '../../config';
import { BAND_BOTTOM, BAND_TOP, FREE_LANE_FROM, PATHS, PATH_STEP, SWEEP_REACH } from '../../pathLibrary';
import { BASE, flying, live } from '../../__tests__/flightRig';
import { createRng } from '../../rng';
import { createWorld } from '../../sim/world';
import type { Atlas } from '../atlas';
import { drawPaths, PREVIEW_DOT_EVERY } from '../drawPaths';
import { PALETTE } from '../palette';
import { resolveFrames } from '../renderer';
import { ARROW_SPRITES, CHEVRON_SPRITE, HOOK_DOT_SPRITE, PATH_DOT_SPRITE, type SpriteId } from '../spriteIds';
import { createView, fitView } from '../view';
import { fakeAtlas, recordingPaint2D, type Recorder } from './mockCanvas';

const atlas: Atlas = fakeAtlas();
const fr = resolveFrames(atlas);

function draw(world: World): Recorder {
    const view = createView();
    fitView(view, 600, 800);
    const { ctx, rec } = recordingPaint2D();
    drawPaths(ctx, view, fr, world);
    return rec;
}

/** How many of each sprite were drawn. */
function count(rec: Recorder): Map<SpriteId, number> {
    const byCorner = new Map<string, SpriteId>();
    for (const [id, f] of atlas.frames) byCorner.set(`${f.sx},${f.sy}`, id);
    const n = new Map<SpriteId, number>();
    for (const c of rec.calls) {
        if (c.name !== 'drawImage') continue;
        const id = byCorner.get(`${c.args[1]},${c.args[2]}`);
        if (id !== undefined) n.set(id, (n.get(id) ?? 0) + 1);
    }
    return n;
}

const rects = (rec: Recorder) => rec.calls.filter(c => c.name === 'fillRect').map(c => c.args);
const dotsOf = (end: number): number => Math.floor(end / PREVIEW_DOT_EVERY) + 1;

/** The fillStyle and globalAlpha in force at each fillRect. */
function paintOf(rec: Recorder): Array<[unknown, unknown]> {
    let style: unknown = null;
    let alpha: unknown = 1;
    const out: Array<[unknown, unknown]> = [];
    for (const line of rec.log) {
        if (line.startsWith('fillStyle=')) style = line.slice('fillStyle='.length);
        else if (line.startsWith('globalAlpha=')) alpha = Number(line.slice('globalAlpha='.length));
        else if (line === 'fillRect') out.push([style, alpha]);
    }
    return out;
}

/** An L3 wave past its preview, its hook's lead germ `toBand` frames from the band (negative: inside it). */
function hookComing(toBand: number, side: 1 | -1 = 1): World {
    const world = flying(3);
    world.ship.x = side > 0 ? 200 : 400;
    world.waveAge = PREVIEW_FRAMES;
    world.hook.side = side;
    for (const e of live(world).filter(g => g.row === world.hook.row)) {
        e.pathSign = side;
        e.pathPos = PATHS.hook.bandIn * PATH_STEP - toBand * e.pathSpeed - e.col * 64;
    }
    world.bandBusy = toBand <= 0;
    return world;
}

describe('drawPaths — when nothing shows', () => {
    it('a static level (L1-L2) draws nothing, ever', () => {
        for (const level of [1, 2]) {
            const world = createWorld(level, 3, BASE, 3, 0, createRng(1));
            for (const frame of [0, 5, 15, 30]) {
                world.frame = frame;
                expect(draw(world).calls, `L${level}`).toEqual([]);
            }
        }
    });

    it('a flying wave past its preview with no hook in play draws nothing (the hook has passed)', () => {
        const world = hookComing(200);
        world.hook.active = false;
        world.bandBusy = false;
        expect(draw(world).calls).toEqual([]);
    });
});

describe('drawPaths — the cues', () => {
    it('the loop preview: a dot every 16th sample of the loop and of its mirror, at half alpha, for PREVIEW_FRAMES', () => {
        const world = flying(4);
        world.hook.active = false;
        expect(world.waveLoop).not.toBeNull();
        const end = PATHS[world.waveLoop ?? 'circle'].end;
        for (const age of [0, PREVIEW_FRAMES - 1]) {
            world.waveAge = age;
            const rec = draw(world);
            expect(count(rec).get(PATH_DOT_SPRITE), `age ${age}`).toBe(2 * dotsOf(end));
            expect(rec.sets.some(s => s.name === 'globalAlpha' && s.value === 0.5)).toBe(true);
        }
        world.waveAge = PREVIEW_FRAMES;
        expect(count(draw(world)).get(PATH_DOT_SPRITE)).toBeUndefined();
    });

    it('the hook preview: 41 dots on the hook\'s wall and 2 chevrons shown 10 of every 20 frames, until the band', () => {
        const world = hookComing(HOOK_WARN_FRAMES + 30);
        expect(dotsOf(PATHS.hook.end)).toBe(41);
        world.frame = 3;
        expect([count(draw(world)).get(HOOK_DOT_SPRITE), count(draw(world)).get(CHEVRON_SPRITE)]).toEqual([41, 2]);
        world.frame = 13;
        expect([count(draw(world)).get(HOOK_DOT_SPRITE), count(draw(world)).get(CHEVRON_SPRITE)]).toEqual([41, undefined]);
        const inBand = hookComing(-1);
        expect(count(draw(inBand)).get(HOOK_DOT_SPRITE)).toBeUndefined();
    });

    it('G5: the strips and the arrow start HOOK_WARN_FRAMES before the lead germ reaches the band, not a frame sooner', () => {
        expect(rects(draw(hookComing(HOOK_WARN_FRAMES + 1)))).toEqual([]);
        const rec = draw(hookComing(HOOK_WARN_FRAMES));
        expect(rects(rec)).toHaveLength(2);
        expect(count(rec).get(ARROW_SPRITES[1])).toBe(1);
    });

    it('the danger strip covers the band from the wall to SWEEP_REACH, the safe lane the rest; mirrored for a right hook', () => {
        const left = draw(hookComing(10, 1));
        expect(rects(left)).toEqual([
            [0, BAND_TOP, SWEEP_REACH, BAND_BOTTOM - BAND_TOP],
            [FREE_LANE_FROM, BAND_TOP, WORLD_W - FREE_LANE_FROM, BAND_BOTTOM - BAND_TOP],
        ]);
        expect(paintOf(left)).toEqual([[PALETTE.danger, 0.25], [PALETTE.safe, 0.2]]);
        const right = draw(hookComing(10, -1));
        expect(rects(right)).toEqual([
            [WORLD_W - SWEEP_REACH, BAND_TOP, SWEEP_REACH, BAND_BOTTOM - BAND_TOP],
            [0, BAND_TOP, WORLD_W - FREE_LANE_FROM, BAND_BOTTOM - BAND_TOP],
        ]);
        expect([count(left).get(ARROW_SPRITES[1]), count(right).get(ARROW_SPRITES[0])]).toEqual([1, 1]);
    });

    it('the strips stay while a germ is in the band, and go when the band is clear', () => {
        const busy = hookComing(-40);
        expect(rects(draw(busy))).toHaveLength(2);
        busy.bandBusy = false;
        expect(rects(draw(busy))).toEqual([]);
    });

    it('always leaves globalAlpha at 1 for the sprites drawn after it', () => {
        for (const world of [flying(5), hookComing(10), hookComing(-5, -1)]) {
            const rec = draw(world);
            const alphas = rec.sets.filter(s => s.name === 'globalAlpha');
            expect(alphas.length).toBeGreaterThan(0);
            expect(alphas[alphas.length - 1].value).toBe(1);
        }
    });
});
