// ============================================================
// Microbe Patrol — the blood-vessel background
// Source: bg-vessel, bg-far, bg-mid, bg-near and the bg-rbc-* cells in
// docs/tasks/space-invaders/mockups/theme-microbe-patrol.svg, same
// positions, colours and opacities. Painted ONCE into four offscreen
// canvases: a static vessel gradient and three 600x800 tiles that wrap
// vertically (every shape is also painted one tile up and down, so a
// shape crossing the seam continues on the other side). Per frame:
// drawImage only, two per tile at offsets that grow with world.scroll
// at three speeds, so the content moves DOWN and the ship reads as
// flying forward.
// A canvas draw palette (CLAUDE.md → Styling): ctx.fillStyle cannot
// resolve var(--mc-*), so the constants below are this surface's tokens.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { WORLD_H, WORLD_W } from '../types';
import { createCanvasSurface, type SurfaceFactory } from './surface';
import { snap, type Paint2D, type View } from './view';

/** The slice of a 2D context the one-time background paint uses. */
export type BgPaint = Pick<CanvasRenderingContext2D,
    'setTransform' | 'fillStyle' | 'globalAlpha' | 'globalCompositeOperation' | 'fillRect' | 'beginPath'
    | 'arc' | 'ellipse' | 'moveTo' | 'quadraticCurveTo' | 'closePath' | 'fill' | 'createLinearGradient'>;

export interface BgLayer {
    readonly image: CanvasImageSource;
    /** Source size in canvas px. */
    readonly sw: number;
    readonly sh: number;
    /** Tile px moved per world px of scroll (parallax). */
    readonly speed: number;
}

export interface Background {
    readonly base: BgLayer;
    /** Back to front: far specks, mid cells, near walls. */
    readonly layers: readonly BgLayer[];
}

/** Parallax: far moves slowest. Near moves at the scroll rate. */
export const LAYER_SPEEDS = { far: 0.25, mid: 0.55, near: 1 } as const;

const VESSEL_TOP = '#2A0F35';
const VESSEL_BOTTOM = '#0D3945';
const SPECK_PINK = '#F3D3E6';
const SPECK_TEAL = '#8FE9E0';
const CELL = '#E8626F';
const CELL_SHADE = '#C94A6A';
const WALL_WINE = '#7A2A5E';
const WALL_TEAL = '#1F7A86';
const FLOW = '#BFF5EE';

const TAU = Math.PI * 2;
/** Each shape is painted at these vertical shifts, which makes the tile wrap. */
const WRAP = [-WORLD_H, 0, WORLD_H];

/** bg-far specks: cx, cy, r triplets. */
const FAR_PINK = [
    24, 96, 1.4, 66, 208, 1.2, 104, 68, 1.6, 151, 262, 1.2, 190, 114, 1.5, 238, 350, 1.3, 268, 98, 1.2,
    318, 172, 1.6, 352, 66, 1.3, 402, 256, 1.2, 446, 98, 1.5, 494, 196, 1.3, 538, 56, 1.2, 572, 244, 1.6,
    580, 132, 1.2, 40, 402, 1.4, 92, 462, 1.2, 146, 396, 1.5, 206, 498, 1.3, 262, 430, 1.2, 330, 404, 1.6,
];
const FAR_TEAL = [
    376, 468, 1.4, 426, 520, 1.2, 488, 420, 1.5, 556, 468, 1.3, 588, 548, 1.2, 34, 578, 1.6, 118, 610, 1.2,
    176, 664, 1.4, 236, 590, 1.3, 300, 640, 1.2, 364, 610, 1.6, 420, 700, 1.3, 520, 640, 1.2, 566, 700, 1.5,
    60, 690, 1.3, 140, 760, 1.2, 212, 740, 1.6, 332, 770, 1.3, 452, 774, 1.2, 578, 780, 1.4, 20, 760, 1.3,
];
/** bg-far faint flow streaks: x, y, height triplets (width 1.4). */
const FAR_STREAKS = [
    48, 150, 46, 130, 330, 38, 214, 70, 34, 262, 440, 50, 350, 250, 40, 410, 120, 36, 520, 300, 44,
    560, 420, 38, 90, 520, 42, 180, 610, 48, 330, 690, 40, 450, 610, 44, 545, 590, 36, 25, 700, 40,
];

type CellKind = 'face' | 'tilt' | 'edge';
interface Cell { kind: CellKind; x: number; y: number; turn: number; scale: number; alpha: number }

/** bg-mid: the drifting red blood cells. */
const MID_CELLS: readonly Cell[] = [
    { kind: 'face', x: 48, y: 150, turn: 0, scale: 0.75, alpha: 0.5 },
    { kind: 'tilt', x: 556, y: 150, turn: 30, scale: 0.9, alpha: 0.5 },
    { kind: 'edge', x: 30, y: 300, turn: -25, scale: 0.9, alpha: 0.5 },
    { kind: 'face', x: 575, y: 285, turn: 0, scale: 0.6, alpha: 0.42 },
    { kind: 'edge', x: 545, y: 400, turn: 50, scale: 0.8, alpha: 0.5 },
    { kind: 'tilt', x: 252, y: 468, turn: 12, scale: 0.6, alpha: 0.4 },
    { kind: 'tilt', x: 150, y: 612, turn: -15, scale: 0.9, alpha: 0.5 },
    { kind: 'tilt', x: 400, y: 715, turn: 20, scale: 0.8, alpha: 0.5 },
    { kind: 'face', x: 110, y: 722, turn: 0, scale: 1, alpha: 0.45 },
    { kind: 'edge', x: 540, y: 760, turn: -10, scale: 0.8, alpha: 0.42 },
];

/** bg-near: vessel-wall folds and the big pale cell: cx, cy, rx, ry, colour, opacity. */
const NEAR_SHAPES: ReadonlyArray<readonly [number, number, number, number, string, number]> = [
    [-20, 260, 70, 230, WALL_WINE, 0.3],
    [-10, 520, 55, 150, WALL_TEAL, 0.22],
    [625, 420, 80, 260, WALL_TEAL, 0.28],
    [615, 150, 60, 120, WALL_WINE, 0.25],
    [-10, 705, 120, 120, CELL, 0.13],
    [-10, 705, 60, 60, CELL_SHADE, 0.12],
];
/** bg-near flow streaks: x, y, height triplets, two strengths. */
const NEAR_STREAKS_STRONG = [12, 160, 90, 30, 420, 110, 16, 640, 84, 586, 210, 100, 570, 520, 96, 590, 730, 60];
const NEAR_STREAKS_SOFT = [66, 330, 80, 150, 690, 70, 508, 610, 76, 470, 300, 64];

function paintBase(ctx: BgPaint, s: number, pxH: number): void {
    const gradient = ctx.createLinearGradient(0, 0, 0, pxH);
    gradient.addColorStop(0, VESSEL_TOP);
    gradient.addColorStop(1, VESSEL_BOTTOM);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, Math.ceil(2 * s), pxH);
}

function paintSpecks(ctx: BgPaint, s: number, triplets: readonly number[], colour: string, alpha: number): void {
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = colour;
    ctx.beginPath();
    for (const dy of WRAP) {
        for (let i = 0; i < triplets.length; i += 3) {
            ctx.moveTo(triplets[i] + triplets[i + 2], triplets[i + 1] + dy);
            ctx.arc(triplets[i], triplets[i + 1] + dy, triplets[i + 2], 0, TAU);
        }
    }
    ctx.fill();
}

function paintStreaks(ctx: BgPaint, s: number, triplets: readonly number[], width: number, colour: string, alpha: number): void {
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = colour;
    for (const dy of WRAP) {
        for (let i = 0; i < triplets.length; i += 3) ctx.fillRect(triplets[i], triplets[i + 1] + dy, width, triplets[i + 2]);
    }
}

function cellOutline(ctx: BgPaint, kind: CellKind): void {
    ctx.beginPath();
    if (kind === 'face') ctx.arc(0, 0, 22, 0, TAU);
    else if (kind === 'tilt') ctx.ellipse(0, 0, 22, 13, 0, 0, TAU);
    else {
        // bg-rbc-edge: a disc seen edge-on, pinched in the middle.
        ctx.moveTo(-22, 0);
        ctx.quadraticCurveTo(-22, -8, -12, -8);
        ctx.quadraticCurveTo(0, -4, 12, -8);
        ctx.quadraticCurveTo(22, -8, 22, 0);
        ctx.quadraticCurveTo(22, 8, 12, 8);
        ctx.quadraticCurveTo(0, 4, -12, 8);
        ctx.quadraticCurveTo(-22, 8, -22, 0);
        ctx.closePath();
    }
}

function cellDimple(ctx: BgPaint, kind: CellKind): void {
    ctx.beginPath();
    if (kind === 'face') ctx.arc(0, 0, 12, 0, TAU);
    else if (kind === 'tilt') ctx.ellipse(0, 0, 11, 5.5, 0, 0, TAU);
    else ctx.ellipse(0, 0, 8, 1.8, 0, 0, TAU);
}

function paintCell(ctx: BgPaint, s: number, c: Cell, dy: number): void {
    const rad = (c.turn * Math.PI) / 180;
    const cos = Math.cos(rad) * c.scale * s;
    const sin = Math.sin(rad) * c.scale * s;
    ctx.setTransform(cos, sin, -sin, cos, c.x * s, (c.y + dy) * s);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = c.alpha;
    ctx.fillStyle = CELL;
    cellOutline(ctx, c.kind);
    ctx.fill();
    // The mockup fades each cell as a group, so the dimple REPLACES the disc colour at the
    // cell's own opacity; source-atop at alpha 1 does exactly that (it keeps the disc's alpha).
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = 1;
    ctx.fillStyle = CELL_SHADE;
    cellDimple(ctx, c.kind);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
}

function paintFar(ctx: BgPaint, s: number): void {
    paintSpecks(ctx, s, FAR_PINK, SPECK_PINK, 0.35);
    paintSpecks(ctx, s, FAR_TEAL, SPECK_TEAL, 0.3);
    paintStreaks(ctx, s, FAR_STREAKS, 1.4, SPECK_PINK, 0.1);
}

function paintMid(ctx: BgPaint, s: number): void {
    for (const dy of WRAP) for (const cell of MID_CELLS) paintCell(ctx, s, cell, dy);
}

function paintNear(ctx: BgPaint, s: number): void {
    ctx.setTransform(s, 0, 0, s, 0, 0);
    for (const dy of WRAP) {
        for (const [cx, cy, rx, ry, colour, alpha] of NEAR_SHAPES) {
            ctx.globalAlpha = alpha;
            ctx.fillStyle = colour;
            ctx.beginPath();
            ctx.ellipse(cx, cy + dy, rx, ry, 0, 0, TAU);
            ctx.fill();
        }
    }
    paintStreaks(ctx, s, NEAR_STREAKS_STRONG, 2.4, FLOW, 0.22);
    paintStreaks(ctx, s, NEAR_STREAKS_SOFT, 2.2, FLOW, 0.14);
}

/** Paint the four background canvases once, at `scale` canvas px per world px. */
export function createBackground(scale: number, makeSurface: SurfaceFactory<BgPaint> = createCanvasSurface): Background {
    const sw = Math.ceil(WORLD_W * scale);
    const sh = Math.ceil(WORLD_H * scale);
    const tile = (speed: number, paint: (ctx: BgPaint, s: number) => void): BgLayer => {
        const surface = makeSurface(sw, sh);
        paint(surface.ctx, scale);
        surface.ctx.globalAlpha = 1;
        return { image: surface.canvas, sw, sh, speed };
    };
    const baseSurface = makeSurface(Math.ceil(2 * scale), sh);
    paintBase(baseSurface.ctx, scale, sh);
    return {
        base: { image: baseSurface.canvas, sw: Math.ceil(2 * scale), sh, speed: 0 },
        layers: [tile(LAYER_SPEEDS.far, paintFar), tile(LAYER_SPEEDS.mid, paintMid), tile(LAYER_SPEEDS.near, paintNear)],
    };
}

/** How far down (0 to WORLD_H) a layer's seam sits after `scroll` world px. Per-frame: arithmetic only. */
export function layerOffset(scroll: number, speed: number): number {
    const d = (scroll * speed) % WORLD_H;
    return d < 0 ? d + WORLD_H : d;
}

/** Per frame: the vessel gradient, then each tile twice, abutting at a seam that moves down as scroll grows. */
export function drawBackground(ctx: Paint2D, bg: Background, scroll: number, view: View): void {
    const base = bg.base;
    ctx.drawImage(base.image, 0, 0, base.sw, base.sh, 0, 0, WORLD_W, WORLD_H);
    for (let i = 0; i < bg.layers.length; i++) {
        const layer = bg.layers[i];
        const seam = snap(view, layerOffset(scroll, layer.speed));
        const top = snap(view, seam - WORLD_H);
        const bottom = snap(view, seam + WORLD_H);
        ctx.drawImage(layer.image, 0, 0, layer.sw, layer.sh, 0, top, WORLD_W, seam - top);
        ctx.drawImage(layer.image, 0, 0, layer.sw, layer.sh, 0, seam, WORLD_W, bottom - seam);
    }
}
