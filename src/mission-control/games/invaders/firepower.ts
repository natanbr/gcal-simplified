// ============================================================
// Microbe Patrol — the firepower score of a loadout (pure)
// FP = expected damage per second on the typical static formation
// (design-v2-weapons.md 4.1): bullet + missile + electric + laser.
// The hit tables are the frozen literals of Appendix B, measured by the
// model's sampling; a family not owned adds 0. levelPlan.ts compares FP
// with FP_REF to pick the level's rung. Never called per tick.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { WeaponId, WeaponLevels } from './types';
import {
    BULLET_POWER, ELECTRIC_INTERVAL, ELECTRIC_STRENGTH, LASER_INTERVAL, LASER_PULSE, LASER_SHARE,
    MISSILE_DAMAGE, MISSILE_INTERVAL, SPLIT_INTERVAL,
} from './config';
import { stageOf, weaponMax, type WeaponStage } from './weaponTree';

/** Germs hit per bullet volley: [parts - 1][pierce 0..3]. */
const BULLET_HITS = [
    [1, 1.78, 2.33, 2.66], [2, 3.56, 4.66, 5.31], [2.32, 3.97, 4.96, 5.45],
    [3.12, 5.17, 6.36, 7], [3.56, 6.15, 7.56, 8.09], [4.32, 7.38, 9.29, 10.18],
] as const;
/** Germs inside the laser strips per pulse: [beams - 1]. */
const LASER_HITS = [2.76, 5.52, 6.18, 7.52, 8.87, 10.66] as const;
/** Germs struck by one discharge: [jumps 0..5]. */
const ELECTRIC_STRUCK = [1, 1.91, 2.74, 3.49, 4.16, 4.77] as const;
/** Damage units per volley at damage 1 (a direct hit 1, each germ in the blast 0.5): [missiles - 1][unguided, aim]. */
const MISSILE_UNITS = [[1.79, 1.66], [2.35, 3.66], [4.14, 5.77], [4.84, 7.95], [6.9, 10.1]] as const;

const PER_SECOND = 60;

export interface FirepowerParts {
    readonly bullet: number;
    readonly missile: number;
    readonly electric: number;
    readonly laser: number;
}

/** A level as the game plays it: whole, 0..max, the cannon at least 1; not a finite number reads as 0. */
function levelOf(weapons: Readonly<WeaponLevels>, id: WeaponId): number {
    const raw = weapons[id];
    const whole = Number.isFinite(raw) ? Math.floor(raw) : 0;
    const floor = id === 'cannon' ? 1 : 0;
    const max = weaponMax(id);
    return whole < floor ? floor : whole > max ? max : whole;
}

const stage = (weapons: Readonly<WeaponLevels>, id: WeaponId): WeaponStage => stageOf(id, levelOf(weapons, id));

/** Each family's share of the loadout's firepower, in damage per second. */
export function firepowerParts(weapons: Readonly<WeaponLevels>): FirepowerParts {
    const c = stage(weapons, 'cannon').main;
    const n = 1 + stage(weapons, 'split').main;
    const k = stage(weapons, 'pierce').main;
    const bullet = (PER_SECOND / SPLIT_INTERVAL[n - 1]) * BULLET_POWER[c - 1] * BULLET_HITS[n - 1][k];

    const m = stage(weapons, 'missile');
    const missile = m.main === 0
        ? 0
        : (PER_SECOND / MISSILE_INTERVAL) * MISSILE_DAMAGE[m.main - 1] * MISSILE_UNITS[m.main - 1][m.sub >= 1 ? 1 : 0];

    const e = stage(weapons, 'electric');
    const electric = e.main === 0 ? 0 : (PER_SECOND / ELECTRIC_INTERVAL) * ELECTRIC_STRENGTH[e.main - 1] * ELECTRIC_STRUCK[e.sub];

    const l = stage(weapons, 'laser');
    const beams = 1 + l.sub;
    const laser = l.main === 0
        ? 0
        : (PER_SECOND / LASER_INTERVAL) * LASER_PULSE[l.main - 1] * LASER_SHARE[beams - 1] * LASER_HITS[beams - 1];

    return { bullet, missile, electric, laser };
}

/** The loadout's firepower score (FP): base cannon 3.33, all 39 steps 119.97 (the model's 119.94). */
export function firepower(weapons: Readonly<WeaponLevels>): number {
    const p = firepowerParts(weapons);
    return p.bullet + p.missile + p.electric + p.laser;
}
