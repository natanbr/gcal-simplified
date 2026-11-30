// ============================================================
// Microbe Patrol — the canvas renderer
// render(world) paints one frame from the simulation's pooled world:
// background, pickups, the flight cues (drawPaths.ts), invaders (with
// their bubbles, the carrier ring and the health bars of C, E and G:
// drawEnemies.ts), laser beams,
// electric arcs, shots, bombs, pops, the ship. The HUD is React's.
// Performance contract (docs/tasks/space-invaders/design.md): ONE
// setTransform per frame, every sprite a drawImage out of the atlas
// at a whole-pixel destination (drawEntities.ts), bars as fillRect
// strips, beams and arcs as a few batched strokes; no save/restore,
// filters, shadows, compositing or gradients, and no allocation on
// the per-frame path (render-boundary.test.ts, renderer.test.ts).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { WORLD_H, WORLD_W, type EnemyTier, type World } from '../types';
import { frameOf, type Atlas, type AtlasFrame } from './atlas';
import { drawBackground, type Background } from './background';
import { drawEnemies, drawHealthBars } from './drawEnemies';
import { drawPaths } from './drawPaths';
import { drawArcs, drawBeams, drawBombs, drawPickups, drawPops, drawShip, drawShots, type Frames } from './drawEntities';
import { PALETTE } from './palette';
import {
    ARROW_SPRITES, BOMB_SPRITE, BUBBLE_SPRITES, BULLET_IDS, DRILL_IDS, CARRIER_RING_SPRITE, CHEVRON_SPRITE, DROP_SPRITE,
    ENEMY_FLASH_SPRITE, ENEMY_ICED_SPRITE, ENEMY_SPRITE, HOOK_DOT_SPRITE, MISSILE_IDS, PATH_DOT_SPRITE, PICKUP_SPRITE,
    POP_BIG_IDS, POP_SMALL_IDS, SHIP_IDS, type SpriteId,
} from './spriteIds';
import { createView, fitView, type Paint2D, type View } from './view';

export interface Renderer {
    /** Size the canvas backing store to cssW x cssH CSS px at `dpr` and refit the world into it. */
    resize(cssW: number, cssH: number, dpr: number): void;
    render(world: World): void;
    /** Stops drawing; later calls are no-ops. */
    dispose(): void;
}

/** The canvas the backing-store size is written to. */
export interface CanvasTarget {
    width: number;
    height: number;
}

/** Setup, once: every frame the renderer needs, looked up by id now so the per-frame path indexes arrays. */
export function resolveFrames(atlas: Atlas): Frames {
    const f = (id: SpriteId): AtlasFrame => frameOf(atlas, id);
    const tiers = (ids: Readonly<Record<EnemyTier, SpriteId>>) => ({
        A: f(ids.A), B: f(ids.B), C: f(ids.C), D: f(ids.D), E: f(ids.E), G: f(ids.G),
    });
    const p = PICKUP_SPRITE;
    return {
        image: atlas.image,
        enemy: tiers(ENEMY_SPRITE),
        enemyFlash: tiers(ENEMY_FLASH_SPRITE),
        enemyIced: tiers(ENEMY_ICED_SPRITE),
        bubble: BUBBLE_SPRITES.map(f),
        ring: f(CARRIER_RING_SPRITE),
        bullet: BULLET_IDS.map(f),
        drill: DRILL_IDS.map(f),
        missile: MISSILE_IDS.map(f),
        ship: SHIP_IDS.map(pair => pair.map(f)),
        pickup: {
            cannon: f(p.cannon), split: f(p.split), pierce: f(p.pierce), missile: f(p.missile),
            electric: f(p.electric), laser: f(p.laser), star: f(p.star),
        },
        popSmall: POP_SMALL_IDS.map(f),
        popBig: POP_BIG_IDS.map(f),
        bomb: f(BOMB_SPRITE),
        drop: f(DROP_SPRITE),
        pathDot: f(PATH_DOT_SPRITE),
        hookDot: f(HOOK_DOT_SPRITE),
        chevron: f(CHEVRON_SPRITE),
        arrow: ARROW_SPRITES.map(f),
    };
}

// ---- per frame ----

/** Covers sprite overspill beside the field when the canvas is not exactly 3:4. */
function drawLetterbox(ctx: Paint2D, view: View): void {
    if (view.barX === 0 && view.barY === 0) return;
    ctx.fillStyle = PALETTE.letterbox;
    const bx = view.barX;
    const by = view.barY;
    if (bx > 0) {
        ctx.fillRect(-bx, -by - 1, bx, WORLD_H + 2 * by + 2);
        ctx.fillRect(WORLD_W, -by - 1, bx, WORLD_H + 2 * by + 2);
    }
    if (by > 0) {
        ctx.fillRect(-bx - 1, -by, WORLD_W + 2 * bx + 2, by);
        ctx.fillRect(-bx - 1, WORLD_H, WORLD_W + 2 * bx + 2, by);
    }
}

function renderFrame(ctx: Paint2D, view: View, fr: Frames, bg: Background, world: World): void {
    ctx.setTransform(view.k, 0, 0, view.k, view.offX, view.offY);
    ctx.globalAlpha = 1;
    drawBackground(ctx, bg, world.scroll, view);
    drawPickups(ctx, view, fr, world);
    drawPaths(ctx, view, fr, world);
    drawEnemies(ctx, view, fr, world);
    drawHealthBars(ctx, view, world);
    drawBeams(ctx, world);
    drawArcs(ctx, world);
    drawShots(ctx, view, fr, world);
    drawBombs(ctx, view, fr, world);
    drawPops(ctx, view, fr, world);
    drawShip(ctx, view, fr, world);
    drawLetterbox(ctx, view);
}

// ---- setup ----

/** The renderer over any Paint2D (a mock in tests); `target` receives the backing-store size. */
export function createRendererFor(ctx: Paint2D, target: CanvasTarget, atlas: Atlas, bg: Background): Renderer {
    const view = createView();
    fitView(view, target.width, target.height);
    const frames = resolveFrames(atlas);
    let alive = true;
    return {
        resize(cssW: number, cssH: number, dpr: number): void {
            if (!alive) return;
            const ratio = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
            const pxW = Math.max(1, Math.round(cssW * ratio));
            const pxH = Math.max(1, Math.round(cssH * ratio));
            // Writing width/height clears the canvas even when unchanged, so only on a real change.
            if (target.width !== pxW) target.width = pxW;
            if (target.height !== pxH) target.height = pxH;
            fitView(view, pxW, pxH);
        },
        render(world: World): void {
            if (alive) renderFrame(ctx, view, frames, bg, world);
        },
        dispose(): void {
            alive = false;
        },
    };
}

/** The renderer for a real canvas: an opaque (`alpha: false`) 2D context, sized later by resize(). */
export function createRenderer(canvas: HTMLCanvasElement, atlas: Atlas, bg: Background): Renderer {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Microbe Patrol: the canvas has no 2D context');
    return createRendererFor(ctx, canvas, atlas, bg);
}
