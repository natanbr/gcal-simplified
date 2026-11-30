// Microbe Patrol — sprite sources and the atlas, without a browser canvas.
import { describe, expect, it } from 'vitest';
import {
    atlasScaleFor, frameOf, loadAtlas, packShelves, paintAtlas, planAtlas, spriteCatalog, type AtlasFrame, type AtlasPaint,
} from '../atlas';
import { BULLET_SCALE_MAX } from '../../config';
import { ENEMY_TIERS, WEAPON_IDS, type CapsuleKind } from '../../types';
import { FLASH_STRENGTH, ICE_STRENGTH, PALETTE } from '../palette';
import {
    ALL_SPRITE_IDS, BUBBLE_SPRITES, BULLET_BAKE_SCALE, BULLET_CENTER, BULLET_IDS, CARRIER_RING_SPRITE, ENEMY_FLASH_SPRITE,
    ENEMY_ICED_SPRITE, ENEMY_SPRITE, PICKUP_SPRITE, type SpriteId,
} from '../spriteIds';
import { box, combineArt, art, pixelSize, rotateArt, rotatedBounds, spriteDataUrl, svgDataUrl, svgDocument } from '../spriteSvg';
import { fakeImage, recordingAtlasPaint } from './mockCanvas';

describe('sprite svg helpers', () => {
    it('turns a box about the origin and rounds outward', () => {
        expect(rotatedBounds(box(-7, -15, 7, 21), 0)).toEqual(box(-7, -15, 7, 21));
        expect(rotatedBounds(box(-23, -23, 23, 23), 90)).toEqual(box(-23, -23, 23, 23));
        // A tall bolt turned 90° clockwise lies along x, its tail (y = 21) now on the left.
        expect(rotatedBounds(box(-7, -15, 7, 21), 90)).toEqual(box(-21, -7, 15, 7));
        const turned = rotatedBounds(box(-7, -15, 7, 21), 30);
        expect(turned.minX).toBeLessThanOrEqual(-7);
        expect(turned.maxX).toBeGreaterThanOrEqual(7);
    });

    it('rotates by wrapping the body, and keeps the defs', () => {
        const a = art(box(-1, -2, 1, 2), '<rect/>', '<g id="d"/>');
        expect(rotateArt(a, 0)).toBe(a);
        const r = rotateArt(a, 10);
        expect(r.body).toBe('<g transform="rotate(10)"><rect/></g>');
        expect(r.defs).toBe('<g id="d"/>');
    });

    it('combines arts back to front under one box', () => {
        const c = combineArt(art(box(-10, 34, 8, 91), '<i/>'), art(box(-44, -49, 44, 39), '<b/>', '<d/>'));
        expect(c.body).toBe('<i/><b/>');
        expect(c.defs).toBe('<d/>');
        expect(c.bounds).toEqual(box(-44, -49, 44, 91));
    });

    it('sizes the document to the raster size with the art box as viewBox', () => {
        const a = art(box(-23, -23, 23, 23), '<circle r="21"/>');
        expect(pixelSize(a.bounds, 1.5)).toEqual({ w: 69, h: 69 });
        const svg = svgDocument(a, 69, 69);
        expect(svg).toContain('width="69" height="69"');
        expect(svg).toContain('viewBox="-23 -23 46 46"');
        expect(svg).not.toContain('<defs>');
        expect(svgDataUrl(svg).startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
        // '#' in a colour would end the URL early if it were not encoded.
        expect(svgDataUrl('<svg fill="#21092B"/>')).not.toContain('#');
        expect(decodeURIComponent(spriteDataUrl(a).split(',')[1])).toContain('viewBox="-23 -23 46 46"');
    });
});

describe('sprite catalogue', () => {
    const catalog = spriteCatalog();

    it('has art for every SpriteId and nothing else', () => {
        expect(new Set(ALL_SPRITE_IDS).size).toBe(ALL_SPRITE_IDS.length);
        expect([...catalog.keys()].sort()).toEqual([...ALL_SPRITE_IDS].sort());
        // 6 tiers + 6 flashes + 6 iced, 7 bolts, 7 drill bolts, 16 missiles, 6 ships, 7 capsules, 10 pops, bomb, drop, life,
        // the carrier ring, the 2 bubbles, and the flight cues (path dot, hook dot, chevron, 2 arrows).
        expect(ALL_SPRITE_IDS.length).toBe(82);
    });

    it('every tier has art of its own, with a flash and an iced frame that share it', () => {
        const bodies = ENEMY_TIERS.map(t => catalog.get(ENEMY_SPRITE[t])?.body);
        expect(new Set(bodies).size).toBe(ENEMY_TIERS.length); // E and G no longer wear C's and B's art
        for (const tier of ENEMY_TIERS) {
            const own = catalog.get(ENEMY_SPRITE[tier]);
            expect(own, tier).toBeDefined();
            expect(catalog.get(ENEMY_FLASH_SPRITE[tier]), tier).toBe(own);
            expect(catalog.get(ENEMY_ICED_SPRITE[tier]), tier).toBe(own);
            expect(new Set([ENEMY_SPRITE[tier], ENEMY_FLASH_SPRITE[tier], ENEMY_ICED_SPRITE[tier]]).size).toBe(3);
        }
    });

    it('every capsule kind, the star included, has a badge of its own', () => {
        const kinds: readonly CapsuleKind[] = [...WEAPON_IDS, 'star'];
        const ids = kinds.map(k => PICKUP_SPRITE[k]);
        expect(new Set(ids).size).toBe(7);
        expect(new Set(ids.map(id => catalog.get(id)?.body)).size).toBe(7);
        for (const id of ids) expect(ALL_SPRITE_IDS, id).toContain(id);
    });

    it('the carrier ring and both bubbles are in the atlas, centred on the invader (origin inside the box)', () => {
        for (const id of [CARRIER_RING_SPRITE, ...BUBBLE_SPRITES] as const) {
            const a = catalog.get(id);
            if (!a) throw new Error(id);
            expect(a.bounds.minX, id).toBeLessThan(0);
            expect(a.bounds.maxX, id).toBeGreaterThan(0);
            expect(a.bounds.minX + a.bounds.maxX, id).toBe(0);
            expect(a.bounds.minY + a.bounds.maxY, id).toBe(0);
        }
    });

    it('bakes the bolts at the largest drawn scale, so a big bullet is never drawn above its raster size', () => {
        const straight = catalog.get(BULLET_IDS[BULLET_CENTER]);
        expect(BULLET_BAKE_SCALE).toBe(BULLET_SCALE_MAX);
        // The bolt's box (-7, -15, 7, 21) at 1.6x, rounded outward.
        expect(straight?.bounds).toEqual(box(-12, -24, 12, 34));
    });

    it('every sprite is a well-formed, self-contained SVG document', () => {
        for (const id of ALL_SPRITE_IDS) {
            const a = catalog.get(id);
            if (!a) throw new Error(id);
            const { w, h } = pixelSize(a.bounds, 2);
            const doc = new DOMParser().parseFromString(svgDocument(a, w, h), 'image/svg+xml');
            expect(doc.getElementsByTagName('parsererror').length, `${id} does not parse`).toBe(0);
            expect(doc.documentElement.tagName).toBe('svg');
            const ids = new Set([...doc.querySelectorAll('[id]')].map(el => el.id));
            for (const use of doc.querySelectorAll('use')) {
                const href = use.getAttribute('href') ?? '';
                expect(href.startsWith('#') && ids.has(href.slice(1)), `${id}: <use href="${href}"> has no target in its own document`).toBe(true);
            }
            // Integer boxes keep every frame on whole world px.
            for (const v of [a.bounds.minX, a.bounds.minY, a.bounds.maxX, a.bounds.maxY]) expect(Number.isInteger(v)).toBe(true);
        }
    });

    it('uses the mockup palette, not a filter or gradient (flat shapes only)', () => {
        for (const a of catalog.values()) {
            const svg = svgDocument(a, 10, 10);
            expect(svg).not.toMatch(/<filter|Gradient|feGaussianBlur|<image|<text|url\(/);
        }
        const enemyA = catalog.get('enemy-a')?.body ?? '';
        for (const colour of ['#3FA24E', '#6FD36B', '#A6EC9A', '#21092B']) expect(enemyA).toContain(colour);
    });

});

describe('atlas packing', () => {
    it('places every sprite inside the sheet without overlap, padding kept', () => {
        const sizes = [{ w: 50, h: 40 }, { w: 30, h: 60 }, { w: 80, h: 20 }, { w: 40, h: 40 }, { w: 90, h: 10 }];
        const p = packShelves(sizes, 128, 2);
        const rects = sizes.map((s, i) => ({ x: p.x[i], y: p.y[i], w: s.w, h: s.h }));
        for (const r of rects) {
            expect(r.x).toBeGreaterThanOrEqual(2);
            expect(r.y).toBeGreaterThanOrEqual(2);
            expect(r.x + r.w + 2).toBeLessThanOrEqual(p.width);
            expect(r.y + r.h + 2).toBeLessThanOrEqual(p.height);
            expect(r.x + r.w).toBeLessThanOrEqual(128);
        }
        for (let i = 0; i < rects.length; i++) {
            for (let j = i + 1; j < rects.length; j++) {
                const a = rects[i];
                const b = rects[j];
                const apart = a.x + a.w + 2 <= b.x || b.x + b.w + 2 <= a.x || a.y + a.h + 2 <= b.y || b.y + b.h + 2 <= a.y;
                expect(apart, `sprites ${i} and ${j} touch`).toBe(true);
            }
        }
    });

    it('refuses a sprite wider than the sheet', () => {
        expect(() => packShelves([{ w: 300, h: 10 }], 128, 2)).toThrow(/cannot fit/);
    });

    it('plans frames at the raster scale with the art box as world offset and size', () => {
        const plan = planAtlas(2);
        const ship = plan.entries.find(e => e.id === 'ship-0');
        expect(ship?.frame).toMatchObject({ ox: -44, oy: -49, w: 88, h: 140, sw: 176, sh: 280 });
        for (const { frame } of plan.entries) {
            expect(frame.sx + frame.sw).toBeLessThanOrEqual(plan.width);
            expect(frame.sy + frame.sh).toBeLessThanOrEqual(plan.height);
        }
        expect(plan.entries.map(e => e.id)).toEqual([...ALL_SPRITE_IDS]);
    });

    it('rounds the scale up to a half step, 1 to 4', () => {
        expect(atlasScaleFor(1)).toBe(1);
        expect(atlasScaleFor(1.35)).toBe(1.5);
        expect(atlasScaleFor(1.5)).toBe(1.5);
        expect(atlasScaleFor(2.01)).toBe(2.5);
        expect(atlasScaleFor(0.4)).toBe(1);
        expect(atlasScaleFor(9)).toBe(4);
        expect(atlasScaleFor(Number.NaN)).toBe(1);
    });
});

describe('atlas load and bake', () => {
    it('decodes each sprite once as an SVG data URL and rasterises it once at its frame', async () => {
        const urls: string[] = [];
        const images: HTMLCanvasElement[] = [];
        const { ctx, rec } = recordingAtlasPaint();
        const sheet = fakeImage();
        let sheetSize: [number, number] = [0, 0];
        const atlas = await loadAtlas(1.5, {
            loadImage: async url => { urls.push(url); const img = fakeImage(); images.push(img); return img; },
            makeSurface: (w, h) => { sheetSize = [w, h]; return { canvas: sheet, ctx }; },
        });
        expect(urls).toHaveLength(ALL_SPRITE_IDS.length);
        for (const url of urls) expect(url.startsWith('data:image/svg+xml;charset=utf-8,%3Csvg')).toBe(true);
        expect(atlas.image).toBe(sheet);
        expect(atlas.scale).toBe(1.5);
        const draws = rec.calls.filter(c => c.name === 'drawImage');
        expect(draws).toHaveLength(ALL_SPRITE_IDS.length);
        draws.forEach((d, i) => {
            const frame = frameOf(atlas, ALL_SPRITE_IDS[i]);
            expect(d.args).toEqual([images[i], frame.sx, frame.sy, frame.sw, frame.sh]);
            expect(frame.sx + frame.sw).toBeLessThanOrEqual(sheetSize[0]);
        });
    });

    it('bakes the white flash over the six flash frames and the ice over the six iced frames, then restores the composite mode', () => {
        const plan = planAtlas(1);
        const { ctx, rec } = recordingAtlasPaint();
        paintAtlas(ctx, plan, plan.entries.map(() => fakeImage()));
        const fills = rec.calls.filter(c => c.name === 'fillRect');
        const rectsOf = (ids: readonly SpriteId[]) => plan.entries
            .filter(e => ids.includes(e.id))
            .map(e => [e.frame.sx, e.frame.sy, e.frame.sw, e.frame.sh]);
        const flashIds = ENEMY_TIERS.map(t => ENEMY_FLASH_SPRITE[t]);
        const icedIds = ENEMY_TIERS.map(t => ENEMY_ICED_SPRITE[t]);
        expect(fills.map(c => c.args)).toEqual([...rectsOf(flashIds), ...rectsOf(icedIds)]);
        expect(fills).toHaveLength(12);
        const set = (name: keyof AtlasPaint) => rec.sets.filter(s => s.name === name).map(s => s.value);
        expect(set('globalCompositeOperation')).toEqual(['source-atop', 'source-over', 'source-atop', 'source-over']);
        expect(set('globalAlpha')).toEqual([FLASH_STRENGTH, 1, ICE_STRENGTH, 1]);
        expect(set('fillStyle')).toEqual([PALETTE.flash, PALETTE.ice]);
        // Every sprite is drawn before the tint, so the tint lands on finished pixels.
        const lastDraw = rec.calls.map(c => c.name).lastIndexOf('drawImage');
        const firstFill = rec.calls.map(c => c.name).indexOf('fillRect');
        expect(lastDraw).toBeLessThan(firstFill);
    });

    it('fails loudly on a sprite the atlas does not hold', () => {
        const atlas = { image: fakeImage(), scale: 1, frames: new Map<SpriteId, AtlasFrame>() };
        expect(() => frameOf(atlas, 'ship-0')).toThrow(/no sprite "ship-0"/);
    });
});
