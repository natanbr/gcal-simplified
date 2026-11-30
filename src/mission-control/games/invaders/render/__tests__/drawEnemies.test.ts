// Microbe Patrol — the invaders as drawn (design-v2-weapons.md section 8, "Canvas"): the plain, flash and
// iced frames, the bubble over a shielded germ, the carrier's gold ring with the same bob, and the
// 3-segment health bar on tiers C, E and G.
import { describe, expect, it } from 'vitest';
import type { Enemy, EnemyTier, World } from '../../types';
import { frameOf, type Atlas } from '../atlas';
import { drawEnemies, drawHealthBars, ENEMY_BOB_PX } from '../drawEnemies';
import { resolveFrames } from '../renderer';
import {
    BUBBLE_SPRITES, CARRIER_RING_SPRITE, ENEMY_FLASH_SPRITE, ENEMY_ICED_SPRITE, ENEMY_SPRITE, type SpriteId,
} from '../spriteIds';
import { createView, fitView } from '../view';
import { fakeAtlas, populatedWorld, recordingPaint2D, type Recorder } from './mockCanvas';

const atlas: Atlas = fakeAtlas();
const fr = resolveFrames(atlas);

function view() {
    const v = createView();
    fitView(v, 600, 800);
    return v;
}

/** A world with one active invader at (300, 300), standing still for the bob (frame 0, col 0, row 0). */
function oneEnemy(patch: Partial<Enemy>): World {
    const world = populatedWorld();
    for (const e of world.enemies) e.active = false;
    Object.assign(world.enemies[0], { active: true, tier: 'C', col: 0, row: 0, x: 300, y: 300, hitFlash: 0, frozen: 0 }, patch);
    world.frame = 0;
    return world;
}

/** The sprites drawn, by id, in order. */
function drawn(rec: Recorder): SpriteId[] {
    const byCorner = new Map<string, SpriteId>();
    for (const [id, f] of atlas.frames) byCorner.set(`${f.sx},${f.sy}`, id);
    return rec.calls.filter(c => c.name === 'drawImage').map(c => byCorner.get(`${c.args[1]},${c.args[2]}`) ?? 'life');
}

function draw(world: World) {
    const { ctx, rec } = recordingPaint2D();
    drawEnemies(ctx, view(), fr, world);
    return rec;
}

describe('drawEnemies — which frame', () => {
    it('plain, flashing (hit) and iced (Freeze) each draw their own frame; a hit flash wins over the ice', () => {
        for (const tier of ['A', 'B', 'C', 'D', 'E', 'G'] as const) {
            expect(drawn(draw(oneEnemy({ tier })))).toEqual([ENEMY_SPRITE[tier]]);
            expect(drawn(draw(oneEnemy({ tier, hitFlash: 3 })))).toEqual([ENEMY_FLASH_SPRITE[tier]]);
            expect(drawn(draw(oneEnemy({ tier, frozen: 120 })))).toEqual([ENEMY_ICED_SPRITE[tier]]);
            expect(drawn(draw(oneEnemy({ tier, frozen: 120, hitFlash: 1 })))).toEqual([ENEMY_FLASH_SPRITE[tier]]);
        }
    });

    it('draws nothing for an inactive invader', () => {
        const world = oneEnemy({});
        world.enemies[0].active = false;
        expect(draw(world).calls).toEqual([]);
    });
});

describe('drawEnemies — bubbles and the carrier ring', () => {
    it('a germ with shield left wears its bubble over it: a thin one for size 1, a thick double one for size 2', () => {
        expect(drawn(draw(oneEnemy({ tier: 'E', bubble: 1, shield: 2 })))).toEqual([ENEMY_SPRITE.E, BUBBLE_SPRITES[0]]);
        expect(drawn(draw(oneEnemy({ tier: 'G', bubble: 2, shield: 0.5 })))).toEqual([ENEMY_SPRITE.G, BUBBLE_SPRITES[1]]);
    });

    it('a popped bubble (shield 0) is gone, and a germ that never had one shows none', () => {
        expect(drawn(draw(oneEnemy({ tier: 'E', bubble: 2, shield: 0 })))).toEqual([ENEMY_SPRITE.E]);
        expect(drawn(draw(oneEnemy({ tier: 'E', bubble: 0, shield: 3 })))).toEqual([ENEMY_SPRITE.E]);
    });

    it('a carrier wears the gold ring on top of everything; it goes when the mark moves on', () => {
        expect(drawn(draw(oneEnemy({ tier: 'C', carrier: true, bubble: 1, shield: 2 }))))
            .toEqual([ENEMY_SPRITE.C, BUBBLE_SPRITES[0], CARRIER_RING_SPRITE]);
        expect(drawn(draw(oneEnemy({ tier: 'C', carrier: false })))).toEqual([ENEMY_SPRITE.C]);
    });

    it('the bubble and the ring bob with their germ', () => {
        const world = oneEnemy({ tier: 'C', carrier: true, bubble: 1, shield: 2 });
        world.frame = Math.PI / 2 / 0.06; // the bob at its peak: +ENEMY_BOB_PX
        const rec = draw(world);
        const tops = rec.calls.filter(c => c.name === 'drawImage').map(c => Number(c.args[6]));
        const ids: SpriteId[] = [ENEMY_SPRITE.C, BUBBLE_SPRITES[0], CARRIER_RING_SPRITE];
        expect(tops).toEqual(ids.map(id => 300 + ENEMY_BOB_PX + frameOf(atlas, id).oy));
    });
});

describe('drawHealthBars — tiers C, E and G', () => {
    function bars(tiers: readonly EnemyTier[]) {
        const world = populatedWorld();
        tiers.forEach((tier, i) => Object.assign(world.enemies[i], { active: true, tier, hp: 4, maxHp: 8, x: 100 + i * 85, y: 300 }));
        for (let i = tiers.length; i < world.enemies.length; i++) world.enemies[i].active = false;
        const { ctx, rec } = recordingPaint2D();
        drawHealthBars(ctx, view(), world);
        return rec.calls.filter(c => c.name === 'fillRect');
    }

    it('draws a track and 3 segments for each C, E and G, none for A, B or D', () => {
        expect(bars(['A', 'B', 'D'])).toEqual([]);
        expect(bars(['C', 'E', 'G'])).toHaveLength(3 * 4);
        expect(bars(['A', 'E', 'B'])).toHaveLength(4);
    });

    it('sits each bar above its own sprite', () => {
        for (const tier of ['C', 'E', 'G'] as const) {
            const [track] = bars([tier]);
            const top = 300 + frameOf(atlas, ENEMY_SPRITE[tier]).oy;
            expect(Number(track.args[1]) + Number(track.args[3]), tier).toBeLessThanOrEqual(top + 4);
            expect(Number(track.args[1]), tier).toBeGreaterThanOrEqual(top - 20);
        }
    });
});
