// ============================================================
// Microbe Patrol (invaders) — every tunable, in one place.
// Units: px are world px of the 600x800 field, times are simulation
// frames (60 per second), speeds are px per frame.
// The balance these numbers give is PROVEN by balance.test.ts (a seeded
// bot, cases B1-B10 of design-v2-weapons.md 4.9, measured for v4 in 4.11):
// the base cannon clears L1-L3 and is clearly slower from L8; the typical
// and the maxed loadout clear L8. Retune here, then run that test.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { EnemyTier, FiringWeaponId, LoopPathId } from './types';
import { WORLD_W } from './types';

export const FRAMES_PER_SECOND = 60;

/** Levels are endless, but every level-driven number stops growing here. */
export const LEVEL_CAP = 20;
/**
 * The pressure (sway, bombs, flight) stops growing here (v4): past it only the ladder's HP grows, and
 * the rows that throw and the aimed drops come at their own levels. The level itself still scores.
 */
export const PRESSURE_CAP_LEVEL = 16;

/** Lives a world can hold (the life-lost signals are preallocated up to this). */
export const MAX_LIVES = 9;

/**
 * Play pauses itself (the Paused card: only a touch plays on) after this many frames of play with
 * neither left nor right held: 20 s. Every weapon fires by itself, so a game the child walked away
 * from would play on alone for minutes, its frame loop running all the while (review of 0982653).
 */
export const IDLE_PAUSE_FRAMES = 20 * FRAMES_PER_SECOND;

// ---- Ship -------------------------------------------------------------

/** Centre of the hull. The sprite spans about y-47 (nose) to y+35 (exhaust). */
export const SHIP_Y = 700;
/** Sideways speed while a side is held (360 px/s: the field in under 2 s). */
export const SHIP_SPEED = 6;
/** Half the drawn sprite: wing tip to wing tip is 88 px. Keeps the wings on screen. */
export const SHIP_SPRITE_HALF_W = 44;
export const SHIP_SPRITE_HALF_H = 41;
/**
 * What a bomb or an invader must touch to cost a life: the hull and cockpit
 * only, well inside the sprite. A bomb that grazes a wing is a near miss.
 */
export const SHIP_HIT_HALF_W = 15;
export const SHIP_HIT_HALF_H = 22;
/** What catches a capsule: the whole sprite and a little more (a kid's finger is not precise). */
export const SHIP_CATCH_HALF_W = 46;
export const SHIP_CATCH_HALF_H = 42;
export const SHIP_MIN_X = SHIP_SPRITE_HALF_W;
export const SHIP_MAX_X = WORLD_W - SHIP_SPRITE_HALF_W;
/** Where shots leave the ship, relative to its centre (the nose). */
export const SHIP_NOSE_DY = -40;
/** Frames of invulnerability after a hit or a respawn (2 s). */
export const INVULNERABLE_FRAMES = 2 * FRAMES_PER_SECOND;

// ---- Formation --------------------------------------------------------

export const FORMATION_COLS = 5;
export const FORMATION_ROWS = 4;
/** Distance between neighbouring invaders, both ways. */
export const FORMATION_PITCH = 85;
/** Home x of column 0: the 5 columns are centred on the field (130 ... 470). */
export const FORMATION_LEFT_X = WORLD_W / 2 - ((FORMATION_COLS - 1) * FORMATION_PITCH) / 2;
/** Home y of the top row (rows at 170, 255, 340, 425). */
export const FORMATION_TOP_Y = 170;
/** How far the formation sways either side of home. */
export const SWAY_RANGE = 60;
/** Sway speeds: L3 is slow, L4 faster, L5 on grows by SWAY_SPEED_GROWTH a level. */
export const SWAY_SPEED_L3 = 0.4;
export const SWAY_SPEED_L4 = 0.7;
export const SWAY_SPEED_L5 = 0.8;
export const SWAY_SPEED_GROWTH = 0.06;
/** From this level the formation steps down each time its sway turns round. */
export const DESCEND_FIRST_LEVEL = 6;
export const DESCEND_STEP_START = 16;
export const DESCEND_STEP_GROWTH = 4;
/**
 * The formation has reached the ship's row (a life lost) when its lowest
 * invader's centre gets here: its sprite then touches the ship's nose.
 */
export const FORMATION_REACH_Y = SHIP_Y - 62;
/**
 * After reaching the ship (a life lost) the formation backs off this far,
 * never above home. Two rows, not all the way: a full retreat handed a slow
 * player a fresh descent every life, and the base cannon then cleared L8.
 */
export const FORMATION_RETREAT = 2 * FORMATION_PITCH;

// ---- Invaders (design-v2-weapons.md 2.2) ------------------------------

/** Half the hit box of each tier (square), close to the drawn body. */
export const ENEMY_HALF: Readonly<Record<EnemyTier, number>> = { A: 21, B: 26, C: 24, D: 24, E: 26, G: 30 };
/** HP of each tier at EVERY level: the hits per enemy never change (owner rule, 2026-11-27). */
export const ENEMY_HP: Readonly<Record<EnemyTier, number>> = { A: 1, B: 2, C: 4, D: 3, E: 8, G: 16 };
/** Bubble HP by BubbleSize: none, bubble, big bubble. */
export const BUBBLE_HP: readonly [0, number, number] = [0, 2, 6];
/** Below this an invader counts as dead (fractional damage adds up with rounding error). */
export const HP_EPSILON = 0.001;
/** Score for a kill, multiplied by the (capped) level. */
export const TIER_POINTS: Readonly<Record<EnemyTier, number>> = { A: 10, B: 20, C: 40, D: 50, E: 80, G: 160 };
/** Frames an invader flashes white after a hit. */
export const HIT_FLASH_FRAMES = 6;
/** Top row of a 5-row wave (rows at 100 ... 440). A 4-row wave keeps FORMATION_TOP_Y 170. */
export const FORMATION_TOP_Y_5 = 100;
export const MAX_FORMATION_ROWS = 5;
/** Frames between a cleared wave and the next one flying in. */
export const WAVE_ENTRY_FRAMES = 90;
/** Descent per sway turn: today's 16 + 4 px a level, never more than this. */
export const DESCEND_STEP_MAX = 20;
/** Row 0 throws toxin from BOMB_FIRST_LEVEL (5) and row 1 drops from DROP_FIRST_LEVEL (7). Drops aim at the ship from: */
export const AIMED_DROP_FIRST_LEVEL = 10;
/** An aimed drop's sideways speed, px per frame, at most this either way. */
export const BOMB_AIM_MAX_VX = 1.5;

// ---- Bombs ------------------------------------------------------------

/** Formation row 0 throws toxin bombs from this level (D20: throwers are rows, not tiers). */
export const BOMB_FIRST_LEVEL = 5;
/** Formation row 1 starts dripping toxin drops from this level ("more bombs"). */
export const DROP_FIRST_LEVEL = 7;
export const BOMB_HALF = 9;
/** Bombs leave the thrower this far below its centre. */
export const BOMB_SPAWN_DY = 30;
/** Bomb fall speed at BOMB_FIRST_LEVEL, and its growth per level after. */
export const BOMB_SPEED_START = 2.2;
export const BOMB_SPEED_GROWTH = 0.15;
/** Frames between two bombs of ONE thrower, rolled in [min, max]; both shrink a level. */
export const BOMB_INTERVAL_MIN_START = 240;
export const BOMB_INTERVAL_MAX_START = 420;
export const BOMB_INTERVAL_SHRINK = 0.85;
export const BOMB_INTERVAL_FLOOR = 60;
/**
 * The interval stays at least this wide at every level (max >= min + this). With both ends at
 * the floor every thrower rolled the same wait and they all dropped together, every time.
 */
export const BOMB_INTERVAL_MIN_SPREAD = 30;

// ---- Player shots and weapons ----------------------------------------

export const SHOT_SPEED = 12;
export const SHOT_HALF_W = 5;
export const SHOT_HALF_H = 12;

// The v4 numbers (review-brief-v2 7.2). A table indexed "main - 1" is read with STAGE_MAIN (sim) or
// stageOf (UI). B10: no weapon's damage per hit falls when it is upgraded, so where v3 split a pulse or a
// rocket's damage over more of them, v4 keeps the damage and slows the volley instead.
/** Bolt power by cannon level (6 levels). 1.34 makes C a 3-hit and E a 6-hit germ (table 7.4.2). Every split bolt does it all. */
export const BULLET_POWER: readonly number[] = [1, 1, 1.34, 1.6, 1.6, 2];
/**
 * Frames between two volleys: [cannon level - 1][bolts - 1]. The cannon fires every 18/15/15/15/13/13
 * frames; 2/3/4 bolts slow that by 1.01/1.58/1.44 (rounded to whole frames), so they are worth about
 * 1.2/1.3/1.4 × one bolt and each extra bolt still adds at least 1 % at every Drill level (B7).
 */
export const VOLLEY_INTERVAL: readonly (readonly number[])[] = [
    [18, 18, 28, 26], [15, 15, 24, 22], [15, 15, 24, 22], [15, 15, 24, 22], [13, 13, 21, 19], [13, 13, 21, 19],
];
/** Drawn bullet scale: 0.8 + 0.2 × damage, clamped (renderer only; the hit box never grows). */
export const BULLET_SCALE_MIN = 0.8;
export const BULLET_SCALE_MAX = 1.6;
/** Split: bolts = 1 + split level (2-4), SPLIT_FAN_DEG apart: 3 bolts at 0 and ±20°, 4 at ±10 and ±30° (the drawn bolts go to ±30°). */
export const SPLIT_FAN_DEG = 20;
export const MAX_SPLIT_PARTS = 4;
/** Drill: every DRILL_PERIOD-th volley is a drill volley whose bolts pass the Drill level (1-3) germs; the others pass none. */
export const DRILL_PERIOD = 3;
/**
 * Rockets: count = the main step (1-3), a volley every MISSILE_INTERVAL[count - 1] frames (120 × 1.5 over
 * v3's 1.5/1.4/1.3 a rocket), each rocket MISSILE_DAMAGE at every level. Aim = sub 1, Freeze = sub 2.
 * One rocket flies off the field in about 97 frames, so at 1 rocket a volley there is never a second in the air.
 */
export const MISSILE_INTERVAL: readonly number[] = [120, 129, 138];
export const MISSILE_DAMAGE = 1.5;
export const MISSILE_BLAST = 90;
export const MISSILE_AIM_WINDOW_X = 150;
export const MISSILE_FREEZE_FRAMES = 240;
export const MAX_MISSILES = 3;
/** Lightning: strength = ELECTRIC_STRENGTH[main - 1] per invader struck, jumps = the sub step (0-3). */
export const ELECTRIC_INTERVAL = 90;
export const ELECTRIC_STRENGTH: readonly number[] = [1, 1.5];
export const ELECTRIC_REACH_X = 100;
/**
 * Laser: beams = 1 + the sub step (1-3), a pulse every LASER_INTERVAL[beams - 1] frames: 120 over v3's
 * beam shares 1/0.63/0.67, so each beam carries the main step's whole LASER_PULSE (B10).
 */
export const LASER_INTERVAL: readonly number[] = [120, 190, 179];
export const LASER_TTL = 18;
/** Drawn thickness by main step (every beam of a pulse). 20 = the old level-3 width (owner: it becomes the last level). */
export const LASER_WIDTH: readonly number[] = [8, 14, 20];
/** Damage per pulse to each invader in a beam's strip, by main step. Per frame: pulse / LASER_TTL. */
export const LASER_PULSE: readonly number[] = [1, 1.3, 1.6];
export const LASER_FAN_DEG = 4;
export const LASER_HIT_HALF = 10;
export const MAX_BEAMS = 3;

/** Longest chain any level has (1 strike + 3 jumps); sizes the preallocated chain buffer. */
export const MAX_CHAIN = 4;
/** Each jump of the lightning reaches this far (a diagonal neighbour is 120); the first strike only ELECTRIC_REACH_X sideways. */
export const ELECTRIC_CHAIN_RANGE = 130;
/** Frames an arc stays on screen. */
export const ARC_TTL = 8;

export const MISSILE_SPEED = 7;
/** Share of the gap to the wanted heading closed each frame (0..1): higher turns tighter. */
export const MISSILE_TURN = 0.12;
/** Within this distance a missile flies straight at its target (a turn-limited one could orbit it). */
export const MISSILE_LOCK_DIST = 60;
export const MISSILE_HALF = 8;
/**
 * A missile bursts with a small blast: the other invaders whose centre is within MISSILE_BLAST px of
 * the struck one's centre take this share of its damage. The grid pitch is 85 (diagonal 120):
 * 90 reaches the 4 side neighbours.
 */
export const MISSILE_SPLASH = 0.5;
/** Sideways launch speed of the outer missiles of a volley, so they fan out. */
export const MISSILE_SPREAD_VX = 2;

/** Offsets the weapons' firing frames so they do not all fire on the same frame. */
export const FIRE_PHASE: Readonly<Record<FiringWeaponId, number>> = { cannon: 0, missile: 3, laser: 9, electric: 13 };

// ---- Upgrade capsules -------------------------------------------------

/** Carrier germs a level (one capsule each): CARRIERS_EARLY to L4, CARRIERS_LATE from L5. v4: 1 at every level; 2 is the switch. */
export const CARRIERS_EARLY = 1;
export const CARRIERS_LATE = 1;
export const CARRIERS_LATE_FROM_LEVEL = 5;
/** A carrier targetable this long since its wave arrived hands its capsule to the next hard kill. */
export const PITY_FRAMES = 20 * FRAMES_PER_SECOND;
export const SPARE_DROPS_PER_LEVEL = 1;
/** Capsules one tick can queue (two kills in the same tick: a carrier plus an armed drop). */
export const MAX_DROPS_PER_TICK = 2;
/** Star capsule bonus (Q8), multiplied by the capped level: 1-2 right, 3-4 right (owner, 2026-12-01). */
export const STAR_POINTS_BASE = 500;
export const STAR_POINTS_BONUS = 1000;
/** A capsule falls from where its carrier died at this speed; its x is kept PICKUP_HALF inside the walls. */
export const PICKUP_SPEED = 2.2;
export const PICKUP_HALF = 22;
// v4: a capsule holds the base step, what 1 right gives (upgradePath.ts capsuleKindOf), never a roll: no weights.
export const PICKUP_POINTS = 25;

// ---- Flight paths (section 5; the shapes and their tables live in pathLibrary.ts) ----

export const FLIGHT_FIRST_LEVEL = 3;
/** The loops a wave may fly in on. Index = min(level, 9) - FLIGHT_FIRST_LEVEL. */
export const FLIGHT_LOOPS: readonly (readonly LoopPathId[])[] = [
    ['circle'], ['circle', 'ellipse'], ['ellipse', 'snake'], ['snake', 'figure8'], ['figure8', 'wide'], ['wide', 'loops'],
    ['circle', 'ellipse', 'snake', 'figure8', 'wide', 'loops'],
];
/** Laps of an entry loop: 1 before this level, 2 from it. */
export const TWO_LAPS_FROM_LEVEL = 10;
/** Loop speed, px of path per frame: 2.6 at L3, +0.1 a level, at most 4.0 (L17+). */
export const PATH_SPEED_START = 2.6;
export const PATH_SPEED_GROWTH = 0.1;
export const PATH_SPEED_MAX = 4;
/** Hook speed: 3.0 at L3, +0.1 a level, at most 4.5 (L18+). config.test.ts: both maxima < SHIP_SPEED. */
export const HOOK_SPEED_START = 3;
export const HOOK_SPEED_GROWTH = 0.1;
export const HOOK_SPEED_MAX = 4.5;
/** Frames of hold between two dives: 660 (11 s) at L3, -24 a level, at least 300 (5 s, L18+). */
export const DIVE_FRAMES_START = 660;
export const DIVE_FRAMES_SHRINK = 24;
export const DIVE_FRAMES_MIN = 300;
/** px of path between two invaders of one row (the train). Entry pair g starts PAIR_LEAD + PAIR_STAGGER × g frames in. */
export const TRAIN_GAP = 64;
export const PAIR_LEAD = 40;
export const PAIR_STAGGER = 60;
/** Frames to ease into the slot after a path, and out of it before a dive's hook. */
export const SETTLE_FRAMES = 40;
export const LEAVE_FRAMES = 50;
/** Frames a wave's loop preview shows after its spawn; the hook's final warning starts this long before the band. */
export const PREVIEW_FRAMES = 60;
export const HOOK_WARN_FRAMES = 60;

// ---- Effects and pools ------------------------------------------------

/** Frames a pop (explosion) animation lasts. */
export const POP_FRAMES = 24;
/** Background scroll speed: the ship always flies forward. */
export const SCROLL_SPEED = 1.5;

/** Preallocated slots per entity kind. A full pool drops the newcomer, never grows. */
export const POOL_SIZES = { enemies: 40, shots: 128, bombs: 64, pickups: 4, beams: 8, arcs: 16, pops: 32 } as const;
