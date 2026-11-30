// ============================================================
// Microbe Patrol (invaders) — what each level is, and the ladder.
// Two specs, two keys (design-v2-weapons.md 2.3 and 4.4):
//  * levelSpec(level): bombs, sway, descent and flight. L1-L2 static, no
//    bombs · L3 slow sway, the waves fly in · L4 faster · L5 row 0 throws
//    toxin · L6+ the formation steps down (at most DESCEND_STEP_MAX), bombs
//    faster and more often · L7 row 1 drops · L10 the drops aim at the ship ·
//    the pressure (sway, bombs, flight) stops growing at PRESSURE_CAP_LEVEL
//    (v4: 16); every level past LEVEL_CAP plays like LEVEL_CAP.
//  * rungSpec(rung): which invaders come, in which waves (ladder.ts). The
//    rung follows the loadout's firepower (levelPlan.ts); a tier's HP never
//    changes with either key (the hits rule).
// Every spec is built once at module load and frozen: both are read on
// every simulation tick and must not allocate. A bad ladder token throws
// here, at import.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { BombKind, BubbleSize, EnemyTier, LoopPathId } from './types';
import { ENEMY_TIERS } from './types';
import { LADDER_SOURCE } from './ladder';
import {
    LEVEL_CAP, PRESSURE_CAP_LEVEL, BUBBLE_HP, ENEMY_HP, FORMATION_COLS, MAX_FORMATION_ROWS,
    SWAY_SPEED_L3, SWAY_SPEED_L4, SWAY_SPEED_L5, SWAY_SPEED_GROWTH,
    DESCEND_FIRST_LEVEL, DESCEND_STEP_START, DESCEND_STEP_GROWTH, DESCEND_STEP_MAX,
    BOMB_FIRST_LEVEL, DROP_FIRST_LEVEL, AIMED_DROP_FIRST_LEVEL, BOMB_SPEED_START, BOMB_SPEED_GROWTH,
    BOMB_INTERVAL_MIN_START, BOMB_INTERVAL_MAX_START, BOMB_INTERVAL_SHRINK, BOMB_INTERVAL_FLOOR,
    BOMB_INTERVAL_MIN_SPREAD,
    FLIGHT_FIRST_LEVEL, FLIGHT_LOOPS, TWO_LAPS_FROM_LEVEL,
    PATH_SPEED_START, PATH_SPEED_GROWTH, PATH_SPEED_MAX, HOOK_SPEED_START, HOOK_SPEED_GROWTH, HOOK_SPEED_MAX,
    DIVE_FRAMES_START, DIVE_FRAMES_SHRINK, DIVE_FRAMES_MIN,
} from './config';

// ---- The ladder ---------------------------------------------------------

/** One formation row: FORMATION_COLS invaders of `tier`, each in a `bubble` (0 = none). */
export interface WaveRow { readonly tier: EnemyTier; readonly bubble: BubbleSize }
export interface RungSpec {
    readonly rung: number;
    /** Each wave's rows, top first (4 or 5). Every row is 5 invaders alike. 1-6 waves. */
    readonly waves: readonly (readonly WaveRow[])[];
    /** Total HP of the rung, bubbles included: what planRung compares. */
    readonly hp: number;
}

export const LADDER_LENGTH = 26;
const MAX_WAVES_PER_RUNG = 6;
const TOKEN = new RegExp(`^([${ENEMY_TIERS.join('')}])(?:\\+([12]))?$`);

function parseRow(token: string, where: string): WaveRow {
    const m = TOKEN.exec(token);
    const tier = m === null ? undefined : ENEMY_TIERS.find(t => t === m[1]);
    if (m === null || tier === undefined) throw new Error(`ladder.ts ${where}: bad row token "${token}"`);
    const bubble: BubbleSize = m[2] === '2' ? 2 : m[2] === '1' ? 1 : 0;
    return Object.freeze({ tier, bubble });
}

function parseRung(source: readonly string[], rung: number): RungSpec {
    if (source.length < 1 || source.length > MAX_WAVES_PER_RUNG) {
        throw new Error(`ladder.ts rung ${rung}: ${source.length} waves, not 1-${MAX_WAVES_PER_RUNG}`);
    }
    let hp = 0;
    const waves = source.map((text, w) => {
        const tokens = text.split(' ');
        if (tokens.length > MAX_FORMATION_ROWS) {
            throw new Error(`ladder.ts rung ${rung} wave ${w + 1}: ${tokens.length} rows, more than ${MAX_FORMATION_ROWS}`);
        }
        const rows = tokens.map(token => parseRow(token, `rung ${rung} wave ${w + 1}`));
        for (const row of rows) hp += FORMATION_COLS * (ENEMY_HP[row.tier] + BUBBLE_HP[row.bubble]);
        return Object.freeze(rows);
    });
    return Object.freeze({ rung, waves: Object.freeze(waves), hp });
}

if (LADDER_SOURCE.length !== LADDER_LENGTH) {
    throw new Error(`ladder.ts holds ${LADDER_SOURCE.length} rungs, not ${LADDER_LENGTH}`);
}
const RUNGS: readonly RungSpec[] = Object.freeze(LADDER_SOURCE.map((source, i) => parseRung(source, i + 1)));

/** The rung's spec. Clamped to 1..LADDER_LENGTH. Always the same frozen object: no allocation (scanned per tick). */
export function rungSpec(rung: number): RungSpec {
    const whole = Number.isFinite(rung) ? Math.floor(rung) : 1;
    const index = whole < 1 ? 0 : whole > LADDER_LENGTH ? LADDER_LENGTH - 1 : whole - 1;
    return RUNGS[index];
}

// ---- The level ----------------------------------------------------------

/** How a flying level's waves move (section 5.3). Built for levels 3-20 at import. */
export interface FlightSpec {
    /** The loops a wave may fly in on: FLIGHT_LOOPS for this level. One is rolled per wave. */
    readonly loops: readonly LoopPathId[];
    /** Laps of an entry loop: 1, or 2 from TWO_LAPS_FROM_LEVEL. */
    readonly laps: number;
    readonly pathSpeed: number;
    readonly hookSpeed: number;
    /** Frames of hold between two dives. */
    readonly diveFrames: number;
}

export interface LevelSpec {
    /** The level these numbers are for: 1 ... LEVEL_CAP. */
    readonly level: number;
    /** Sideways formation speed, px per frame; 0 = static. */
    readonly swaySpeed: number;
    /** px the formation steps down each time its sway turns round; 0 = never. min(DESCEND_STEP_MAX, 16 + 4 a level from L6). */
    readonly descendStep: number;
    /** The bomb each formation row throws (index = row, top first, length MAX_FORMATION_ROWS), or null (D20). */
    readonly bomberRows: readonly (BombKind | null)[];
    /** Row-1 drops are thrown towards the ship's x (from AIMED_DROP_FIRST_LEVEL). */
    readonly aimedDrops: boolean;
    /** Frames between two bombs of one thrower, rolled in [min, max], at least BOMB_INTERVAL_MIN_SPREAD apart. 0 when nothing throws. */
    readonly bombIntervalMin: number;
    readonly bombIntervalMax: number;
    /** Bomb fall speed, px per frame. */
    readonly bombSpeed: number;
    /** null at L1-L2 (static formation, as before). */
    readonly flight: FlightSpec | null;
}

function swayFor(level: number): number {
    if (level <= 2) return 0;
    if (level === 3) return SWAY_SPEED_L3;
    if (level === 4) return SWAY_SPEED_L4;
    return SWAY_SPEED_L5 + SWAY_SPEED_GROWTH * (level - 5);
}

function descendFor(level: number): number {
    if (level < DESCEND_FIRST_LEVEL) return 0;
    return Math.min(DESCEND_STEP_MAX, DESCEND_STEP_START + DESCEND_STEP_GROWTH * (level - DESCEND_FIRST_LEVEL));
}

/** Row 0 throws toxin from BOMB_FIRST_LEVEL, row 1 drops from DROP_FIRST_LEVEL; the rows below never throw. */
function bomberRowsFor(level: number): readonly (BombKind | null)[] {
    const rows: (BombKind | null)[] = Array.from({ length: MAX_FORMATION_ROWS }, () => null);
    if (level >= BOMB_FIRST_LEVEL) rows[0] = 'toxin';
    if (level >= DROP_FIRST_LEVEL) rows[1] = 'drop';
    return Object.freeze(rows);
}

function bombIntervalFor(start: number, level: number): number {
    if (level < BOMB_FIRST_LEVEL) return 0;
    const shrunk = Math.round(start * BOMB_INTERVAL_SHRINK ** (level - BOMB_FIRST_LEVEL));
    return Math.max(BOMB_INTERVAL_FLOOR, shrunk);
}

/** px/f to one decimal: 2.6 + 0.1 × 4 is 3.0000000000000004 in floating point, and table 5.3 says 3.0. */
const tenths = (value: number): number => Math.round(value * 10) / 10;

function flightFor(level: number): FlightSpec | null {
    if (level < FLIGHT_FIRST_LEVEL) return null;
    const steps = level - FLIGHT_FIRST_LEVEL;
    const lastLoops = FLIGHT_LOOPS.length - 1;
    return Object.freeze({
        loops: Object.freeze(FLIGHT_LOOPS[steps < lastLoops ? steps : lastLoops].slice()),
        laps: level >= TWO_LAPS_FROM_LEVEL ? 2 : 1,
        pathSpeed: tenths(Math.min(PATH_SPEED_MAX, PATH_SPEED_START + PATH_SPEED_GROWTH * steps)),
        hookSpeed: tenths(Math.min(HOOK_SPEED_MAX, HOOK_SPEED_START + HOOK_SPEED_GROWTH * steps)),
        diveFrames: Math.max(DIVE_FRAMES_MIN, DIVE_FRAMES_START - DIVE_FRAMES_SHRINK * steps),
    });
}

function buildSpec(level: number): LevelSpec {
    // The pressure's own level: past PRESSURE_CAP_LEVEL the waves move and bomb as there (v4).
    const p = Math.min(level, PRESSURE_CAP_LEVEL);
    const bombs = level >= BOMB_FIRST_LEVEL;
    const bombIntervalMin = bombIntervalFor(BOMB_INTERVAL_MIN_START, p);
    // Never narrower than the spread: both ends at the floor rolled every thrower the same wait.
    const bombIntervalMax = bombs
        ? Math.max(bombIntervalFor(BOMB_INTERVAL_MAX_START, p), bombIntervalMin + BOMB_INTERVAL_MIN_SPREAD)
        : 0;
    return Object.freeze({
        level,
        swaySpeed: swayFor(p),
        descendStep: descendFor(p),
        bomberRows: bomberRowsFor(level),
        aimedDrops: level >= AIMED_DROP_FIRST_LEVEL,
        bombIntervalMin,
        bombIntervalMax,
        bombSpeed: bombs ? BOMB_SPEED_START + BOMB_SPEED_GROWTH * (p - BOMB_FIRST_LEVEL) : 0,
        flight: flightFor(p),
    });
}

const SPECS: readonly LevelSpec[] = Object.freeze(
    Array.from({ length: LEVEL_CAP }, (_, i) => buildSpec(i + 1)),
);

/**
 * The spec of a level. Levels past LEVEL_CAP play like LEVEL_CAP; anything
 * below 1, fractional or not a finite number reads as a whole level >= 1.
 * Always the same frozen object for the same level: no allocation.
 */
export function levelSpec(level: number): LevelSpec {
    const whole = Number.isFinite(level) ? Math.floor(level) : 1;
    const index = whole < 1 ? 0 : whole > LEVEL_CAP ? LEVEL_CAP - 1 : whole - 1;
    return SPECS[index];
}
