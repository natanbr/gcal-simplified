// ============================================================
// Microbe Patrol — offscreen canvases for the one-time pre-render
// The atlas and the background tiles are painted once into detached
// canvases; per frame the renderer only drawImage()s from them. The
// factory is injected so jsdom tests (no canvas) can pass a mock.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

export interface Surface<C> {
    /** What the renderer later draws from. */
    readonly canvas: CanvasImageSource;
    readonly ctx: C;
}

export type SurfaceFactory<C> = (pxW: number, pxH: number) => Surface<C>;

/** A detached <canvas> of pxW x pxH with its 2D context. */
export function createCanvasSurface(pxW: number, pxH: number): Surface<CanvasRenderingContext2D> {
    const canvas = document.createElement('canvas');
    canvas.width = pxW;
    canvas.height = pxH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Microbe Patrol: no 2D canvas context for the pre-render');
    return { canvas, ctx };
}
