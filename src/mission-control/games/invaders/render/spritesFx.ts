// ============================================================
// Microbe Patrol — pop animations (flat starbursts) and the flight cues
// Source: fx-pop in docs/tasks/space-invaders/mockups/theme-microbe-patrol.svg
// (a gold spark, a pearl spark turned 22.5°, gold and pink dots). The
// mockup's pop is frame 2 of the small pop; the other frames grow into
// it and fade out of it. The big pop (the ship is hit) is the same
// burst 1.5x larger with a ring of the ship's mint and teal.
// The flight cues (design-v2-weapons.md 5.6, drawn by drawPaths.ts): a
// pearl dot for a loop's preview, a red dot for the hook's, a red wall
// chevron, and a mint arrow pointing at the safe lane (shape, not only
// colour, tells the child where to go).
// A canvas draw palette (CLAUDE.md → Styling): these colours reach the
// screen only through atlas.ts, which rasterises them into a canvas.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { art, box, type SpriteArt } from './spriteSvg';
import { SPARK_DEF } from './spritesItems';

const GOLD = '#FFD84A';
const PEARL = '#FFF4F8';
const PINK = '#FF77B0';
const MINT = '#62F5D2';
const TEAL = '#29C6B7';
/** The hook's warning red (the health bar's), and the ink outline every sprite shares. */
const RED = '#FF5470';
const INK = '#21092B';

/** fx-pop's dots, at the peak frame. */
const GOLD_DOTS: ReadonlyArray<readonly [number, number]> = [[27, -8], [-25, -12], [-9, 27], [15, 25], [3, -28]];
const PINK_DOTS: ReadonlyArray<readonly [number, number]> = [[-27, 10], [26, 14]];

interface Burst {
    /** Scale of the gold spark (radius 6 at 1), its turn in degrees, its opacity. */
    gold: number; goldTurn: number; goldOpacity: number;
    /** Scale of the pearl spark (0 = none), turn, opacity. */
    pearl: number; pearlTurn: number; pearlOpacity: number;
    /** How far out the dots are (1 = the mockup), their radius scale (0 = none), opacity. */
    dotsOut: number; dotSize: number; dotOpacity: number;
}

const SMALL_BURSTS: readonly Burst[] = [
    { gold: 1.4, goldTurn: 0, goldOpacity: 1, pearl: 0.9, pearlTurn: 22.5, pearlOpacity: 1, dotsOut: 0, dotSize: 0, dotOpacity: 0 },
    { gold: 2.4, goldTurn: 0, goldOpacity: 1, pearl: 1.6, pearlTurn: 22.5, pearlOpacity: 1, dotsOut: 0.55, dotSize: 0.85, dotOpacity: 1 },
    { gold: 3.1, goldTurn: 0, goldOpacity: 1, pearl: 1.9, pearlTurn: 22.5, pearlOpacity: 1, dotsOut: 1, dotSize: 1, dotOpacity: 1 },
    { gold: 2.5, goldTurn: 11.25, goldOpacity: 0.7, pearl: 1.1, pearlTurn: 33.75, pearlOpacity: 0.8, dotsOut: 1.2, dotSize: 0.85, dotOpacity: 0.9 },
    { gold: 1.5, goldTurn: 22.5, goldOpacity: 0.4, pearl: 0, pearlTurn: 0, pearlOpacity: 0, dotsOut: 1.38, dotSize: 0.62, dotOpacity: 0.55 },
];

const num = (v: number): string => String(Math.round(v * 100) / 100);

function spark(fill: string, scale: number, turn: number, opacity: number): string {
    if (scale <= 0 || opacity <= 0) return '';
    const rotate = turn === 0 ? '' : `rotate(${num(turn)}) `;
    return `<use href="#sp" transform="${rotate}scale(${num(scale)})" fill="${fill}" opacity="${num(opacity)}"/>`;
}

function dots(points: ReadonlyArray<readonly [number, number]>, out: number, r: number, fill: string, opacity: number): string {
    if (out <= 0 || r <= 0) return '';
    const circles = points.map(([x, y]) => `<circle cx="${num(x * out)}" cy="${num(y * out)}" r="${num(r)}"/>`).join('');
    return `<g fill="${fill}" opacity="${num(opacity)}">${circles}</g>`;
}

function burstMarkup(b: Burst): string {
    return (
        spark(GOLD, b.gold, b.goldTurn, b.goldOpacity) +
        spark(PEARL, b.pearl, b.pearlTurn, b.pearlOpacity) +
        dots(GOLD_DOTS, b.dotsOut, 2.3 * b.dotSize, GOLD, b.dotOpacity) +
        dots(PINK_DOTS, b.dotsOut, 1.6 * b.dotSize, PINK, b.dotOpacity)
    );
}

/** Small pop (an invader): 5 frames, ±42 px. */
export const POP_SMALL_FRAMES: readonly SpriteArt[] = SMALL_BURSTS.map(b =>
    art(box(-42, -42, 42, 42), `<g stroke="none">${burstMarkup(b)}</g>`, SPARK_DEF));

/** Radius of the big pop's mint/teal ring per frame (0 = no ring yet). */
const RING_OUT: readonly number[] = [0, 22, 34, 42, 48];
const RING_SIZE: readonly number[] = [0, 2.6, 3, 2.4, 1.6];

function ring(out: number, r: number, opacity: number): string {
    if (out <= 0) return '';
    const mint: string[] = [];
    const teal: string[] = [];
    for (let i = 0; i < 8; i++) {
        const turn = ((i * 45 + 22.5) * Math.PI) / 180;
        const circle = `<circle cx="${num(Math.sin(turn) * out)}" cy="${num(-Math.cos(turn) * out)}" r="${num(r)}"/>`;
        (i % 2 === 0 ? mint : teal).push(circle);
    }
    return `<g fill="${MINT}" opacity="${num(opacity)}">${mint.join('')}</g><g fill="${TEAL}" opacity="${num(opacity)}">${teal.join('')}</g>`;
}

/** Big pop (the ship is hit): 5 frames, ±63 px. */
export const POP_BIG_FRAMES: readonly SpriteArt[] = SMALL_BURSTS.map((b, i) =>
    art(box(-63, -63, 63, 63),
        `<g stroke="none"><g transform="scale(1.5)">${burstMarkup(b)}</g>${ring(RING_OUT[i], RING_SIZE[i], b.goldOpacity)}</g>`,
        SPARK_DEF));

// ---- The flight cues ----------------------------------------------------

/** A dot of a loop's preview (drawn at half alpha). */
export const PATH_DOT: SpriteArt = art(box(-4, -4, 4, 4), `<circle r="3" fill="${PEARL}"/>`);
/** A dot of the hook's preview, in the warning colour. */
export const HOOK_DOT: SpriteArt = art(box(-6, -6, 6, 6), `<circle r="4" fill="${RED}" stroke="${INK}" stroke-width="1.5"/>`);
/** A chevron at the top of the hook's wall, pointing down it. */
export const CHEVRON: SpriteArt = art(box(-17, -11, 17, 11),
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M-12 -6 L0 6 L12 -6" stroke="${INK}" stroke-width="9"/>` +
    `<path d="M-12 -6 L0 6 L12 -6" stroke="${RED}" stroke-width="5"/></g>`);
/** The arrow above the ship, pointing right at the safe lane (the left one is this turned 180°). */
export const ARROW_RIGHT: SpriteArt = art(box(-23, -17, 23, 17),
    `<path d="M-20 -6 H4 V-14 L20 0 L4 14 V6 H-20 Z" fill="${MINT}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`);
