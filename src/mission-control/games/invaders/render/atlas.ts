// ============================================================
// Microbe Patrol — sprite atlas
// Every sprite's SVG is decoded once (`new Image()`, a data: URL; the
// production CSP allows img-src data:) and rasterised ONCE into one
// packed offscreen canvas at size x scale. Per frame the renderer
// only drawImage()s a source rectangle out of it. The hit-flash and
// iced variants are baked here too (source-atop white / ice, once at
// load), so nothing per frame needs a filter or a composite mode.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { ENEMY_TIERS } from '../types';
import {
    ALL_SPRITE_IDS, ARROW_SPRITES, BOMB_SPRITE, BUBBLE_SPRITES, BULLET_BAKE_SCALE, BULLET_CENTER, BULLET_IDS,
    BULLET_STEP_DEG, CARRIER_RING_SPRITE, CHEVRON_SPRITE, DRILL_IDS, DROP_SPRITE, ENEMY_FLASH_SPRITE, ENEMY_ICED_SPRITE,
    ENEMY_SPRITE, HOOK_DOT_SPRITE, LIFE_SPRITE, MISSILE_IDS, MISSILE_STEP_DEG, PATH_DOT_SPRITE, PICKUP_ART_IDS,
    POP_BIG_IDS, POP_SMALL_IDS, SHIP_IDS, SHIP_TILT_DEG, type SpriteId,
} from './spriteIds';
import { art, box, boundsSize, combineArt, pixelSize, rotateArt, svgDataUrl, svgDocument, type SpriteArt } from './spriteSvg';
import { ENEMY_ART } from './spritesEnemies';
import { BULLET, DRILL, FLAME_FRAMES, LIFE_ICON, MISSILE, SHIP_HULL } from './spritesPlayer';
import { BOMB, BUBBLE_1, BUBBLE_2, CARRIER_RING, DROP, PICKUP_ART } from './spritesItems';
import { ARROW_RIGHT, CHEVRON, HOOK_DOT, PATH_DOT, POP_BIG_FRAMES, POP_SMALL_FRAMES } from './spritesFx';
import { FLASH_STRENGTH, ICE_STRENGTH, PALETTE } from './palette';
import { createCanvasSurface, type SurfaceFactory } from './surface';

/** The slice of a 2D context the one-time atlas paint uses. */
export type AtlasPaint = Pick<CanvasRenderingContext2D,
    'drawImage' | 'fillRect' | 'fillStyle' | 'globalAlpha' | 'globalCompositeOperation'>;

export interface AtlasFrame {
    /** Source rectangle in the atlas image, canvas px. */
    readonly sx: number;
    readonly sy: number;
    readonly sw: number;
    readonly sh: number;
    /** The art's top-left relative to the entity position, and its size: world px. */
    readonly ox: number;
    readonly oy: number;
    readonly w: number;
    readonly h: number;
}

export interface Atlas {
    readonly image: CanvasImageSource;
    /** Canvas px per world px the sprites were rasterised at. */
    readonly scale: number;
    readonly frames: ReadonlyMap<SpriteId, AtlasFrame>;
}

/** Empty px around every sprite, so smoothing never samples a neighbour. */
const PAD = 2;
const MIN_ATLAS_WIDTH = 2048;
const FLASH_IDS: ReadonlySet<SpriteId> = new Set(ENEMY_TIERS.map(t => ENEMY_FLASH_SPRITE[t]));
const ICED_IDS: ReadonlySet<SpriteId> = new Set(ENEMY_TIERS.map(t => ENEMY_ICED_SPRITE[t]));

/** `a` drawn `k` times as big about its origin, in a box rounded outward to whole units (float noise shaved). */
function scaledArt(a: SpriteArt, k: number): SpriteArt {
    const b = a.bounds;
    const lo = (v: number) => Math.floor(v * k + 1e-9);
    const hi = (v: number) => Math.ceil(v * k - 1e-9);
    return art(box(lo(b.minX), lo(b.minY), hi(b.maxX), hi(b.maxY)), `<g transform="scale(${k})">${a.body}</g>`, a.defs);
}

/** The art for every SpriteId. Variants (turned bolts, banked ship, flame frames, tints) are derived, not drawn twice. */
export function spriteCatalog(): ReadonlyMap<SpriteId, SpriteArt> {
    const m = new Map<SpriteId, SpriteArt>();
    for (const tier of ENEMY_TIERS) {
        m.set(ENEMY_SPRITE[tier], ENEMY_ART[tier]);
        m.set(ENEMY_FLASH_SPRITE[tier], ENEMY_ART[tier]);
        m.set(ENEMY_ICED_SPRITE[tier], ENEMY_ART[tier]);
    }
    m.set(CARRIER_RING_SPRITE, CARRIER_RING);
    m.set(BUBBLE_SPRITES[0], BUBBLE_1);
    m.set(BUBBLE_SPRITES[1], BUBBLE_2);
    const bolt = scaledArt(BULLET, BULLET_BAKE_SCALE);
    BULLET_IDS.forEach((id, i) => m.set(id, rotateArt(bolt, (i - BULLET_CENTER) * BULLET_STEP_DEG)));
    const drill = scaledArt(DRILL, BULLET_BAKE_SCALE);
    DRILL_IDS.forEach((id, i) => m.set(id, rotateArt(drill, (i - BULLET_CENTER) * BULLET_STEP_DEG)));
    MISSILE_IDS.forEach((id, i) => m.set(id, rotateArt(MISSILE, i * MISSILE_STEP_DEG)));
    const tilt = [-SHIP_TILT_DEG, 0, SHIP_TILT_DEG];
    SHIP_IDS.forEach((frames, heading) => frames.forEach((id, f) =>
        m.set(id, rotateArt(combineArt(FLAME_FRAMES[f], SHIP_HULL), tilt[heading]))));
    for (const id of PICKUP_ART_IDS) m.set(id, PICKUP_ART[id]);
    POP_SMALL_IDS.forEach((id, i) => m.set(id, POP_SMALL_FRAMES[i]));
    POP_BIG_IDS.forEach((id, i) => m.set(id, POP_BIG_FRAMES[i]));
    m.set(BOMB_SPRITE, BOMB);
    m.set(DROP_SPRITE, DROP);
    m.set(LIFE_SPRITE, LIFE_ICON);
    m.set(PATH_DOT_SPRITE, PATH_DOT);
    m.set(HOOK_DOT_SPRITE, HOOK_DOT);
    m.set(CHEVRON_SPRITE, CHEVRON);
    m.set(ARROW_SPRITES[0], rotateArt(ARROW_RIGHT, 180));
    m.set(ARROW_SPRITES[1], ARROW_RIGHT);
    return m;
}

/**
 * Atlas scale for a canvas showing `pxPerWorldPx` canvas px per world px: rounded UP to
 * a half step (sprites are only ever drawn at or below their raster size), 1 to 4.
 */
export function atlasScaleFor(pxPerWorldPx: number): number {
    if (!Number.isFinite(pxPerWorldPx)) return 1;
    return Math.min(4, Math.max(1, Math.ceil(pxPerWorldPx * 2 - 1e-9) / 2));
}

export interface Packed {
    readonly x: readonly number[];
    readonly y: readonly number[];
    readonly width: number;
    readonly height: number;
}

/** Shelf packing, tallest first: rows left to right, a new row when the next one would pass maxWidth. */
export function packShelves(sizes: ReadonlyArray<{ w: number; h: number }>, maxWidth: number, pad: number): Packed {
    const order = sizes.map((_, i) => i).sort((a, b) => sizes[b].h - sizes[a].h || a - b);
    const x = sizes.map(() => 0);
    const y = sizes.map(() => 0);
    let cx = pad;
    let cy = pad;
    let rowH = 0;
    let width = 0;
    for (const i of order) {
        const { w, h } = sizes[i];
        if (w + 2 * pad > maxWidth) throw new Error(`Microbe Patrol atlas: a ${w} px sprite cannot fit ${maxWidth} px`);
        if (cx + w + pad > maxWidth) {
            cx = pad;
            cy += rowH + pad;
            rowH = 0;
        }
        x[i] = cx;
        y[i] = cy;
        cx += w + pad;
        rowH = Math.max(rowH, h);
        width = Math.max(width, cx);
    }
    return { x, y, width, height: cy + rowH + pad };
}

export interface AtlasPlan {
    readonly scale: number;
    readonly width: number;
    readonly height: number;
    readonly entries: ReadonlyArray<{ readonly id: SpriteId; readonly art: SpriteArt; readonly frame: AtlasFrame }>;
}

/** Where every sprite goes in the atlas at `scale`. Pure: no browser needed. */
export function planAtlas(scale: number): AtlasPlan {
    const catalog = spriteCatalog();
    const arts = ALL_SPRITE_IDS.map(id => {
        const a = catalog.get(id);
        if (!a) throw new Error(`Microbe Patrol atlas: no art for sprite "${id}"`);
        return a;
    });
    const sizes = arts.map(a => pixelSize(a.bounds, scale));
    const maxWidth = Math.max(MIN_ATLAS_WIDTH, ...sizes.map(s => s.w + 2 * PAD));
    const packed = packShelves(sizes, maxWidth, PAD);
    const entries = ALL_SPRITE_IDS.map((id, i) => {
        const { w, h } = boundsSize(arts[i].bounds);
        const frame: AtlasFrame = {
            sx: packed.x[i], sy: packed.y[i], sw: sizes[i].w, sh: sizes[i].h,
            ox: arts[i].bounds.minX, oy: arts[i].bounds.minY, w, h,
        };
        return { id, art: arts[i], frame };
    });
    return { scale, width: packed.width, height: packed.height, entries };
}

/** Rasterise the decoded sprites (same order as plan.entries) into the atlas, then bake the hit flash and the ice. */
export function paintAtlas(ctx: AtlasPaint, plan: AtlasPlan, images: readonly CanvasImageSource[]): void {
    plan.entries.forEach(({ frame }, i) => ctx.drawImage(images[i], frame.sx, frame.sy, frame.sw, frame.sh));
    bakeFlash(ctx, plan);
    bakeIce(ctx, plan);
}

/** Once, at load: tint each flash frame white where the sprite is opaque (source-atop keeps its silhouette). */
function bakeFlash(ctx: AtlasPaint, plan: AtlasPlan): void {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = FLASH_STRENGTH;
    ctx.fillStyle = PALETTE.flash;
    for (const { id, frame } of plan.entries) {
        if (FLASH_IDS.has(id)) ctx.fillRect(frame.sx, frame.sy, frame.sw, frame.sh);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
}

/** Once, at load: tint each iced frame ice-blue where the sprite is opaque, as the flash is baked. */
function bakeIce(ctx: AtlasPaint, plan: AtlasPlan): void {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = ICE_STRENGTH;
    ctx.fillStyle = PALETTE.ice;
    for (const { id, frame } of plan.entries) {
        if (ICED_IDS.has(id)) ctx.fillRect(frame.sx, frame.sy, frame.sw, frame.sh);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
}

/** Decode one SVG data URL into an image the atlas can draw. */
export function loadSvgImage(url: string): Promise<HTMLImageElement> {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    return img.decode().then(() => img);
}

export interface AtlasDeps {
    loadImage(url: string): Promise<CanvasImageSource>;
    makeSurface: SurfaceFactory<AtlasPaint>;
}

export const BROWSER_ATLAS_DEPS: AtlasDeps = { loadImage: loadSvgImage, makeSurface: createCanvasSurface };

/** Decode every sprite and rasterise them once at `scale` (see atlasScaleFor). */
export async function loadAtlas(scale: number, deps: AtlasDeps = BROWSER_ATLAS_DEPS): Promise<Atlas> {
    const plan = planAtlas(scale);
    const images = await Promise.all(plan.entries.map(({ art, frame }) =>
        deps.loadImage(svgDataUrl(svgDocument(art, frame.sw, frame.sh)))));
    const surface = deps.makeSurface(plan.width, plan.height);
    paintAtlas(surface.ctx, plan, images);
    return { image: surface.canvas, scale, frames: new Map(plan.entries.map(({ id, frame }) => [id, frame])) };
}

/** The frame of `id`; throws if the atlas lacks it (catalogue drift is a bug, not a blank sprite). */
export function frameOf(atlas: Atlas, id: SpriteId): AtlasFrame {
    const frame = atlas.frames.get(id);
    if (!frame) throw new Error(`Microbe Patrol atlas has no sprite "${id}"`);
    return frame;
}
