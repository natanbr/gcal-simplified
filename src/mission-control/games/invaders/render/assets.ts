// ============================================================
// Microbe Patrol — the sprite atlas and background, kept for the next game.
// Decoding ~55 SVGs and painting the background tiles takes a moment, so
// both are kept at module level for the LATEST atlas scale: reopening the
// game (same window size) draws at once. Nothing happens at import time,
// and nothing until a canvas asks (no prewarm: a game that is never
// opened costs nothing); an atlas that arrives after its canvas has gone
// is kept, but no background is painted for it. A failed load is not
// kept: Retry loads again.
// Memory (review of 0982653): the atlas and the four background canvases
// hold about 4 x 600x800 px x scale², RGBA (29-117 MB). A dropped canvas
// keeps its pixels until a garbage collection, so what nothing keeps and
// no canvas draws from is freed at once (0 x 0): an old scale when a new
// one replaces it, and everything kept when releaseGameAssets() runs
// (InvadersGameOverlay unmounting: leaving Mission Control). Never under a
// live renderer: drawImage of a 0 x 0 canvas throws, and a new scale
// keeps the old renderer drawing until its own is built, so InvadersCanvas
// holds what it draws from (holdGameAssets) and lets go when it stops.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { loadAtlas, type Atlas } from './atlas';
import { createBackground, type Background } from './background';

export interface GameAssets {
    readonly atlas: Atlas;
    readonly bg: Background;
}

interface KeptAtlas {
    readonly scale: number;
    readonly atlas: Promise<Atlas>;
    /** The decoded atlas, once it arrived. */
    ready: Atlas | null;
    /** Replaced or released: handed to no canvas, and freed once nothing draws from it. */
    dropped: boolean;
}

let keptAtlas: KeptAtlas | null = null;
let keptBackground: { readonly scale: number; readonly bg: Background } | null = null;
/** What canvases draw from now: never freed while held. */
const held = new Set<GameAssets>();

/** A canvas's pixels go now (an image that is not a canvas has none of ours to free). */
function freeCanvas(image: CanvasImageSource): void {
    if (!(image instanceof HTMLCanvasElement)) return;
    image.width = 0;
    image.height = 0;
}

function isDrawn(uses: (assets: GameAssets) => boolean): boolean {
    for (const assets of held) if (uses(assets)) return true;
    return false;
}

function freeAtlasIfLoose(atlas: Atlas): void {
    if (keptAtlas?.ready === atlas || isDrawn(a => a.atlas === atlas)) return;
    freeCanvas(atlas.image);
}

function freeBackgroundIfLoose(bg: Background): void {
    if (keptBackground?.bg === bg || isDrawn(a => a.bg === bg)) return;
    freeCanvas(bg.base.image);
    for (const layer of bg.layers) freeCanvas(layer.image);
}

function dropAtlas(entry: KeptAtlas): void {
    entry.dropped = true;
    if (entry.ready !== null) freeAtlasIfLoose(entry.ready);
}

function atlasEntry(scale: number): KeptAtlas {
    if (keptAtlas !== null && keptAtlas.scale === scale) return keptAtlas;
    const old = keptAtlas;
    const entry: KeptAtlas = { scale, atlas: loadAtlas(scale), ready: null, dropped: false };
    keptAtlas = entry;
    if (old !== null) dropAtlas(old);
    entry.atlas.then(
        atlas => {
            entry.ready = atlas;
            if (entry.dropped) freeAtlasIfLoose(atlas);
        },
        () => {
            if (keptAtlas === entry) keptAtlas = null;
        },
    );
    return entry;
}

function backgroundAt(scale: number): Background {
    if (keptBackground !== null && keptBackground.scale === scale) return keptBackground.bg;
    const old = keptBackground;
    const bg = createBackground(scale);
    keptBackground = { scale, bg };
    if (old !== null) freeBackgroundIfLoose(old.bg);
    return bg;
}

/**
 * The atlas and background at `scale`, built on the first ask and kept. Resolves null when
 * `stillWanted()` says the canvas went away while the atlas decoded (no background painted),
 * or when the atlas was replaced or released meanwhile.
 */
export async function loadGameAssets(scale: number, stillWanted: () => boolean): Promise<GameAssets | null> {
    const entry = atlasEntry(scale);
    const atlas = await entry.atlas;
    if (entry.dropped || !stillWanted()) return null;
    return { atlas, bg: backgroundAt(scale) };
}

/**
 * A canvas draws from `assets` until it calls the returned function: until then nothing frees
 * them. Letting go frees what is no longer kept (an old scale; everything after a release).
 */
export function holdGameAssets(assets: GameAssets): () => void {
    held.add(assets);
    return () => {
        held.delete(assets);
        freeAtlasIfLoose(assets.atlas);
        freeBackgroundIfLoose(assets.bg);
    };
}

/** Keeps nothing any more: frees what no canvas draws from now, the rest when its canvas lets go. */
export function releaseGameAssets(): void {
    const atlas = keptAtlas;
    const bg = keptBackground;
    keptAtlas = null;
    keptBackground = null;
    if (atlas !== null) dropAtlas(atlas);
    if (bg !== null) freeBackgroundIfLoose(bg.bg);
}

/** Releases everything and forgets every hold, so the next ask builds again (each test starts cold). */
export function forgetGameAssets(): void {
    held.clear();
    releaseGameAssets();
}
