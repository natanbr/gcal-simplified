// ============================================================
// Microbe Patrol — the sprite atlas and background, kept for the next game.
// Decoding ~55 SVGs and painting the background tiles takes a moment, so
// both are kept at module level for the LATEST atlas scale: reopening the
// game (same window size) draws at once. Only one scale is kept, so a
// resize to another scale lets the old canvases go. Nothing happens at
// import time, and nothing until a canvas asks (no prewarm: a game that is
// never opened costs nothing); an atlas that arrives after its canvas has
// gone is kept, but no background is painted for it. A failed load is not
// kept: Retry loads again.
// Cost of keeping them: the atlas and three background tiles stay in
// memory while the game is closed (about 4 x 600x800 px x scale², RGBA).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { loadAtlas, type Atlas } from './atlas';
import { createBackground, type Background } from './background';

export interface GameAssets {
    readonly atlas: Atlas;
    readonly bg: Background;
}

let keptAtlas: { readonly scale: number; readonly atlas: Promise<Atlas> } | null = null;
let keptBackground: { readonly scale: number; readonly bg: Background } | null = null;

function atlasAt(scale: number): Promise<Atlas> {
    if (keptAtlas !== null && keptAtlas.scale === scale) return keptAtlas.atlas;
    const entry = { scale, atlas: loadAtlas(scale) };
    keptAtlas = entry;
    entry.atlas.catch(() => {
        if (keptAtlas === entry) keptAtlas = null;
    });
    return entry.atlas;
}

function backgroundAt(scale: number): Background {
    if (keptBackground !== null && keptBackground.scale === scale) return keptBackground.bg;
    const bg = createBackground(scale);
    keptBackground = { scale, bg };
    return bg;
}

/**
 * The atlas and background at `scale`, built on the first ask and kept. Resolves null when
 * `stillWanted()` says the canvas went away while the atlas decoded (no background painted).
 */
export async function loadGameAssets(scale: number, stillWanted: () => boolean): Promise<GameAssets | null> {
    const atlas = await atlasAt(scale);
    if (!stillWanted()) return null;
    return { atlas, bg: backgroundAt(scale) };
}

/** Drops what is kept, so the next ask builds again (each test starts cold). */
export function forgetGameAssets(): void {
    keptAtlas = null;
    keptBackground = null;
}
