// ============================================================
// Microbe Patrol — the upgrade path (v4, review-brief-v2.md 6.1-6.3)
// One fixed order of the 21 steps that are not the cannon's ("drill
// first"). The base step (1 right, owner 2026-12-01) feeds the cannon
// until it is maxed, then takes the head of the path; 3 right offers the
// first two eligible entries, skipping the weapon that just got its +1.
// Nothing here is random.
// capsuleKindOf runs in the sim (every drop, and when the loadout
// changes under a falling capsule): no allocation in it
// (sim/sim-boundary.test.ts).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { WEAPON_TRACK, type CapsuleKind, type WeaponId, type WeaponLevels } from './types';

/** One step on the path: `weapon` goes from level - 1 to `level`. */
export interface UpgradeStep {
    readonly weapon: Exclude<WeaponId, 'cannon'>;
    readonly level: number;
}

/** Table 6.2, in order. Steps of one weapon are at least 3 positions apart; Split comes at 11 (it changes aiming). */
export const UPGRADE_PATH: readonly UpgradeStep[] = [
    { weapon: 'pierce', level: 1 }, { weapon: 'missile', level: 1 }, { weapon: 'electric', level: 1 },
    { weapon: 'pierce', level: 2 }, { weapon: 'missile', level: 2 }, { weapon: 'laser', level: 1 },
    { weapon: 'electric', level: 2 }, { weapon: 'missile', level: 3 }, { weapon: 'laser', level: 2 },
    { weapon: 'pierce', level: 3 }, { weapon: 'split', level: 1 }, { weapon: 'electric', level: 3 },
    { weapon: 'laser', level: 3 }, { weapon: 'missile', level: 4 }, { weapon: 'electric', level: 4 },
    { weapon: 'split', level: 2 }, { weapon: 'laser', level: 4 }, { weapon: 'missile', level: 5 },
    { weapon: 'electric', level: 5 }, { weapon: 'laser', level: 5 }, { weapon: 'split', level: 3 },
];

/** Not taken yet, and the step before it on the same weapon taken: the weapon is exactly one level below it. */
export function isEligible(owned: Readonly<WeaponLevels>, step: UpgradeStep): boolean {
    return owned[step.weapon] === step.level - 1;
}

/** The pick's cards: the first two eligible entries, in path order, never of `skip` (the weapon the base step just raised). */
export function upgradeWindow(owned: Readonly<WeaponLevels>, skip: WeaponId | null = null): UpgradeStep[] {
    const cards: UpgradeStep[] = [];
    for (const step of UPGRADE_PATH) {
        if (cards.length === 2) break;
        if (step.weapon !== skip && isEligible(owned, step)) cards.push(step);
    }
    return cards;
}

/** The base step, what 1 right gives: the cannon until it is maxed, then the path head's weapon; null once everything is maxed. */
export function mainStepOf(owned: Readonly<WeaponLevels>): WeaponId | null {
    if (owned.cannon < WEAPON_TRACK.cannon.length) return 'cannon';
    for (let i = 0; i < UPGRADE_PATH.length; i++) {
        if (isEligible(owned, UPGRADE_PATH[i])) return UPGRADE_PATH[i].weapon;
    }
    return null;
}

/** The capsule's content and icon (6.5 option A): the base step, or the gold star once everything is maxed. */
export function capsuleKindOf(owned: Readonly<WeaponLevels>): CapsuleKind {
    const main = mainStepOf(owned);
    return main === null ? 'star' : main;
}
