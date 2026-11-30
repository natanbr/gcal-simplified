// ============================================================
// Microbe Patrol — per-frame invader drawing
// Each invader is its body (the hit-flash frame while it flashes, else
// the iced frame while a Freeze missile holds its bombs, else its own),
// then its bubble while the shield holds, then the carrier's gold ring:
// all three with the same idle bob. Then the 3-segment health bar of
// tiers C, E and G (design-v2-weapons.md section 8, "Canvas").
// Per-frame like drawEntities.ts: arithmetic, index loops and Paint2D
// calls only; render-boundary.test.ts reads this whole file.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { Enemy, EnemyTier, World } from '../types';
import { blit, rect, type Frames } from './drawEntities';
import { PALETTE } from './palette';
import type { Paint2D, View } from './view';

/** The 3-segment health bar (hp-bar-c in the mockup), relative to the enemy centre, world px; its top is per tier. */
const HP_BAR = { x: -26, w: 52, h: 12, segments: 3, segX: -22, segDown: 4, segW: 12, segH: 4, segStep: 16 } as const;
/** The tiers that wear a bar, and its top: just above each sprite's top (C's from the mockup). */
const HP_BAR_TOP: Readonly<Partial<Record<EnemyTier, number>>> = { C: -50, E: -52, G: -52 };
/** Idle bob of the invaders, world px (renderer-only; the simulation's positions are untouched). */
export const ENEMY_BOB_PX = 2;
const BOB_RATE = 0.06;

function enemyBob(frame: number, e: Enemy): number {
    return ENEMY_BOB_PX * Math.sin(frame * BOB_RATE + e.col * 0.9 + e.row * 1.7);
}

/** Lit segments of the bar: hp as a share of maxHp, rounded up, 0 to 3. */
export function filledSegments(hp: number, maxHp: number): number {
    if (!(maxHp > 0)) return 0;
    const n = Math.ceil((hp / maxHp) * HP_BAR.segments - 1e-9);
    if (n > HP_BAR.segments) return HP_BAR.segments;
    return n > 0 ? n : 0;
}

export function drawEnemies(ctx: Paint2D, view: View, fr: Frames, world: World): void {
    const enemies = world.enemies;
    for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (!e.active) continue;
        const y = e.y + enemyBob(world.frame, e);
        const body = e.hitFlash > 0 ? fr.enemyFlash[e.tier] : e.frozen > 0 ? fr.enemyIced[e.tier] : fr.enemy[e.tier];
        blit(ctx, view, fr.image, body, e.x, y);
        if (e.shield > 0 && e.bubble > 0) blit(ctx, view, fr.image, fr.bubble[e.bubble - 1], e.x, y);
        if (e.carrier) blit(ctx, view, fr.image, fr.ring, e.x, y);
    }
}

/** The bar's top for an active invader that wears one, else undefined. */
function barTop(e: Enemy): number | undefined {
    return e.active ? HP_BAR_TOP[e.tier] : undefined;
}

/** Any invader wearing a bar. Before level 3 there is none, and the bar pass then does nothing. */
function anyBarred(enemies: readonly Enemy[]): boolean {
    for (let i = 0; i < enemies.length; i++) if (barTop(enemies[i]) !== undefined) return true;
    return false;
}

/** Three passes (track, lit, unlit) so the fill colour changes 3 times a frame, not 3 times an enemy. */
export function drawHealthBars(ctx: Paint2D, view: View, world: World): void {
    const enemies = world.enemies;
    if (!anyBarred(enemies)) return;
    ctx.fillStyle = PALETTE.ink;
    for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        const top = barTop(e);
        if (top !== undefined) rect(ctx, view, e.x + HP_BAR.x, e.y + enemyBob(world.frame, e) + top, HP_BAR.w, HP_BAR.h);
    }
    for (let pass = 0; pass < 2; pass++) {
        ctx.fillStyle = pass === 0 ? PALETTE.hpFull : PALETTE.hpEmpty;
        for (let i = 0; i < enemies.length; i++) {
            const e = enemies[i];
            const top = barTop(e);
            if (top === undefined) continue;
            const lit = filledSegments(e.hp, e.maxHp);
            const y = e.y + enemyBob(world.frame, e) + top + HP_BAR.segDown;
            for (let s = 0; s < HP_BAR.segments; s++) {
                if ((s < lit) === (pass === 0)) rect(ctx, view, e.x + HP_BAR.segX + s * HP_BAR.segStep, y, HP_BAR.segW, HP_BAR.segH);
            }
        }
    }
}
