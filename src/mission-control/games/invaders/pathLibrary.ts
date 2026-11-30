// ============================================================
// Microbe Patrol (invaders) — the flight path tables (design-v2-weapons.md
// 5.2). Seven shapes, each built ONCE at import as a dense polyline and
// resampled every PATH_STEP px of arc length into two Float32Arrays:
//  * five closed loops (circle, ellipse, snake, figure8, wide): an entry
//    curve from off the left edge into the loop, then the lap, which a
//    second lap repeats from loopStart;
//  * two open tables: `loops` (loop-de-loops across the field and off the
//    right edge) and the `hook`, down the left wall, along the ship's row
//    and up again. Mirrored (x read as WORLD_W - x) they are the other side.
// The per-tick sim only reads these tables (sim/paths.ts); this module
// exports no function (sim-boundary.test.ts). The dodge guarantees are
// proven on the tables themselves in pathLibrary.test.ts: only the hook
// enters the ship's band, and it never comes past HOOK_REACH (G2, G9).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { PathId } from './types';
import { ENEMY_HALF, SHIP_HIT_HALF_H, SHIP_HIT_HALF_W, SHIP_Y } from './config';

/** px of path between two samples. */
export const PATH_STEP = 2;

export interface PathTable {
    readonly id: PathId;
    /** A closed loop laps again from loopStart; an open table (loops, hook) ends and the invader settles. */
    readonly closed: boolean;
    /** Sample i lies i × PATH_STEP px along the path (the table as built: the left-handed version). */
    readonly xs: Float32Array;
    readonly ys: Float32Array;
    /** The last sample's index: a table holds end + 1 samples. */
    readonly end: number;
    /** The lap's first sample (0 for an open table): the last sample at or before the loop's start point. */
    readonly loopStart: number;
    /** The first and the last sample inside the ship's band (y >= BAND_TOP); -1 when it never enters it. */
    readonly bandIn: number;
    readonly bandOut: number;
}

const BIGGEST_HALF = Math.max(...Object.values(ENEMY_HALF));
/** The ship's band: the rows where an invader centre can touch the hull (G9). 648 .. 752. */
export const BAND_TOP = SHIP_Y - SHIP_HIT_HALF_H - BIGGEST_HALF;
export const BAND_BOTTOM = SHIP_Y + SHIP_HIT_HALF_H + BIGGEST_HALF;
/** The free lane starts this far past the sweep, so a ship at its edge has room to spare (the model's margin). */
const LANE_MARGIN = 15;

// ---- Building (import time only) -----------------------------------------

type Pt = readonly [number, number];

/** Dense points per piece (the model's): a curve, a line, an arc, a snake lane, the loop-de-loops. */
const CURVE_POINTS = 1500;
const LINE_POINTS = 400;
const ARC_POINTS = 600;
const LANE_POINTS = 800;
const LOOPS_POINTS = 4000;
/** Every loop's entry: a cubic Bezier from (-50, 60) heading norm(1, 0.25), controls 160 px along each tangent. */
const ENTRY_FROM: Pt = [-50, 60];
const ENTRY_HEADING: Pt = [1, 0.25];
const ENTRY_CONTROL = 160;

function norm(x: number, y: number): Pt {
    const d = Math.hypot(x, y);
    return [x / d, y / d];
}

function piece(at: (u: number) => Pt, n: number): Pt[] {
    return Array.from({ length: n + 1 }, (_, i) => at(i / n));
}

const line = (a: Pt, b: Pt): Pt[] => piece(u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], LINE_POINTS);

function arc(cx: number, cy: number, r: number, t0: number, t1: number): Pt[] {
    return piece(u => [cx + r * Math.cos(t0 + (t1 - t0) * u), cy + r * Math.sin(t0 + (t1 - t0) * u)], ARC_POINTS);
}

function ellipse(cx: number, cy: number, rx: number, ry: number): Pt[] {
    return piece(u => [cx + rx * Math.cos(-Math.PI / 2 + 2 * Math.PI * u), cy + ry * Math.sin(-Math.PI / 2 + 2 * Math.PI * u)], CURVE_POINTS);
}

/** A snake lane from x0 to x1: y0 plus a 30 px wave every 130 px. */
function lane(x0: number, x1: number, y0: number): Pt[] {
    return piece(u => {
        const x = x0 + (x1 - x0) * u;
        return [x, y0 + 30 * Math.sin((2 * Math.PI * Math.abs(x - x0)) / 130)];
    }, LANE_POINTS);
}

function bezier(p0: Pt, p1: Pt, p2: Pt, p3: Pt): Pt[] {
    return piece(u => {
        const a = 1 - u;
        const k = (i: 0 | 1): number => a * a * a * p0[i] + 3 * a * a * u * p1[i] + 3 * a * u * u * p2[i] + u * u * u * p3[i];
        return [k(0), k(1)];
    }, CURVE_POINTS);
}

/** Pieces end to end (each next one starts where the last ended, so its first point is dropped). */
const joinPieces = (pieces: readonly (readonly Pt[])[]): Pt[] => pieces.flatMap((p, i) => (i === 0 ? [...p] : p.slice(1)));

const polylineLength = (pts: readonly Pt[]): number =>
    pts.reduce((sum, p, i) => (i === 0 ? 0 : sum + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1])), 0);

/** One sample every PATH_STEP px along the polyline (the model's resample). */
function resample(pts: readonly Pt[]): { xs: number[]; ys: number[] } {
    const xs = [pts[0][0]];
    const ys = [pts[0][1]];
    let carry = 0;
    for (let i = 1; i < pts.length; i++) {
        let [ax, ay] = pts[i - 1];
        const [bx, by] = pts[i];
        let len = Math.hypot(bx - ax, by - ay);
        while (carry + len >= PATH_STEP) {
            const t = (PATH_STEP - carry) / len;
            ax += (bx - ax) * t;
            ay += (by - ay) * t;
            xs.push(ax);
            ys.push(ay);
            len = Math.hypot(bx - ax, by - ay);
            carry = 0;
        }
        carry += len;
    }
    return { xs, ys };
}

function table(id: PathId, closed: boolean, pts: readonly Pt[], loopStart: number): PathTable {
    const r = resample(pts);
    const bandIn = r.ys.findIndex(y => y >= BAND_TOP);
    const bandOut = bandIn < 0 ? -1 : r.ys.length - 1 - [...r.ys].reverse().findIndex(y => y >= BAND_TOP);
    return Object.freeze({
        id, closed, xs: Float32Array.from(r.xs), ys: Float32Array.from(r.ys), end: r.xs.length - 1, loopStart, bandIn, bandOut,
    });
}

/**
 * A closed loop: the entry curve into `start` along `tangent`, then the lap, joined and resampled once
 * (so no sample straddles a gap); loopStart is the last sample at or before the lap's start.
 */
function loopTable(id: PathId, start: Pt, tangent: Pt, lap: readonly Pt[]): PathTable {
    const heading = norm(ENTRY_HEADING[0], ENTRY_HEADING[1]);
    const entry = bezier(
        ENTRY_FROM,
        [ENTRY_FROM[0] + ENTRY_CONTROL * heading[0], ENTRY_FROM[1] + ENTRY_CONTROL * heading[1]],
        [start[0] - ENTRY_CONTROL * tangent[0], start[1] - ENTRY_CONTROL * tangent[1]],
        start,
    );
    return table(id, true, joinPieces([entry, lap]), Math.floor(polylineLength(entry) / PATH_STEP + 1e-9));
}

const SNAKE_RISE = (30 * 2 * Math.PI) / 130;

/** The seven tables, by id. Frozen; the sim reads `PATHS[id].xs[i]`, never calls into this module. */
export const PATHS: Readonly<Record<PathId, PathTable>> = Object.freeze({
    circle: loopTable('circle', [300, 130], [1, 0], arc(300, 240, 110, -Math.PI / 2, 1.5 * Math.PI)),
    ellipse: loopTable('ellipse', [300, 130], [1, 0], ellipse(300, 220, 200, 90)),
    snake: loopTable('snake', [170, 150], norm(1, SNAKE_RISE), joinPieces([
        lane(170, 430, 150), arc(430, 220, 70, -Math.PI / 2, Math.PI / 2), lane(430, 170, 290), arc(170, 220, 70, Math.PI / 2, 1.5 * Math.PI),
    ])),
    figure8: loopTable('figure8', [300, 230], norm(200, 160),
        piece(u => [300 + 200 * Math.sin(2 * Math.PI * u), 230 + 80 * Math.sin(4 * Math.PI * u)], CURVE_POINTS)),
    wide: loopTable('wide', [300, 130], [1, 0], ellipse(300, 200, 340, 70)),
    // Loop-de-loops across the field: in off the left edge, out off the right one.
    loops: table('loops', false, piece(u => {
        const w = 4.9 * u;
        return [-40 + 140 * w - 45 * Math.sin(2 * Math.PI * w), 200 - 45 * Math.cos(2 * Math.PI * w)];
    }, LOOPS_POINTS), 0),
    // The hook (the left wall's): down the wall, along the ship's row, a U-turn up, away from the free lane.
    hook: table('hook', false, joinPieces([
        line([50, -60], [50, 640]), arc(110, 640, 60, Math.PI, Math.PI / 2), line([110, 700], [270, 700]),
        arc(270, 640, 60, Math.PI / 2, -Math.PI / 2), arc(270, 480, 100, Math.PI / 2, Math.PI),
    ]), 0),
});

/** The hook's farthest invader centre from its wall (330), read from the table. */
export const HOOK_REACH = Math.ceil(Math.max(...PATHS.hook.xs));
/** Where the sweep ends: the farthest centre plus the biggest germ's half (360). */
export const SWEEP_REACH = HOOK_REACH + BIGGEST_HALF;
/** The free lane (G2): a ship centre from here to the far wall is never touched by a hook (390). */
export const FREE_LANE_FROM = SWEEP_REACH + SHIP_HIT_HALF_W + LANE_MARGIN;
