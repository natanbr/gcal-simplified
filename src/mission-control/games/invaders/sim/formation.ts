// ============================================================
// Microbe Patrol (invaders) — the invader formation.
// One offset moves the whole grid of the wave on screen (5 columns, 4 or 5
// rows): it sways between ±SWAY_RANGE and, from L6, steps down each time
// the sway turns round, never while a wave is still flying in (D22). Each
// holding invader sits at its grid home plus that offset; one flying a
// path (WP3b) keeps its own position. The offset carries across waves.
// Per-tick code: no allocation here (sim-boundary.test.ts).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { World } from '../types';
import type { LevelSpec, WaveRow } from '../levels';
import { rungSpec } from '../levels';
import {
    FORMATION_LEFT_X, FORMATION_PITCH, FORMATION_RETREAT, FORMATION_TOP_Y, FORMATION_TOP_Y_5,
    MAX_FORMATION_ROWS, SWAY_RANGE,
} from '../config';

/** The rows of the wave on screen, top first (its index clamped to the rung's waves). */
export function waveRows(world: World): readonly WaveRow[] {
    const waves = rungSpec(world.rung).waves;
    const w = world.wave > 0 ? (world.wave < waves.length ? world.wave : waves.length - 1) : 0;
    return waves[w];
}

export function homeX(col: number): number {
    return FORMATION_LEFT_X + col * FORMATION_PITCH;
}

/** Home y of `row` in the wave on screen: a 5-row wave starts at FORMATION_TOP_Y_5 (100), a 4-row one at FORMATION_TOP_Y (170). */
export function homeY(world: World, row: number): number {
    const top = waveRows(world).length >= MAX_FORMATION_ROWS ? FORMATION_TOP_Y_5 : FORMATION_TOP_Y;
    return top + row * FORMATION_PITCH;
}

/** Puts every live, holding invader at its home plus the formation offset. A flying one keeps its place (D33). */
export function placeFormation(world: World): void {
    const f = world.formation;
    const top = homeY(world, 0);
    for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (!e.active || e.flight !== 'hold') continue;
        e.x = homeX(e.col) + f.offsetX;
        e.y = top + e.row * FORMATION_PITCH + f.offsetY;
    }
}

export function moveFormation(world: World, spec: LevelSpec): void {
    const f = world.formation;
    if (spec.swaySpeed > 0) {
        const step = world.entering ? 0 : spec.descendStep;
        f.offsetX += f.dir * spec.swaySpeed;
        if (f.offsetX >= SWAY_RANGE) {
            f.offsetX = SWAY_RANGE;
            f.dir = -1;
            f.offsetY += step;
        } else if (f.offsetX <= -SWAY_RANGE) {
            f.offsetX = -SWAY_RANGE;
            f.dir = 1;
            f.offsetY += step;
        }
    }
    placeFormation(world);
}

/** After the formation reached the ship: it backs off FORMATION_RETREAT, never above home (damage done stays done). */
export function retreatFormation(world: World): void {
    const f = world.formation;
    f.offsetY = f.offsetY > FORMATION_RETREAT ? f.offsetY - FORMATION_RETREAT : 0;
    placeFormation(world);
}
