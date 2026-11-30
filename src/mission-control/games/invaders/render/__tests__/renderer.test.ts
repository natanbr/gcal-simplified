// Microbe Patrol — render(world) against a recording context: what it touches, how often, and what it hands over.
import { describe, expect, it } from 'vitest';
import { POP_FRAMES as POP_LIFETIME } from '../../config';
import type { World } from '../../types';
import { frameOf, type Atlas } from '../atlas';
import { PALETTE } from '../palette';
import { BULLET_CENTER, BULLET_IDS, MISSILE_IDS, POP_ART_FRAMES, POP_SMALL_IDS, type SpriteId } from '../spriteIds';
import { filledSegments } from '../drawEnemies';
import { bulletIndex, missileIndex, SHIP_NOSE_Y } from '../drawEntities';
import { createRendererFor, type CanvasTarget } from '../renderer';
import type { Paint2D } from '../view';
import {
    ACTIVE, BACKGROUND_DRAWS, fakeAtlas, fakeBackground, populatedWorld, recordingPaint2D, type Call, type Recorder,
} from './mockCanvas';

/** Everything Paint2D allows; the Proxy records any other name the renderer reaches for. */
const ALLOWED: ReadonlySet<string> = new Set<keyof Paint2D>([
    'setTransform', 'drawImage', 'fillRect', 'beginPath', 'moveTo', 'lineTo', 'stroke',
    'fillStyle', 'strokeStyle', 'lineWidth', 'globalAlpha',
]);

function setup(width = 600, height = 800) {
    const atlas = fakeAtlas();
    const bg = fakeBackground();
    const { ctx, rec } = recordingPaint2D();
    const target: CanvasTarget = { width, height };
    const renderer = createRendererFor(ctx, target, atlas, bg);
    return { atlas, bg, rec, target, renderer };
}

/** Render `world` (after `mutate`) on a fresh 600x800 setup. */
function renderOnce(mutate: (w: World) => void = () => undefined) {
    const s = setup();
    const world = populatedWorld();
    mutate(world);
    s.renderer.render(world);
    return { ...s, world };
}

const named = (rec: Recorder, name: string): Call[] => rec.calls.filter(c => c.name === name);
const spriteDraws = (rec: Recorder, atlas: Atlas): Call[] => named(rec, 'drawImage').filter(c => c.args[0] === atlas.image);
/** Which atlas frames were drawn, as 'sx,sy' source corners. */
const sources = (rec: Recorder, atlas: Atlas): string[] => spriteDraws(rec, atlas).map(c => `${c.args[1]},${c.args[2]}`);
const source = (atlas: Atlas, id: SpriteId): string => `${frameOf(atlas, id).sx},${frameOf(atlas, id).sy}`;

describe('render(world) — context discipline', () => {
    it('touches only the allowed context members', () => {
        const { rec } = renderOnce();
        expect([...rec.touched].filter(name => !ALLOWED.has(name))).toEqual([]);
    });

    it('sets the transform exactly once per frame, first, to the world scale', () => {
        const { rec, renderer } = setup(900, 1200);
        renderer.render(populatedWorld());
        renderer.render(populatedWorld());
        const transforms = named(rec, 'setTransform');
        expect(transforms).toHaveLength(2);
        expect(transforms[0].args).toEqual([1.5, 0, 0, 1.5, 0, 0]);
        expect(rec.calls[0].name).toBe('setTransform');
    });

    it('issues one drawImage per active entity, plus the 7 background draws', () => {
        const { atlas, rec } = renderOnce();
        const sprites = ACTIVE.pickups + ACTIVE.enemies + ACTIVE.shots + ACTIVE.bombs + ACTIVE.pops + ACTIVE.ship;
        expect(spriteDraws(rec, atlas)).toHaveLength(sprites);
        expect(named(rec, 'drawImage')).toHaveLength(sprites + BACKGROUND_DRAWS);
    });

    it('draws nothing for an empty world but the background and the ship', () => {
        const { atlas, rec } = renderOnce(world => {
            for (const pool of [world.enemies, world.shots, world.bombs, world.pickups, world.beams, world.arcs, world.pops]) {
                for (const item of pool) item.active = false;
            }
        });
        expect(spriteDraws(rec, atlas)).toHaveLength(1);
        expect(named(rec, 'fillRect')).toEqual([]);
        expect(named(rec, 'lineTo')).toEqual([]);
    });

    it('lands every sprite on whole canvas pixels', () => {
        const { atlas, rec, renderer } = setup(810, 1080); // 1.35 canvas px per world px
        const world = populatedWorld();
        world.ship.x = 270.37;
        renderer.render(world);
        for (const c of spriteDraws(rec, atlas)) {
            for (const v of c.args.slice(5)) expect(Math.abs(Number(v) * 1.35 - Math.round(Number(v) * 1.35))).toBeLessThan(1e-6);
        }
    });
});

describe('render(world) — never allocates', () => {
    it('hands the context no object but the atlas and tile images, and only palette colours, over 300 frames', () => {
        const { atlas, bg, rec, renderer } = setup(900, 1200);
        const world: World = populatedWorld();
        const perFrame: number[] = [];
        for (let i = 0; i < 300; i++) {
            const before = rec.calls.length;
            world.frame += 1;
            world.scroll += 1.7;
            world.ship.x = 200 + (i % 50);
            world.enemies[0].hitFlash = i % 3;
            renderer.render(world);
            perFrame.push(rec.calls.length - before);
        }
        const known = new Set<unknown>([atlas.image, bg.base.image, ...bg.layers.map(l => l.image)]);
        const handed = [...rec.calls.flatMap(c => c.args), ...rec.sets.map(s => s.value)];
        const objects = handed.filter(v => (typeof v === 'object' && v !== null) || typeof v === 'function');
        expect(objects.length).toBeGreaterThan(0);
        expect(objects.filter(o => !known.has(o))).toEqual([]);
        const colours = new Set(rec.sets.filter(s => s.name === 'fillStyle' || s.name === 'strokeStyle').map(s => s.value));
        const palette = new Set<unknown>(Object.values(PALETTE));
        expect([...colours].filter(c => !palette.has(c))).toEqual([]);
        // The same work every frame for the same entity counts: nothing accumulates.
        expect(new Set(perFrame).size).toBe(1);
    });
});

describe('render(world) — what is drawn', () => {
    it('draws the white-tinted atlas variant while an enemy flashes', () => {
        const { atlas, rec } = renderOnce(world => { world.enemies[3].hitFlash = 2; }); // one of the two tier B
        const drawn = sources(rec, atlas);
        expect(drawn.filter(s => s === source(atlas, 'enemy-b-flash'))).toHaveLength(1);
        expect(drawn.filter(s => s === source(atlas, 'enemy-b'))).toHaveLength(1);
    });

    it('fills tier C health bars from hp / maxHp: track, lit and unlit passes', () => {
        expect([0, 1, 2, 3].map(hp => filledSegments(hp, 3))).toEqual([0, 1, 2, 3]);
        expect(filledSegments(5, 10)).toBe(2);
        expect(filledSegments(9, 3)).toBe(3);
        expect(filledSegments(-1, 3)).toBe(0);
        expect(filledSegments(1, 0)).toBe(0);
        const { rec } = renderOnce(world => {
            world.beams[0].active = false;
            world.enemies[0].hp = 2; // 2 lit + 1 unlit; the other tier C is full (3 lit)
        });
        const rectsAfter = (colour: string): number => {
            const start = rec.log.indexOf(`fillStyle=${colour}`);
            const end = rec.log.findIndex((e, i) => i > start && e.startsWith('fillStyle='));
            return rec.log.slice(start, end < 0 ? undefined : end).filter(e => e === 'fillRect').length;
        };
        expect(rectsAfter(PALETTE.ink)).toBe(ACTIVE.tierC);
        expect(rectsAfter(PALETTE.hpFull)).toBe(5);
        expect(rectsAfter(PALETTE.hpEmpty)).toBe(1);
        expect(named(rec, 'fillRect')).toHaveLength(ACTIVE.tierC * 4);
    });

    it('draws a beam as three strokes from the ship nose to the top of the field, and no fillRect', () => {
        const { rec, world } = renderOnce(w => {
            for (const e of w.enemies) e.active = e.tier !== 'C';
            for (const a of w.arcs) a.active = false;
        });
        expect(named(rec, 'fillRect')).toEqual([]);
        expect(named(rec, 'stroke')).toHaveLength(3);
        const noseY = world.ship.y + SHIP_NOSE_Y;
        expect(named(rec, 'moveTo').map(c => c.args)).toEqual([[270, noseY], [270, noseY], [270, noseY]]);
        expect(named(rec, 'lineTo').map(c => c.args)).toEqual([[270, 0], [270, 0], [270, 0]]);
        expect(rec.sets.filter(s => s.name === 'strokeStyle').map(s => s.value))
            .toEqual([PALETTE.beamBody, PALETTE.beamBody, PALETTE.beamCore]);
        expect(rec.sets.filter(s => s.name === 'globalAlpha').at(-1)?.value).toBe(1);
    });

    it('draws arcs as two batched strokes with a frame-driven, deterministic jitter', () => {
        const noBeams = (w: World) => { for (const b of w.beams) b.active = false; }; // beams are strokes too
        const first = renderOnce(noBeams);
        expect(named(first.rec, 'stroke')).toHaveLength(2);
        expect(named(first.rec, 'moveTo')).toHaveLength(2 * ACTIVE.arcs);
        expect(named(first.rec, 'lineTo')).toHaveLength(2 * ACTIVE.arcs * 6);
        const points = (r: Recorder) => named(r, 'lineTo').map(c => c.args.join(','));
        expect(points(renderOnce(noBeams).rec)).toEqual(points(first.rec));
        expect(points(renderOnce(w => { noBeams(w); w.frame += 2; }).rec)).not.toEqual(points(first.rec));
    });

    it('picks the pop frame by age and size, and skips a pop past its life', () => {
        const { atlas, rec } = renderOnce();
        const drawn = sources(rec, atlas);
        expect(drawn).toContain(source(atlas, 'pop-small-0')); // age 0
        expect(drawn).toContain(source(atlas, 'pop-big-1')); // age 9 of a 24-frame life: 9 * 5 / 24 = frame 1
        // The age-999 small pop draws no frame at all.
        const smallPops = POP_SMALL_IDS.map(id => source(atlas, id));
        expect(drawn.filter(s => smallPops.includes(s))).toHaveLength(1);
    });

    it('spreads the pop frames over the whole simulated life (config POP_FRAMES), in order, then draws none', () => {
        const shown = (age: number): number => {
            const { atlas, rec } = renderOnce(w => {
                for (const p of w.pops) p.active = false;
                Object.assign(w.pops[0], { active: true, size: 1, age });
            });
            const ids = POP_SMALL_IDS.map(id => source(atlas, id));
            const drawn = sources(rec, atlas).filter(s => ids.includes(s));
            expect(drawn.length).toBeLessThanOrEqual(1);
            return drawn.length === 0 ? -1 : ids.indexOf(drawn[0]);
        };
        const frames = Array.from({ length: POP_LIFETIME + 1 }, (_, age) => shown(age));
        const life = frames.slice(0, POP_LIFETIME);
        expect(life[0]).toBe(0);
        expect(life[POP_LIFETIME - 1]).toBe(POP_ART_FRAMES - 1);
        expect(new Set(life).size).toBe(POP_ART_FRAMES); // every drawn frame shows, none skipped
        expect(life.every((f, i) => i === 0 || f >= life[i - 1])).toBe(true);
        expect(frames[POP_LIFETIME]).toBe(-1);
    });

    it('blinks the ship while invulnerable (4 frames off, 4 on)', () => {
        const base = renderOnce();
        const all = spriteDraws(base.rec, base.atlas).length;
        const at = (invulnerable: number) => {
            const r = renderOnce(w => { w.ship.invulnerable = invulnerable; });
            return spriteDraws(r.rec, r.atlas).length;
        };
        expect(at(4)).toBe(all - 1);
        expect(at(7)).toBe(all - 1);
        expect(at(8)).toBe(all);
        expect(at(0)).toBe(all);
    });

    it('banks the ship by heading and flickers its flame every 8 frames', () => {
        const ship = (heading: -1 | 0 | 1, frame: number) => {
            const r = renderOnce(w => { w.ship.heading = heading; w.frame = frame; });
            return sources(r.rec, r.atlas);
        };
        const atlas = fakeAtlas();
        expect(ship(1, 0)).toContain(source(atlas, 'ship-right-0'));
        expect(ship(1, 8)).toContain(source(atlas, 'ship-right-1'));
        expect(ship(-1, 0)).toContain(source(atlas, 'ship-left-0'));
        expect(ship(0, 15)).toContain(source(atlas, 'ship-1'));
    });

    it('maps a velocity to the nearest pre-turned bolt and missile', () => {
        expect(bulletIndex(0, -9)).toBe(BULLET_CENTER);
        expect(bulletIndex(9 * Math.tan(Math.PI / 18), -9)).toBe(BULLET_CENTER + 1); // 10° right
        expect(bulletIndex(-100, -1)).toBe(0); // clamped
        expect(bulletIndex(100, -1)).toBe(BULLET_IDS.length - 1);
        expect(bulletIndex(Number.NaN, -9)).toBe(BULLET_CENTER);
        expect(missileIndex(0, -5)).toBe(0);
        expect(missileIndex(5, 0)).toBe(4); // 90° clockwise
        expect(missileIndex(0, 5)).toBe(8);
        expect(missileIndex(-5, 0)).toBe(12);
        expect(missileIndex(-1, -1)).toBe(14);
        expect(missileIndex(Number.NaN, 1)).toBe(0);
        expect(MISSILE_IDS).toHaveLength(16);
    });
});

describe('resize and dispose', () => {
    it('sizes the backing store in device px and letterboxes a canvas that is not 3:4', () => {
        const { rec, target, renderer } = setup();
        renderer.resize(500, 400, 2); // 1000 x 800 px: k = 1, 200 px bars left and right
        expect([target.width, target.height]).toEqual([1000, 800]);
        const world = populatedWorld();
        for (const pool of [world.enemies, world.beams]) for (const item of pool) item.active = false;
        renderer.render(world);
        expect(named(rec, 'setTransform')[0].args).toEqual([1, 0, 0, 1, 200, 0]);
        const bars = named(rec, 'fillRect');
        expect(bars).toHaveLength(2);
        expect(bars[0].args[0]).toBeLessThanOrEqual(-200);
        expect(bars[1].args[0]).toBe(600);
        expect(rec.sets.filter(s => s.name === 'fillStyle').at(-1)?.value).toBe(PALETTE.letterbox);
    });

    it('does not rewrite an unchanged size (that would clear the canvas)', () => {
        let writes = 0;
        const size = { w: 600, h: 800 };
        const target: CanvasTarget = {
            get width() { return size.w; },
            set width(v) { writes += 1; size.w = v; },
            get height() { return size.h; },
            set height(v) { writes += 1; size.h = v; },
        };
        const renderer = createRendererFor(recordingPaint2D().ctx, target, fakeAtlas(), fakeBackground());
        renderer.resize(300, 400, 2);
        expect(writes).toBe(0);
        renderer.resize(301, 400, 2);
        expect(writes).toBe(1);
    });

    it('draws nothing after dispose', () => {
        const { rec, renderer } = setup();
        renderer.dispose();
        renderer.render(populatedWorld());
        renderer.resize(100, 100, 1);
        expect(rec.calls).toEqual([]);
    });
});
