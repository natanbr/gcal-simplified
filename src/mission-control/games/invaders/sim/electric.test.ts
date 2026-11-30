// Lightning (design-v2-weapons.md D17; v4 numbers, review-brief-v2 7.2). The first
// strike reaches only targetable invaders within ±100 px of the ship's x
// (so a child cannot stand still and zap the whole field); each jump reaches
// 130 px; jumps = the sub level. v4: zap, +1 jump, strength 1.5, +1 jump, +1 jump; every 90 f.
import { describe, it, expect } from 'vitest';
import type { Enemy, World } from '../types';
import { ELECTRIC_INTERVAL, FIRE_PHASE } from '../config';
import { NOSE_Y, emptyWorld, fireNext, put, taken, tick } from '../__tests__/weaponRig';

const MAIN = [1, 1, 2, 2, 2];                    // lightning level 1-5
const JUMPS = [0, 1, 1, 2, 3];
const STRENGTH = [1, 1.5];                       // ELECTRIC_STRENGTH by main step
const MAX = 5;

const discharge = (world: World): void => fireNext(world, ELECTRIC_INTERVAL, FIRE_PHASE.electric);
const arcs = (world: World) => world.arcs.filter(a => a.active);
const struck = (all: readonly Enemy[]): Enemy[] => all.filter(e => taken(e) > 0);

describe('lightning (D17)', () => {
    it('strikes 1 + jumps invaders, each once, with the strength of its main step', () => {
        for (let level = 1; level <= MAX; level++) {
            const world = emptyWorld({ electric: level });
            // A column above the nose, 90 px apart: the strike takes the bottom one, each jump the next one up.
            const column = [600, 510, 420, 330, 240, 150, 60].map((y, i) => put(world, i, 300, y));
            discharge(world);
            const chain = 1 + JUMPS[level - 1];
            expect(struck(column), `electric ${level}`).toEqual(column.slice(0, chain));
            for (const e of struck(column)) expect(taken(e)).toBeCloseTo(STRENGTH[MAIN[level - 1] - 1], 9);
            const drawn = arcs(world);
            expect(drawn).toHaveLength(chain);
            expect([drawn[0].x0, drawn[0].y0]).toEqual([300, NOSE_Y]);
            drawn.forEach((a, i) => {
                expect([a.x1, a.y1]).toEqual([column[i].x, column[i].y]);
                if (i > 0) expect([a.x0, a.y0]).toEqual([drawn[i - 1].x1, drawn[i - 1].y1]);
            });
        }
    });

    it('discharges once every 90 frames, from frame 77 (its phase)', () => {
        const world = emptyWorld({ electric: 1 });
        const e = put(world, 0, 380, 400);      // inside the window, beside the cannon's line
        const frames: number[] = [];
        let before = 0;
        for (let i = 0; i < 300; i++) {
            tick(world);
            if (taken(e) > before) frames.push(world.frame);
            before = taken(e);
        }
        expect(frames).toEqual([77, 167, 257]);
    });

    it('the first strike takes the nearest invader to the nose inside ±100 px of the ship\'s x, never a nearer one outside', () => {
        const world = emptyWorld({ electric: 1 });
        world.ship.x = 300;
        const nearButWide = put(world, 0, 401, 630);
        const edge = put(world, 1, 200, 300);
        const farInside = put(world, 2, 300, 100);
        discharge(world);
        expect(struck([nearButWide, edge, farInside])).toEqual([edge]);
    });

    it('strikes nothing when every invader is outside ±100 px, however near the nose it is', () => {
        const world = emptyWorld({ electric: MAX });
        const sides = [put(world, 0, 199, 640), put(world, 1, 401, 640), put(world, 2, 150, 500), put(world, 3, 450, 500)];
        discharge(world);
        expect(struck(sides)).toEqual([]);
        expect(arcs(world)).toHaveLength(0);
    });

    it('follows the ship: the window is centred on where the ship is when it fires', () => {
        const world = emptyWorld({ electric: 1 });
        const left = put(world, 0, 100, 400);
        const right = put(world, 1, 500, 400);
        world.ship.x = 520;
        discharge(world);
        expect(struck([left, right])).toEqual([right]);
    });

    it('each jump reaches at most 130 px: one at 130 is struck, one at 131 is not', () => {
        const world = emptyWorld({ electric: MAX });
        const first = put(world, 0, 300, 600);
        const at130 = put(world, 1, 300, 470);
        const at131 = put(world, 2, 300, 339);
        discharge(world);
        expect(struck([first, at130, at131])).toEqual([first, at130]);
        expect(arcs(world)).toHaveLength(2);
    });

    it('jumps outside the ±100 px window: only the first strike is held to it', () => {
        const world = emptyWorld({ electric: MAX });
        const chain = [300, 420, 540].map((x, i) => put(world, i, x, 400));
        discharge(world);
        expect(struck(chain)).toEqual(chain);
    });

    it('never strikes, or jumps to, an invader that is not targetable', () => {
        const world = emptyWorld({ electric: MAX });
        const ghostNear = put(world, 0, 300, 620);
        ghostNear.targetable = false;
        const first = put(world, 1, 300, 520);
        const ghostHop = put(world, 2, 300, 430);
        ghostHop.targetable = false;
        const side = put(world, 3, 390, 520);
        discharge(world);
        expect(struck([ghostNear, first, ghostHop, side])).toEqual([first, side]);
        const ends = arcs(world).map(a => [a.x1, a.y1]);
        expect(ends).toEqual([[300, 520], [390, 520]]);
    });

    it('a level-0 lightning never discharges, a nonsense level reads as not owned', () => {
        for (const level of [0, -2, Number.NaN]) {
            const world = emptyWorld({ electric: level });
            const e = put(world, 0, 300, 400);
            for (let i = 0; i < 3; i++) discharge(world);
            expect([taken(e), arcs(world).length]).toEqual([0, 0]);
        }
    });
});
