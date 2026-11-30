// ============================================================
// Microbe Patrol — the weapon tech tree (pure; no React, no DOM)
// A weapon's level is a position on its WEAPON_TRACK (types.ts): each
// level is a main step (its own strength) or a sub step (its add-on).
// This file turns a level into those step counts for the UI and
// firepower.ts. The sim never imports it: it reads the same counts from
// STAGE_MAIN / STAGE_SUB (sim/preallocated.ts), and weaponTree.test.ts
// pins that the two never drift (design-v2-weapons.md 2.4 and 2.5).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { WEAPON_TRACK, type TrackStep, type WeaponId } from './types';

/** Main steps and sub steps a level has reached. Level 0 (not owned) is { main: 0, sub: 0 }. Frozen. */
export interface WeaponStage { readonly main: number; readonly sub: number }

/** The weapon's max level: the length of its track (cannon 5, split 5, pierce 3, missile 7, electric 10, laser 10). */
export function weaponMax(id: WeaponId): number {
    return WEAPON_TRACK[id].length;
}

/** A level read safely: whole, 0..max; not a finite number reads as 0 (not owned), as the sim reads it. */
function clampLevel(id: WeaponId, level: number): number {
    if (!Number.isFinite(level)) return 0;
    const whole = Math.floor(level);
    const max = weaponMax(id);
    return whole < 0 ? 0 : whole > max ? max : whole;
}

/** Index = level 0..max: the steps counted along the track. */
function stagesOf(id: WeaponId): readonly WeaponStage[] {
    const stages: WeaponStage[] = [Object.freeze({ main: 0, sub: 0 })];
    let main = 0;
    let sub = 0;
    for (const step of WEAPON_TRACK[id]) {
        if (step === 'main') main++;
        else sub++;
        stages.push(Object.freeze({ main, sub }));
    }
    return Object.freeze(stages);
}

/** STAGES[id][level], built once: stageOf hands out the same frozen object for the same level. */
const STAGES: Readonly<Record<WeaponId, readonly WeaponStage[]>> = Object.freeze({
    cannon: stagesOf('cannon'),
    split: stagesOf('split'),
    pierce: stagesOf('pierce'),
    missile: stagesOf('missile'),
    electric: stagesOf('electric'),
    laser: stagesOf('laser'),
});

/** The steps a level has reached. The level is clamped to 0..max (a fraction is its whole part). */
export function stageOf(id: WeaponId, level: number): WeaponStage {
    return STAGES[id][clampLevel(id, level)];
}

/** What the next +1 adds: a main or a sub step, or null at the max. */
export function nextStep(id: WeaponId, level: number): TrackStep | null {
    const n = clampLevel(id, level);
    const track: readonly TrackStep[] = WEAPON_TRACK[id];
    return n < track.length ? track[n] : null;
}
