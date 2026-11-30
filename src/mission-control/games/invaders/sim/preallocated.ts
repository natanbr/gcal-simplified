// ============================================================
// Microbe Patrol (invaders) — everything the per-tick code needs that
// would otherwise be allocated inside step(): built ONCE, at module load.
//  * Signals are frozen and shared, so the hook may keep a reference to
//    one forever and the sim can never change it under its feet.
//  * CHAIN_SCRATCH and AIM_SCRATCH are transient buffers: their contents
//    mean nothing between two calls (they never carry state from one
//    tick, or one world, to the next; the interleaved-worlds test pins that).
//  * STAGE_MAIN / STAGE_SUB: the main and sub steps each weapon level has
//    reached, read from WEAPON_TRACK. The sim's copy of weaponTree.stageOf
//    (weaponTree.test.ts pins that the two agree at every level).
// This file holds constants only, no functions: sim-boundary.test.ts lets
// it allocate because nothing here runs per tick.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { CapsuleKind, TrackStep, WeaponId, WorldSignal } from '../types';
import { WEAPON_IDS, WEAPON_TRACK } from '../types';
import { MAX_CHAIN, MAX_LIVES, MAX_MISSILES } from '../config';

export const LEVEL_CLEAR_SIGNAL: WorldSignal = Object.freeze({ type: 'level-clear' });
export const LIVES_OUT_SIGNAL: WorldSignal = Object.freeze({ type: 'lives-out' });

export const PICKUP_SIGNALS: Readonly<Record<CapsuleKind, WorldSignal>> = Object.freeze({
    cannon: Object.freeze({ type: 'pickup', capsule: 'cannon' }),
    split: Object.freeze({ type: 'pickup', capsule: 'split' }),
    pierce: Object.freeze({ type: 'pickup', capsule: 'pierce' }),
    missile: Object.freeze({ type: 'pickup', capsule: 'missile' }),
    electric: Object.freeze({ type: 'pickup', capsule: 'electric' }),
    laser: Object.freeze({ type: 'pickup', capsule: 'laser' }),
    star: Object.freeze({ type: 'pickup', capsule: 'star' }),
});

/** Index = lives left (1 ... MAX_LIVES - 1); index 0 is unused (that is lives-out). */
export const LIFE_LOST_SIGNALS: readonly WorldSignal[] = Object.freeze(
    Array.from({ length: MAX_LIVES }, (_, livesLeft): WorldSignal =>
        Object.freeze({ type: 'life-lost', livesLeft })),
);

/** Enemy indices of the electric chain being built (see electric.ts). */
export const CHAIN_SCRATCH = new Int16Array(MAX_CHAIN);
/** Enemy indices an Aim volley picks at launch, nearest first (see missiles.ts). */
export const AIM_SCRATCH = new Int16Array(MAX_MISSILES);

// Index = weapon level 0..WEAPON_TRACK[id].length. Int8Arrays cannot be frozen: the records are, and
// nothing in the sim writes them (sim-boundary.test.ts scans every per-tick file).
const stageMain: Record<WeaponId, Int8Array> = {
    cannon: new Int8Array(WEAPON_TRACK.cannon.length + 1),
    split: new Int8Array(WEAPON_TRACK.split.length + 1),
    pierce: new Int8Array(WEAPON_TRACK.pierce.length + 1),
    missile: new Int8Array(WEAPON_TRACK.missile.length + 1),
    electric: new Int8Array(WEAPON_TRACK.electric.length + 1),
    laser: new Int8Array(WEAPON_TRACK.laser.length + 1),
};
const stageSub: Record<WeaponId, Int8Array> = {
    cannon: new Int8Array(WEAPON_TRACK.cannon.length + 1),
    split: new Int8Array(WEAPON_TRACK.split.length + 1),
    pierce: new Int8Array(WEAPON_TRACK.pierce.length + 1),
    missile: new Int8Array(WEAPON_TRACK.missile.length + 1),
    electric: new Int8Array(WEAPON_TRACK.electric.length + 1),
    laser: new Int8Array(WEAPON_TRACK.laser.length + 1),
};
for (const id of WEAPON_IDS) {
    const track: readonly TrackStep[] = WEAPON_TRACK[id];
    let main = 0;
    let sub = 0;
    for (let level = 1; level <= track.length; level++) {
        if (track[level - 1] === 'main') main++;
        else sub++;
        stageMain[id][level] = main;
        stageSub[id][level] = sub;
    }
}
/** STAGE_MAIN[id][level]: the main steps reached (cannon power, split parts - 1, pierce passes, missiles, ...). */
export const STAGE_MAIN: Readonly<Record<WeaponId, Int8Array>> = Object.freeze(stageMain);
/** STAGE_SUB[id][level]: the sub steps reached (missile Aim/Freeze, lightning jumps, extra laser beams). */
export const STAGE_SUB: Readonly<Record<WeaponId, Int8Array>> = Object.freeze(stageSub);
