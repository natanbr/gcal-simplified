// ============================================================
// Microbe Patrol — world-to-canvas view
// The 600x800 world is drawn under ONE setTransform per frame: scale
// k (canvas px per world px) plus a whole-pixel offset that centres
// it. `snap` rounds a world coordinate so it lands on a whole canvas
// pixel under that transform, which keeps every sprite blit crisp and
// free of sub-pixel resampling.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { WORLD_H, WORLD_W } from '../types';

/**
 * The slice of a 2D context the per-frame path may touch. Nothing else:
 * no save/restore, no filters, shadows, compositing or gradients
 * (render-boundary.test.ts proves the source; renderer.test.ts the calls).
 */
export interface Paint2D {
    setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
    drawImage(image: CanvasImageSource, sx: number, sy: number, sw: number, sh: number,
        dx: number, dy: number, dw: number, dh: number): void;
    fillRect(x: number, y: number, w: number, h: number): void;
    beginPath(): void;
    moveTo(x: number, y: number): void;
    lineTo(x: number, y: number): void;
    stroke(): void;
    fillStyle: string | CanvasGradient | CanvasPattern;
    strokeStyle: string | CanvasGradient | CanvasPattern;
    lineWidth: number;
    globalAlpha: number;
}

export interface View {
    /** Canvas px per world px. */
    k: number;
    invK: number;
    /** Whole canvas px from the canvas edge to the world's edge (letterbox). */
    offX: number;
    offY: number;
    /** Letterbox bar thickness in world px, a little more than the gap so it covers sprite overspill; 0 = none. */
    barX: number;
    barY: number;
}

export function createView(): View {
    return { k: 1, invK: 1, offX: 0, offY: 0, barX: 0, barY: 0 };
}

/** Fit the world into a canvas of pxW x pxH, centred, aspect kept. */
export function fitView(view: View, pxW: number, pxH: number): void {
    const k = Math.max(1e-3, Math.min(pxW / WORLD_W, pxH / WORLD_H));
    view.k = k;
    view.invK = 1 / k;
    view.offX = Math.floor((pxW - WORLD_W * k) / 2);
    view.offY = Math.floor((pxH - WORLD_H * k) / 2);
    // The far side's gap can be one px wider than offX (the floor above); +1 covers it.
    view.barX = view.offX > 0 || pxW > WORLD_W * k + 0.5 ? Math.ceil((pxW - WORLD_W * k - view.offX) / k) + 1 : 0;
    view.barY = view.offY > 0 || pxH > WORLD_H * k + 0.5 ? Math.ceil((pxH - WORLD_H * k - view.offY) / k) + 1 : 0;
}

/** Canvas px per world px for a canvas of cssW x cssH CSS px at `dpr` (feed it to atlasScaleFor). */
export function canvasPxPerWorldPx(cssW: number, cssH: number, dpr: number): number {
    return Math.min((cssW * dpr) / WORLD_W, (cssH * dpr) / WORLD_H);
}

/** `v` (world px) moved to the nearest whole canvas pixel. Per-frame: arithmetic only. */
export function snap(view: View, v: number): number {
    return Math.round(v * view.k) * view.invK;
}
