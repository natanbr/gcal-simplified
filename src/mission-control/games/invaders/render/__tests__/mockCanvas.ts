// ============================================================
// Microbe Patrol render tests — hand-written canvas mocks
// jsdom has no canvas, so every 2D context here is a recorder typed
// against the narrow slice of the API the code under test may use
// (Paint2D, AtlasPaint, BgPaint). The per-frame mock sits behind a
// Proxy, so ANY property the renderer reads or writes is recorded,
// including ones outside Paint2D.
// Test-only by location (__tests__/), see test-kit-boundary.test.ts.
// ============================================================

import { planAtlas, type Atlas, type AtlasPaint } from '../atlas';
import type { Background, BgLayer, BgPaint } from '../background';
import type { Surface } from '../surface';
import type { Paint2D } from '../view';
import type { Enemy, EnemyTier, Shot, World } from '../../types';

export interface Call {
    readonly name: string;
    readonly args: readonly unknown[];
}

export interface Recorder {
    /** Method calls, in order. */
    readonly calls: Call[];
    /** Property writes, in order. */
    readonly sets: Array<{ readonly name: string; readonly value: unknown }>;
    /** Every property name read or written through the context. */
    readonly touched: Set<string>;
    /** Calls and writes interleaved, in order: 'fillRect', 'fillStyle=<colour>'. */
    readonly log: string[];
}

function newRecorder(): Recorder {
    return { calls: [], sets: [], touched: new Set(), log: [] };
}

/** Wraps `target` so every get and set is recorded. */
function recorded<T extends object>(target: T, rec: Recorder): T {
    return new Proxy(target, {
        get(t, prop, receiver) {
            if (typeof prop === 'string') rec.touched.add(prop);
            return Reflect.get(t, prop, receiver);
        },
        set(t, prop, value, receiver) {
            if (typeof prop === 'string') {
                rec.touched.add(prop);
                rec.sets.push({ name: prop, value });
                rec.log.push(`${prop}=${String(value)}`);
            }
            return Reflect.set(t, prop, value, receiver);
        },
    });
}

/** Initial fill/stroke of a mock: a sentinel, not a colour, so a read before any write is visible. */
const UNSET = 'unset';

/** A Paint2D that records everything. */
export function recordingPaint2D(): { ctx: Paint2D; rec: Recorder } {
    const rec = newRecorder();
    const call = (name: string, args: readonly unknown[]) => { rec.calls.push({ name, args }); rec.log.push(name); };
    const target: Paint2D = {
        setTransform(a, b, c, d, e, f) { call('setTransform', [a, b, c, d, e, f]); },
        drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh) { call('drawImage', [image, sx, sy, sw, sh, dx, dy, dw, dh]); },
        fillRect(x, y, w, h) { call('fillRect', [x, y, w, h]); },
        beginPath() { call('beginPath', []); },
        moveTo(x, y) { call('moveTo', [x, y]); },
        lineTo(x, y) { call('lineTo', [x, y]); },
        stroke() { call('stroke', []); },
        fillStyle: UNSET,
        strokeStyle: UNSET,
        lineWidth: 1,
        globalAlpha: 1,
    };
    return { ctx: recorded(target, rec), rec };
}

/** An AtlasPaint recorder. */
export function recordingAtlasPaint(): { ctx: AtlasPaint; rec: Recorder } {
    const rec = newRecorder();
    const target: AtlasPaint = {
        drawImage(image: CanvasImageSource, a: number, b: number, c?: number, d?: number) {
            rec.calls.push({ name: 'drawImage', args: [image, a, b, c, d] });
        },
        fillRect(x, y, w, h) { rec.calls.push({ name: 'fillRect', args: [x, y, w, h] }); },
        fillStyle: UNSET,
        globalAlpha: 1,
        globalCompositeOperation: 'source-over',
    };
    return { ctx: recorded(target, rec), rec };
}

/** A BgPaint recorder. */
export function recordingBgPaint(): { ctx: BgPaint; rec: Recorder } {
    const rec = newRecorder();
    const call = (name: string, args: readonly unknown[]) => { rec.calls.push({ name, args }); };
    const gradient: CanvasGradient = { addColorStop(offset, color) { call('addColorStop', [offset, color]); } };
    const target: BgPaint = {
        setTransform(a?: number | DOMMatrix2DInit, b?: number, c?: number, d?: number, e?: number, f?: number) {
            call('setTransform', [a, b, c, d, e, f]);
        },
        fillRect(x, y, w, h) { call('fillRect', [x, y, w, h]); },
        beginPath() { call('beginPath', []); },
        arc(x, y, r, s, e) { call('arc', [x, y, r, s, e]); },
        ellipse(x, y, rx, ry, rot, s, e) { call('ellipse', [x, y, rx, ry, rot, s, e]); },
        moveTo(x, y) { call('moveTo', [x, y]); },
        quadraticCurveTo(cx, cy, x, y) { call('quadraticCurveTo', [cx, cy, x, y]); },
        closePath() { call('closePath', []); },
        fill() { call('fill', []); },
        createLinearGradient(x0, y0, x1, y1) { call('createLinearGradient', [x0, y0, x1, y1]); return gradient; },
        fillStyle: UNSET,
        globalAlpha: 1,
        globalCompositeOperation: 'source-over',
    };
    return { ctx: recorded(target, rec), rec };
}

/** A real jsdom element, so it is a CanvasImageSource; nothing ever calls its getContext. */
export function fakeImage(): HTMLCanvasElement {
    return document.createElement('canvas');
}

/** A surface factory over BgPaint recorders; `made` lists what it handed out. */
export function bgSurfaces(): {
    make: (w: number, h: number) => Surface<BgPaint>;
    made: Array<{ w: number; h: number; canvas: HTMLCanvasElement; rec: Recorder }>;
} {
    const made: Array<{ w: number; h: number; canvas: HTMLCanvasElement; rec: Recorder }> = [];
    return {
        made,
        make(w, h) {
            const { ctx, rec } = recordingBgPaint();
            const canvas = fakeImage();
            made.push({ w, h, canvas, rec });
            return { canvas, ctx };
        },
    };
}

/** An atlas with real frame geometry (planAtlas at scale 1) over a fake image. */
export function fakeAtlas(): Atlas {
    const plan = planAtlas(1);
    return { image: fakeImage(), scale: 1, frames: new Map(plan.entries.map(e => [e.id, e.frame])) };
}

/** A background of four fake 600x800 tiles. */
export function fakeBackground(): Background {
    const layer = (speed: number): BgLayer => ({ image: fakeImage(), sw: 600, sh: 800, speed });
    return { base: { image: fakeImage(), sw: 2, sh: 800, speed: 0 }, layers: [layer(0.25), layer(0.55), layer(1)] };
}

function enemy(tier: EnemyTier, col: number, row: number, active = true): Enemy {
    const hp = tier === 'C' ? 3 : 1;
    return {
        active, tier, col, row, x: 130 + col * 85, y: 132 + row * 85, hp, maxHp: hp, shield: 0, bubble: 0,
        hitFlash: 0, bombCooldown: 0, frozen: 0, carrier: false, flight: 'hold', path: 'circle', pathPos: 0,
        pathSpeed: 0, pathSign: 1, loopsLeft: 0, flightT: 0, fromX: 0, fromY: 0, targetable: true,
    };
}

function shot(active: boolean, kind: Shot['kind'], x: number, y: number, vx: number, vy: number, damage: number, target: number): Shot {
    return { active, kind, x, y, vx, vy, damage, pierce: 0, drill: false, lastHit: -1, target, aimed: false, freezes: false };
}

/** A populated world: every pool has active and inactive slots. Counts are pinned in ACTIVE below. */
export function populatedWorld(): World {
    return {
        level: 5, rung: 5, wave: 0, waveDelay: 0, frame: 120, lives: 3, score: 4250,
        weapons: { cannon: 2, split: 2, pierce: 0, missile: 1, electric: 1, laser: 1 },
        ship: { x: 270, y: 695, invulnerable: 0, heading: 0 },
        formation: { offsetX: 0, offsetY: 0, dir: 1 },
        enemies: [
            enemy('C', 0, 0), enemy('D', 1, 0), enemy('C', 2, 0), enemy('B', 0, 1), enemy('B', 1, 1),
            enemy('A', 0, 2), enemy('A', 1, 2), enemy('A', 2, 2, false), enemy('A', 3, 2, false),
        ],
        shots: [
            shot(true, 'bullet', 270, 612, 0, -9, 1, -1),
            shot(true, 'bullet', 226, 592, -3, -9, 1, -1),
            shot(true, 'missile', 300, 500, 4, -4, 3, 2),
            shot(false, 'bullet', 0, 0, 0, 0, 0, -1),
        ],
        bombs: [
            { active: true, kind: 'toxin', x: 175, y: 452, vx: 0, vy: 2 },
            { active: true, kind: 'drop', x: 348, y: 500, vx: 0, vy: 2 },
            { active: false, kind: 'toxin', x: 0, y: 0, vx: 0, vy: 0 },
        ],
        pickups: [
            { active: true, capsule: 'laser', x: 95, y: 520, carried: false },
            { active: false, capsule: 'split', x: 0, y: 0, carried: false },
        ],
        beams: [
            { active: true, x: 270, slope: 0, ttl: 4, width: 10, damage: 1 },
            { active: false, x: 0, slope: 0, ttl: 0, width: 10, damage: 1 },
        ],
        arcs: [
            { active: true, x0: 270, y0: 650, x1: 215, y1: 302, ttl: 3 },
            { active: true, x0: 215, y0: 302, x1: 300, y1: 217, ttl: 3 },
            { active: false, x0: 0, y0: 0, x1: 0, y1: 0, ttl: 0 },
        ],
        pops: [
            { active: true, x: 300, y: 302, age: 0, size: 1 },
            { active: true, x: 270, y: 695, age: 9, size: 2 },
            { active: true, x: 100, y: 100, age: 999, size: 1 },
            { active: false, x: 0, y: 0, age: 0, size: 1 },
        ],
        signal: null,
        carrierWait: 0, dropArmed: false, spareDrops: 1, caught: 0,
        dropQueue: [{ x: 0, y: 0 }, { x: 0, y: 0 }], dropCount: 0,
        scroll: 1234,
        entering: false, waveAge: 0, waveLoop: null,
        hook: { active: false, side: 1, row: 0 }, diveTimer: 0, hush: false, bandBusy: false,
    };
}

/** Active entities in populatedWorld that draw a sprite: the third pop is past its last frame. */
export const ACTIVE = { pickups: 1, enemies: 7, shots: 3, bombs: 2, pops: 2, ship: 1, tierC: 2, beams: 1, arcs: 2 } as const;
/** drawImage calls the background makes per frame: the gradient once, each of 3 tiles twice. */
export const BACKGROUND_DRAWS = 7;
