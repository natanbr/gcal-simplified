// ============================================================
// Microbe Patrol — per-frame entity drawing
// Every function here runs once per frame for a pool of the world:
// arithmetic, index loops and Paint2D calls only. Sprites are one
// drawImage out of the atlas each, at a whole-pixel destination;
// beams are strokes along their slope; arcs are lineTo steps. The
// invaders (bubbles, carrier ring, health bars) are drawEnemies.ts.
// No allocation, no save/restore, filters, shadows, compositing or
// gradients (render-boundary.test.ts reads this whole file as per-frame).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { BULLET_SCALE_MAX, BULLET_SCALE_MIN, POP_FRAMES as POP_LIFETIME } from '../config';
import type { Arc, Beam, CapsuleKind, EnemyTier, World } from '../types';
import type { AtlasFrame } from './atlas';
import { PALETTE } from './palette';
import {
    BULLET_BAKE_SCALE, BULLET_CENTER, BULLET_IDS, BULLET_STEP_DEG, MISSILE_IDS, MISSILE_STEP_DEG, POP_ART_FRAMES,
} from './spriteIds';
import { snap, type Paint2D, type View } from './view';

/** The atlas frames the per-frame path indexes, resolved once by the renderer. */
export interface Frames {
    readonly image: CanvasImageSource;
    readonly enemy: Readonly<Record<EnemyTier, AtlasFrame>>;
    readonly enemyFlash: Readonly<Record<EnemyTier, AtlasFrame>>;
    readonly enemyIced: Readonly<Record<EnemyTier, AtlasFrame>>;
    /** [bubble size - 1]: the thin bubble, the thick one. */
    readonly bubble: readonly AtlasFrame[];
    /** The carrier's gold ring. */
    readonly ring: AtlasFrame;
    readonly bullet: readonly AtlasFrame[];
    /** The drill bolt, indexed as `bullet`. */
    readonly drill: readonly AtlasFrame[];
    readonly missile: readonly AtlasFrame[];
    /** [heading + 1][flame frame] */
    readonly ship: readonly (readonly AtlasFrame[])[];
    readonly pickup: Readonly<Record<CapsuleKind, AtlasFrame>>;
    readonly popSmall: readonly AtlasFrame[];
    readonly popBig: readonly AtlasFrame[];
    readonly bomb: AtlasFrame;
    readonly drop: AtlasFrame;
    /** The flight cues (drawPaths.ts); `arrow` [0] points left, [1] right. */
    readonly pathDot: AtlasFrame;
    readonly hookDot: AtlasFrame;
    readonly chevron: AtlasFrame;
    readonly arrow: readonly AtlasFrame[];
}

/** The ship's cannon tip, relative to its centre: where a laser beam starts. */
export const SHIP_NOSE_Y = -47;
/** Drawn bullet scale per point of damage, from BULLET_SCALE_MIN at damage 0 (design-v2-weapons.md section 8). */
const SCALE_PER_DAMAGE = 0.2;
const ARC_SEGMENTS = 6;
const RAD_TO_DEG = 180 / Math.PI;

/** One sprite at its own size, its origin at (x, y), on whole canvas pixels. */
export function blit(ctx: Paint2D, view: View, image: CanvasImageSource, f: AtlasFrame, x: number, y: number): void {
    const left = snap(view, x + f.ox);
    const top = snap(view, y + f.oy);
    ctx.drawImage(image, f.sx, f.sy, f.sw, f.sh, left, top, snap(view, x + f.ox + f.w) - left, snap(view, y + f.oy + f.h) - top);
}

/** One sprite drawn `k` times its size about its origin (k <= 1: never above its raster size). */
function blitScaled(ctx: Paint2D, view: View, image: CanvasImageSource, f: AtlasFrame, x: number, y: number, k: number): void {
    const left = snap(view, x + f.ox * k);
    const top = snap(view, y + f.oy * k);
    const right = snap(view, x + (f.ox + f.w) * k);
    ctx.drawImage(image, f.sx, f.sy, f.sw, f.sh, left, top, right - left, snap(view, y + (f.oy + f.h) * k) - top);
}

export function rect(ctx: Paint2D, view: View, x: number, y: number, w: number, h: number): void {
    const left = snap(view, x);
    const top = snap(view, y);
    ctx.fillRect(left, top, snap(view, x + w) - left, snap(view, y + h) - top);
}

/** The pre-turned bolt nearest the velocity's direction, clamped to the family (±30°). */
export function bulletIndex(vx: number, vy: number): number {
    const i = Math.round((Math.atan2(vx, -vy) * RAD_TO_DEG) / BULLET_STEP_DEG) + BULLET_CENTER;
    if (i >= 0) return i < BULLET_IDS.length ? i : BULLET_IDS.length - 1;
    return i < 0 ? 0 : BULLET_CENTER;
}

/** The pre-turned missile nearest the velocity's direction, all the way round. */
export function missileIndex(vx: number, vy: number): number {
    const i = Math.round((Math.atan2(vx, -vy) * RAD_TO_DEG) / MISSILE_STEP_DEG) % MISSILE_IDS.length;
    if (i >= 0) return i;
    return i < 0 ? i + MISSILE_IDS.length : 0;
}

/** A bullet's drawn scale: 0.8 + 0.2 × damage, clamped to 0.8 .. 1.6 (not a number: 0.8). The hit box never grows. */
export function bulletScale(damage: number): number {
    const s = BULLET_SCALE_MIN + SCALE_PER_DAMAGE * damage;
    if (!(s > BULLET_SCALE_MIN)) return BULLET_SCALE_MIN;
    return s < BULLET_SCALE_MAX ? s : BULLET_SCALE_MAX;
}

/** Where a beam meets the top of the field (y = 0), going up `noseY` px from the nose at its slope. */
export function beamTopX(b: Beam, noseY: number): number {
    return b.x + noseY * b.slope;
}

export function drawPickups(ctx: Paint2D, view: View, fr: Frames, world: World): void {
    const pickups = world.pickups;
    for (let i = 0; i < pickups.length; i++) {
        const p = pickups[i];
        if (p.active) blit(ctx, view, fr.image, fr.pickup[p.capsule], p.x, p.y);
    }
}

/** The first slot of `pool` in use, or -1. Most frames have no beam and no arc: their passes then do nothing. */
function firstActive(pool: readonly { readonly active: boolean }[]): number {
    for (let i = 0; i < pool.length; i++) if (pool[i].active) return i;
    return -1;
}

/**
 * A soft glow, the mint body and a flickering white core: each pass one path holding every beam, a
 * stroke from the ship's nose to the top of the field along its slope. All beams of a frame are one
 * laser's, so they share a width (the first beam's); lineWidth = width × the pass share.
 */
export function drawBeams(ctx: Paint2D, world: World): void {
    const beams = world.beams;
    const first = firstActive(beams);
    if (first < 0) return;
    const noseY = world.ship.y + SHIP_NOSE_Y;
    const width = beams[first].width;
    const core = (world.frame & 2) === 0 ? 0.42 : 0.3;
    for (let pass = 0; pass < 3; pass++) {
        ctx.globalAlpha = pass === 0 ? 0.35 : 1;
        ctx.strokeStyle = pass === 2 ? PALETTE.beamCore : PALETTE.beamBody;
        ctx.lineWidth = width * (pass === 0 ? 2 : pass === 1 ? 1 : core);
        ctx.beginPath();
        for (let i = first; i < beams.length; i++) {
            const b = beams[i];
            if (!b.active) continue;
            ctx.moveTo(b.x, noseY);
            ctx.lineTo(beamTopX(b, noseY), 0);
        }
        ctx.stroke();
    }
    ctx.globalAlpha = 1;
}

/** One arc as ARC_SEGMENTS lineTo steps, each kink pushed sideways by a jitter that changes every 2 frames. */
function arcPath(ctx: Paint2D, a: Arc, index: number, frame: number): void {
    const dx = a.x1 - a.x0;
    const dy = a.y1 - a.y0;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const amp = len * 0.18 < 10 ? len * 0.18 : 10;
    const nx = (-dy / len) * amp;
    const ny = (dx / len) * amp;
    ctx.moveTo(a.x0, a.y0);
    for (let s = 1; s < ARC_SEGMENTS; s++) {
        const t = s / ARC_SEGMENTS;
        const j = ((((frame >> 1) * 7 + s * 13 + index * 29) % 11) / 5) - 1;
        ctx.lineTo(a.x0 + dx * t + nx * j, a.y0 + dy * t + ny * j);
    }
    ctx.lineTo(a.x1, a.y1);
}

/** Gold glow then pearl core: two strokes a frame for all arcs together. */
export function drawArcs(ctx: Paint2D, world: World): void {
    const arcs = world.arcs;
    if (firstActive(arcs) < 0) return;
    for (let pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass === 0 ? PALETTE.arcGlow : PALETTE.arcCore;
        ctx.lineWidth = pass === 0 ? 5 : 2;
        ctx.beginPath();
        for (let i = 0; i < arcs.length; i++) {
            if (arcs[i].active) arcPath(ctx, arcs[i], i, world.frame);
        }
        ctx.stroke();
    }
}

/**
 * Missiles at their size; bullets at their power's scale, out of the bolt baked at BULLET_BAKE_SCALE.
 * A bolt of a drill volley is drawn as the drill bolt for its whole flight, passes left or not.
 */
export function drawShots(ctx: Paint2D, view: View, fr: Frames, world: World): void {
    const shots = world.shots;
    for (let i = 0; i < shots.length; i++) {
        const s = shots[i];
        if (!s.active) continue;
        if (s.kind === 'missile') {
            blit(ctx, view, fr.image, fr.missile[missileIndex(s.vx, s.vy)], s.x, s.y);
            continue;
        }
        const bolts = s.drill ? fr.drill : fr.bullet;
        blitScaled(ctx, view, fr.image, bolts[bulletIndex(s.vx, s.vy)], s.x, s.y, bulletScale(s.damage) / BULLET_BAKE_SCALE);
    }
}

export function drawBombs(ctx: Paint2D, view: View, fr: Frames, world: World): void {
    const bombs = world.bombs;
    for (let i = 0; i < bombs.length; i++) {
        const b = bombs[i];
        if (b.active) blit(ctx, view, fr.image, b.kind === 'drop' ? fr.drop : fr.bomb, b.x, b.y);
    }
}

/** Frame by age, the drawn frames spread over the pop's whole simulated life; an older pop draws nothing. */
export function drawPops(ctx: Paint2D, view: View, fr: Frames, world: World): void {
    const pops = world.pops;
    for (let i = 0; i < pops.length; i++) {
        const p = pops[i];
        if (!p.active) continue;
        const f = ((p.age * POP_ART_FRAMES) / POP_LIFETIME) | 0;
        if (f >= 0 && f < POP_ART_FRAMES) blit(ctx, view, fr.image, p.size === 2 ? fr.popBig[f] : fr.popSmall[f], p.x, p.y);
    }
}

/** Banked by heading, flame flickering every 8 frames, blinking (4 off, 4 on) while invulnerable. */
export function drawShip(ctx: Paint2D, view: View, fr: Frames, world: World): void {
    const ship = world.ship;
    if (ship.invulnerable > 0 && ((ship.invulnerable >> 2) & 1) === 1) return;
    blit(ctx, view, fr.image, fr.ship[ship.heading + 1][(world.frame >> 3) & 1], ship.x, ship.y);
}
