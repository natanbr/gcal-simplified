// ============================================================
// Microbe Patrol — the flight cues (design-v2-weapons.md 5.6)
// Drawn under the invaders, only while a cue shows (most frames draw
// nothing here):
//  * loop preview: the first PREVIEW_FRAMES of a flying wave, a pearl dot
//    every PREVIEW_DOT_EVERY samples of its loop and of the loop's mirror;
//  * hook preview: while a hook's lead germ has not reached the ship's
//    band, red dots along the hook on its wall and two blinking chevrons
//    at the top of that wall;
//  * G5, the last warning: from HOOK_WARN_FRAMES before the lead germ
//    reaches the band until the band is clear, a red strip over the band
//    the hook sweeps, a green one over the free lane, and an arrow above
//    the ship pointing at the lane (the cue never rests on colour alone).
// The lead germ is the live hook-row germ furthest along the hook.
// Per-frame: index loops, arithmetic and Paint2D calls only; no
// allocation, no setLineDash (render-boundary.test.ts reads this file).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { HOOK_WARN_FRAMES, PREVIEW_FRAMES } from '../config';
import { BAND_BOTTOM, BAND_TOP, FREE_LANE_FROM, PATHS, PATH_STEP, SWEEP_REACH, type PathTable } from '../pathLibrary';
import { WORLD_W, type Enemy, type World } from '../types';
import type { AtlasFrame } from './atlas';
import { blit, rect, type Frames } from './drawEntities';
import { PALETTE } from './palette';
import type { Paint2D, View } from './view';

/** A cue dot on every this many samples: 32 px of path apart. */
export const PREVIEW_DOT_EVERY = 16;
const PREVIEW_ALPHA = 0.5;
const DANGER_ALPHA = 0.25;
const SAFE_ALPHA = 0.2;
/** The wall chevrons show CHEVRON_ON frames of every CHEVRON_PERIOD. */
const CHEVRON_PERIOD = 20;
const CHEVRON_ON = 10;
/** Layout (world px): the two chevrons at the top of the hook's wall, and the arrow above the ship's sprite. */
const CHEVRON_TOP_Y = 22;
const CHEVRON_GAP = 24;
const ARROW_DY = -75;

/** A dot at every PREVIEW_DOT_EVERY-th sample of `t`, mirrored for sign -1. */
function drawDots(ctx: Paint2D, view: View, image: CanvasImageSource, f: AtlasFrame, t: PathTable, sign: 1 | -1): void {
    for (let i = 0; i <= t.end; i += PREVIEW_DOT_EVERY) blit(ctx, view, image, f, sign > 0 ? t.xs[i] : WORLD_W - t.xs[i], t.ys[i]);
}

/** The live germ of the hook's row furthest along it (leaving for it, or on it); null when none is left. */
function hookLead(world: World): Enemy | null {
    let lead: Enemy | null = null;
    for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (!e.active || e.row !== world.hook.row) continue;
        if (e.flight !== 'leave' && (e.flight !== 'path' || e.path !== 'hook')) continue;
        if (lead === null || e.pathPos > lead.pathPos) lead = e;
    }
    return lead;
}

/** The band the hook sweeps (its wall to SWEEP_REACH) in red, the free lane in green. */
function drawStrips(ctx: Paint2D, view: View, side: 1 | -1): void {
    const h = BAND_BOTTOM - BAND_TOP;
    ctx.fillStyle = PALETTE.danger;
    ctx.globalAlpha = DANGER_ALPHA;
    rect(ctx, view, side > 0 ? 0 : WORLD_W - SWEEP_REACH, BAND_TOP, SWEEP_REACH, h);
    ctx.fillStyle = PALETTE.safe;
    ctx.globalAlpha = SAFE_ALPHA;
    rect(ctx, view, side > 0 ? FREE_LANE_FROM : 0, BAND_TOP, WORLD_W - FREE_LANE_FROM, h);
    ctx.globalAlpha = 1;
}

export function drawPaths(ctx: Paint2D, view: View, fr: Frames, world: World): void {
    if (world.waveLoop !== null && world.waveAge < PREVIEW_FRAMES) {
        ctx.globalAlpha = PREVIEW_ALPHA;
        drawDots(ctx, view, fr.image, fr.pathDot, PATHS[world.waveLoop], 1);
        drawDots(ctx, view, fr.image, fr.pathDot, PATHS[world.waveLoop], -1);
        ctx.globalAlpha = 1;
    }
    if (!world.hook.active) return;
    const lead = hookLead(world);
    if (lead === null) return;
    const hook = PATHS.hook;
    const side = world.hook.side;
    const bandIn = hook.bandIn * PATH_STEP;
    if (lead.flight === 'leave' || lead.pathPos < bandIn) {
        drawDots(ctx, view, fr.image, fr.hookDot, hook, side);
        if (world.frame % CHEVRON_PERIOD < CHEVRON_ON) {
            const x = side > 0 ? hook.xs[0] : WORLD_W - hook.xs[0];
            blit(ctx, view, fr.image, fr.chevron, x, CHEVRON_TOP_Y);
            blit(ctx, view, fr.image, fr.chevron, x, CHEVRON_TOP_Y + CHEVRON_GAP);
        }
    }
    const toBand = lead.flight === 'path' && lead.pathSpeed > 0 ? (bandIn - lead.pathPos) / lead.pathSpeed : Infinity;
    if (toBand > 0 ? toBand > HOOK_WARN_FRAMES : !world.bandBusy) return;
    drawStrips(ctx, view, side);
    blit(ctx, view, fr.image, fr.arrow[side > 0 ? 1 : 0], world.ship.x, world.ship.y + ARROW_DY);
}
