// Microbe Patrol — the effect passes do no canvas work at all on a frame with nothing to draw (most frames
// have no beam, no arc and, before level 3, no invader with a health bar); bullets drawn at their power's
// scale; beams as strokes along their slope (design-v2-weapons.md section 8, "Bullets" and "Laser").
import { describe, expect, it } from 'vitest';
import { BULLET_SCALE_MAX, BULLET_SCALE_MIN } from '../../config';
import type { World } from '../../types';
import { drawArcs, drawBeams, drawShots, beamTopX, bulletScale, SHIP_NOSE_Y } from '../drawEntities';
import { drawHealthBars } from '../drawEnemies';
import { frameOf } from '../atlas';
import { resolveFrames } from '../renderer';
import { BULLET_CENTER, BULLET_IDS, DRILL_IDS } from '../spriteIds';
import { createView, fitView } from '../view';
import { fakeAtlas, populatedWorld, recordingPaint2D } from './mockCanvas';

function quietWorld(): World {
    const world = populatedWorld();
    for (const b of world.beams) b.active = false;
    for (const a of world.arcs) a.active = false;
    for (const e of world.enemies) if (e.tier === 'C') e.active = false;
    return world;
}

function view() {
    const v = createView();
    fitView(v, 600, 800);
    return v;
}

describe('drawEntities — nothing active, nothing touched', () => {
    it('drawBeams with no beam sets no alpha, colour or width and strokes nothing', () => {
        const { ctx, rec } = recordingPaint2D();
        drawBeams(ctx, quietWorld());
        expect(rec.log).toEqual([]);
    });

    it('drawArcs with no arc sets no stroke style and strokes no empty path', () => {
        const { ctx, rec } = recordingPaint2D();
        drawArcs(ctx, quietWorld());
        expect(rec.log).toEqual([]);
    });

    it('drawHealthBars with no barred invader sets no fill colour', () => {
        const { ctx, rec } = recordingPaint2D();
        drawHealthBars(ctx, view(), quietWorld());
        expect(rec.log).toEqual([]);
    });

    it('one active of each still draws (the early-out looks at every slot)', () => {
        const world = quietWorld();
        world.beams[world.beams.length - 1].active = true;
        world.arcs[world.arcs.length - 1].active = true;
        const c = world.enemies.find(e => e.tier === 'C');
        if (!c) throw new Error('populatedWorld has a tier C invader');
        c.active = true;
        const { ctx, rec } = recordingPaint2D();
        drawBeams(ctx, world);
        expect(rec.calls.filter(call => call.name === 'stroke')).toHaveLength(3);
        drawArcs(ctx, world);
        expect(rec.calls.filter(call => call.name === 'stroke')).toHaveLength(3 + 2);
        drawHealthBars(ctx, view(), world);
        expect(rec.calls.filter(call => call.name === 'fillRect')).toHaveLength(1 + 3);
    });
});

describe('bulletScale — the drawn size of a bullet (the hit box never grows)', () => {
    it('is 0.8 + 0.2 × damage, clamped to 0.8 .. 1.6', () => {
        expect(bulletScale(1)).toBeCloseTo(1);
        expect(bulletScale(1.5)).toBeCloseTo(1.1);
        expect(bulletScale(3)).toBeCloseTo(1.4);
        expect(bulletScale(4)).toBeCloseTo(BULLET_SCALE_MAX);
        expect(bulletScale(9)).toBe(BULLET_SCALE_MAX);
        expect(bulletScale(0)).toBe(BULLET_SCALE_MIN);
        expect(bulletScale(-2)).toBe(BULLET_SCALE_MIN);
        expect(bulletScale(Number.NaN)).toBe(BULLET_SCALE_MIN);
    });

    it('draws a bolt at its scale out of the bolt baked at the largest one: a split pellet is as big as the bolt', () => {
        const atlas = fakeAtlas();
        const fr = resolveFrames(atlas);
        const straight = frameOf(atlas, BULLET_IDS[BULLET_CENTER]);
        const width = (damage: number, vx = 0) => {
            const world = populatedWorld();
            for (const s of world.shots) s.active = false;
            Object.assign(world.shots[0], { active: true, kind: 'bullet', x: 300, y: 400, vx, vy: -12, damage });
            const { ctx, rec } = recordingPaint2D();
            drawShots(ctx, view(), fr, world);
            const draw = rec.calls.find(c => c.name === 'drawImage');
            return Number(draw?.args[7]);
        };
        expect(width(4)).toBe(straight.w); // 1.6: the raster size
        expect(width(1)).toBeCloseTo(straight.w / BULLET_SCALE_MAX, 0); // 1.0: the bolt as drawn before v2
        expect(width(1, 12 * Math.tan(Math.PI / 45))).toBeCloseTo(width(1), 0); // a pellet 4° off: same power, same size
    });

    it('draws a bolt of a drill volley as the drill bolt, any other bolt as the plain one, at the same angle', () => {
        const atlas = fakeAtlas();
        const fr = resolveFrames(atlas);
        const source = (drill: boolean, vx = 0) => {
            const world = populatedWorld();
            for (const s of world.shots) s.active = false;
            Object.assign(world.shots[0], { active: true, kind: 'bullet', x: 300, y: 400, vx, vy: -12, damage: 1, drill });
            const { ctx, rec } = recordingPaint2D();
            drawShots(ctx, view(), fr, world);
            const draw = rec.calls.find(c => c.name === 'drawImage');
            return [Number(draw?.args[1]), Number(draw?.args[2])];
        };
        const at = (id: Parameters<typeof frameOf>[1]) => [frameOf(atlas, id).sx, frameOf(atlas, id).sy];
        expect(source(false)).toEqual(at(BULLET_IDS[BULLET_CENTER]));
        expect(source(true)).toEqual(at(DRILL_IDS[BULLET_CENTER]));
        expect(source(true, 12 * Math.tan(Math.PI / 6))).toEqual(at(DRILL_IDS[BULLET_CENTER + 3])); // 30° to the right
        expect(at(DRILL_IDS[BULLET_CENTER])).not.toEqual(at(BULLET_IDS[BULLET_CENTER]));
    });
});

describe('beams — strokes along their slope, three passes', () => {
    it('the top end is x + noseY × slope', () => {
        expect(beamTopX({ active: true, x: 300, slope: 0, ttl: 1, width: 8, damage: 1 }, 653)).toBe(300);
        expect(beamTopX({ active: true, x: 300, slope: 0.1, ttl: 1, width: 8, damage: 1 }, 653)).toBeCloseTo(365.3);
        expect(beamTopX({ active: true, x: 300, slope: -Math.tan(Math.PI / 45), ttl: 1, width: 8, damage: 1 }, 600))
            .toBeCloseTo(300 - 600 * Math.tan(Math.PI / 45));
    });

    it('draws every beam in each pass from the nose to the top, lineWidth = width × the pass share', () => {
        const world = quietWorld();
        world.beams[0] = { active: true, x: 270, slope: -0.07, ttl: 4, width: 12, damage: 1 };
        world.beams[1] = { active: true, x: 270, slope: 0.07, ttl: 4, width: 12, damage: 1 };
        world.frame = 0;
        const { ctx, rec } = recordingPaint2D();
        drawBeams(ctx, world);
        const noseY = world.ship.y + SHIP_NOSE_Y;
        expect(rec.calls.filter(c => c.name === 'beginPath')).toHaveLength(3);
        expect(rec.calls.filter(c => c.name === 'stroke')).toHaveLength(3);
        expect(rec.calls.filter(c => c.name === 'moveTo').map(c => c.args)).toEqual(Array.from({ length: 3 }, () => [
            [270, noseY], [270, noseY],
        ]).flat());
        expect(rec.calls.filter(c => c.name === 'lineTo').map(c => c.args)).toEqual(Array.from({ length: 3 }, () => [
            [270 - noseY * 0.07, 0], [270 + noseY * 0.07, 0],
        ]).flat());
        expect(rec.sets.filter(s => s.name === 'lineWidth').map(s => s.value)).toEqual([24, 12, 12 * 0.42]);
        expect(rec.sets.filter(s => s.name === 'globalAlpha').at(-1)?.value).toBe(1);
    });
});
