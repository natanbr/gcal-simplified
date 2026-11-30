// ============================================================
// Microbe Patrol — the firepower score of a loadout (pure)
// FP = expected damage per second on the typical static formation
// (design-v2-weapons.md 4.1): bullet + missile + electric + laser.
// The hit tables are frozen literals, measured by the v4 model's sampling
// (review-model-v4.mjs: bolts 20° apart, the laser fan 4°, the rocket blast
// as v3); a family not owned adds 0. levelPlan.ts compares FP with FP_REF
// to pick the level's rung. Never called per tick.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { WeaponId, WeaponLevels } from './types';
import {
    BULLET_POWER, DRILL_PERIOD, ELECTRIC_INTERVAL, ELECTRIC_STRENGTH, LASER_INTERVAL, LASER_PULSE,
    MISSILE_DAMAGE, MISSILE_INTERVAL, VOLLEY_INTERVAL,
} from './config';
import { stageOf, weaponMax, type WeaponStage } from './weaponTree';

/** Germs hit per volley of 1-4 bolts 20° apart: [bolts - 1][passes 0..3] (a drill volley's bolts pass the Drill level). */
const BULLET_HITS = [
    [1, 1.78, 2.33, 2.66], [1.21, 2.21, 2.94, 3.17], [2.08, 3.73, 4.83, 5.46], [2.04, 3.66, 4.75, 5.2],
] as const;
/** Germs inside the laser strips per pulse: [beams - 1]. */
const LASER_HITS = [2.76, 5.52, 6.18] as const;
/** Germs struck by one discharge: [jumps 0..3]. */
const ELECTRIC_STRUCK = [1, 1.91, 2.74, 3.49] as const;
/** Damage units per volley at damage 1 (a direct hit 1, each germ in the blast 0.5): [rockets - 1][unguided, aim]. */
const MISSILE_UNITS = [[1.79, 1.66], [2.35, 3.66], [4.14, 5.77]] as const;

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
    // DRILL_PERIOD - 1 plain volleys, then one drill volley.
    const hits = (BULLET_HITS[n - 1][0] * (DRILL_PERIOD - 1) + BULLET_HITS[n - 1][k]) / DRILL_PERIOD;
    const bullet = (PER_SECOND / VOLLEY_INTERVAL[c - 1][n - 1]) * BULLET_POWER[c - 1] * hits;

    const m = stage(weapons, 'missile');
    const missile = m.main === 0
        ? 0
        : (PER_SECOND / MISSILE_INTERVAL[m.main - 1]) * MISSILE_DAMAGE * MISSILE_UNITS[m.main - 1][m.sub >= 1 ? 1 : 0];

    const e = stage(weapons, 'electric');
    const electric = e.main === 0 ? 0 : (PER_SECOND / ELECTRIC_INTERVAL) * ELECTRIC_STRENGTH[e.main - 1] * ELECTRIC_STRUCK[e.sub];

    const l = stage(weapons, 'laser');
    const beams = 1 + l.sub;
    const laser = l.main === 0 ? 0 : (PER_SECOND / LASER_INTERVAL[beams - 1]) * LASER_PULSE[l.main - 1] * LASER_HITS[beams - 1];

    return { bullet, missile, electric, laser };
}

/** The loadout's firepower score (FP): base cannon 3.33, all 26 steps 30.10 (the v4 model's 30.40, at fractional intervals). */
export function firepower(weapons: Readonly<WeaponLevels>): number {
    const p = firepowerParts(weapons);
    return p.bullet + p.missile + p.electric + p.laser;
}
