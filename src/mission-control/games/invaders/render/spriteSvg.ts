// ============================================================
// Microbe Patrol — sprite art helpers (pure: strings and numbers)
// A sprite is SVG markup in sprite units (1 unit = 1 world px) with
// its origin at the entity's world position, plus the box it fits in.
// These helpers build the self-contained SVG document the atlas
// rasterises once, and the rotated / combined variants it needs, so
// the renderer never rotates anything per frame.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

/** Axis-aligned box in sprite units, stroke included. Integers, so frames land on whole world px. */
export interface Bounds {
    readonly minX: number;
    readonly minY: number;
    readonly maxX: number;
    readonly maxY: number;
}

export interface SpriteArt {
    /** Shared shapes the body refers to with `<use href="#…">`; ids are local to this sprite's document. */
    readonly defs: string;
    /** The drawing, origin = the entity's position. */
    readonly body: string;
    readonly bounds: Bounds;
}

export function box(minX: number, minY: number, maxX: number, maxY: number): Bounds {
    return { minX, minY, maxX, maxY };
}

export function art(bounds: Bounds, body: string, defs = ''): SpriteArt {
    return { defs, body, bounds };
}

export function boundsSize(b: Bounds): { w: number; h: number } {
    return { w: b.maxX - b.minX, h: b.maxY - b.minY };
}

/** The box that holds `b` turned by `deg` about the origin, rounded outward to whole units. */
export function rotatedBounds(b: Bounds, deg: number): Bounds {
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const xs: number[] = [];
    const ys: number[] = [];
    for (const [x, y] of [[b.minX, b.minY], [b.maxX, b.minY], [b.maxX, b.maxY], [b.minX, b.maxY]]) {
        // SVG rotate(deg) in y-down coordinates: clockwise on screen.
        xs.push(x * cos - y * sin);
        ys.push(x * sin + y * cos);
    }
    // Shave float noise before rounding outward: rotate(90) must not grow a 46 px box to 48.
    const out = (v: number, dir: 1 | -1) => (dir > 0 ? Math.ceil(v - 1e-9) : Math.floor(v + 1e-9));
    return box(out(Math.min(...xs), -1), out(Math.min(...ys), -1), out(Math.max(...xs), 1), out(Math.max(...ys), 1));
}

/** `a` turned clockwise by `deg` about its origin, in a box that still holds all of it. */
export function rotateArt(a: SpriteArt, deg: number): SpriteArt {
    if (deg === 0) return a;
    return art(rotatedBounds(a.bounds, deg), `<g transform="rotate(${deg})">${a.body}</g>`, a.defs);
}

/** Several arts drawn over each other in order (the first is at the back), sharing one origin. */
export function combineArt(...parts: SpriteArt[]): SpriteArt {
    const b = box(
        Math.min(...parts.map(p => p.bounds.minX)),
        Math.min(...parts.map(p => p.bounds.minY)),
        Math.max(...parts.map(p => p.bounds.maxX)),
        Math.max(...parts.map(p => p.bounds.maxY)),
    );
    return art(b, parts.map(p => p.body).join(''), parts.map(p => p.defs).join(''));
}

/** Pixel size of the sprite rasterised at `scale` (canvas px per world px). */
export function pixelSize(b: Bounds, scale: number): { w: number; h: number } {
    const { w, h } = boundsSize(b);
    return { w: Math.max(1, Math.ceil(w * scale)), h: Math.max(1, Math.ceil(h * scale)) };
}

/** A complete SVG document of the sprite, sized to `pxW` x `pxH` so the browser rasterises it at that size. */
export function svgDocument(a: SpriteArt, pxW: number, pxH: number): string {
    const { minX, minY } = a.bounds;
    const { w, h } = boundsSize(a.bounds);
    const defs = a.defs === '' ? '' : `<defs>${a.defs}</defs>`;
    return (
        `<svg xmlns="http://www.w3.org/2000/svg" width="${pxW}" height="${pxH}" ` +
        `viewBox="${minX} ${minY} ${w} ${h}" preserveAspectRatio="none">${defs}${a.body}</svg>`
    );
}

/** `data:` URL for an SVG document; the production CSP allows `img-src data:`. */
export function svgDataUrl(svg: string): string {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** The sprite as an image URL at 1 canvas px per world px (for a DOM `<img>`, e.g. the HUD life icon). */
export function spriteDataUrl(a: SpriteArt, scale = 1): string {
    const { w, h } = pixelSize(a.bounds, scale);
    return svgDataUrl(svgDocument(a, w, h));
}
