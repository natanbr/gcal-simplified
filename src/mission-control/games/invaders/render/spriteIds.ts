// ============================================================
// Microbe Patrol — sprite ids
// Every image the atlas holds, grouped in families the renderer
// indexes by number (angle step, animation frame, heading), so the
// per-frame path picks a sprite with arithmetic, never a string.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { BULLET_SCALE_MAX } from '../config';
import { ENEMY_TIERS, type CapsuleKind, type EnemyTier } from '../types';

export const ENEMY_SPRITE = {
    A: 'enemy-a', B: 'enemy-b', C: 'enemy-c', D: 'enemy-d', E: 'enemy-e', G: 'enemy-g',
} as const satisfies Record<EnemyTier, string>;

/** The same enemy art, baked white-tinted in the atlas for the hit flash. */
export const ENEMY_FLASH_SPRITE = {
    A: 'enemy-a-flash', B: 'enemy-b-flash', C: 'enemy-c-flash', D: 'enemy-d-flash', E: 'enemy-e-flash', G: 'enemy-g-flash',
} as const satisfies Record<EnemyTier, string>;

/** The same enemy art, baked ice-tinted in the atlas: drawn while a Freeze missile stops its bombs. */
export const ENEMY_ICED_SPRITE = {
    A: 'enemy-a-iced', B: 'enemy-b-iced', C: 'enemy-c-iced', D: 'enemy-d-iced', E: 'enemy-e-iced', G: 'enemy-g-iced',
} as const satisfies Record<EnemyTier, string>;

/** The gold ring over the invader that carries a capsule. */
export const CARRIER_RING_SPRITE = 'carrier-ring';
/** The bubble shield over an invader, by size: index = BubbleSize - 1 (a thin ring, a thick double ring). */
export const BUBBLE_SPRITES = ['bubble-1', 'bubble-2'] as const;

/** Mint bolt, pre-turned: index i points (i - BULLET_CENTER) * BULLET_STEP_DEG clockwise from straight up. */
export const BULLET_IDS = ['bullet-0', 'bullet-1', 'bullet-2', 'bullet-3', 'bullet-4', 'bullet-5', 'bullet-6'] as const;
export const BULLET_STEP_DEG = 10;
export const BULLET_CENTER = 3;
/**
 * The bolts are baked at the largest scale a bullet is drawn at (config BULLET_SCALE_MAX), so a big
 * bullet is drawn at or below its raster size; the renderer scales each one down by its power.
 */
export const BULLET_BAKE_SCALE = BULLET_SCALE_MAX;
/** The drill bolt (a bolt of a drill volley), pre-turned and baked exactly as BULLET_IDS: the same index, the same angle. */
export const DRILL_IDS = ['drill-0', 'drill-1', 'drill-2', 'drill-3', 'drill-4', 'drill-5', 'drill-6'] as const;

/** Homing missile, pre-turned all the way round: index i points i * MISSILE_STEP_DEG clockwise from up. */
export const MISSILE_IDS = [
    'missile-0', 'missile-1', 'missile-2', 'missile-3', 'missile-4', 'missile-5', 'missile-6', 'missile-7',
    'missile-8', 'missile-9', 'missile-10', 'missile-11', 'missile-12', 'missile-13', 'missile-14', 'missile-15',
] as const;
export const MISSILE_STEP_DEG = 360 / MISSILE_IDS.length;

/** Ship with its engine flame baked in: [heading + 1][flame frame]. */
export const SHIP_IDS = [
    ['ship-left-0', 'ship-left-1'],
    ['ship-0', 'ship-1'],
    ['ship-right-0', 'ship-right-1'],
] as const;
/** Bank angle of the tilted ship sprites, degrees. */
export const SHIP_TILT_DEG = 8;

/** One capsule badge per capsule kind: the six weapons and the gold star. */
export const PICKUP_ART_IDS = [
    'pickup-cannon', 'pickup-split', 'pickup-pierce', 'pickup-missile', 'pickup-electric', 'pickup-laser', 'pickup-star',
] as const;
export type PickupArtId = (typeof PICKUP_ART_IDS)[number];

export const PICKUP_SPRITE: Readonly<Record<CapsuleKind, PickupArtId>> = {
    cannon: 'pickup-cannon', split: 'pickup-split', pierce: 'pickup-pierce', missile: 'pickup-missile',
    electric: 'pickup-electric', laser: 'pickup-laser', star: 'pickup-star',
};

export const POP_SMALL_IDS = ['pop-small-0', 'pop-small-1', 'pop-small-2', 'pop-small-3', 'pop-small-4'] as const;
export const POP_BIG_IDS = ['pop-big-0', 'pop-big-1', 'pop-big-2', 'pop-big-3', 'pop-big-4'] as const;

export const BOMB_SPRITE = 'bomb';
export const DROP_SPRITE = 'drop';
/** For the HUD (React draws it); in the atlas too so every sprite goes through one pipeline. */
export const LIFE_SPRITE = 'life';

/** The flight cues (drawPaths.ts): a loop-preview dot, a hook-preview dot, a wall chevron, the safe-lane arrow [left, right]. */
export const PATH_DOT_SPRITE = 'path-dot';
export const HOOK_DOT_SPRITE = 'hook-dot';
export const CHEVRON_SPRITE = 'chevron';
export const ARROW_SPRITES = ['arrow-left', 'arrow-right'] as const;

type ValueOf<T> = T[keyof T];

export type SpriteId =
    | ValueOf<typeof ENEMY_SPRITE>
    | ValueOf<typeof ENEMY_FLASH_SPRITE>
    | ValueOf<typeof ENEMY_ICED_SPRITE>
    | typeof CARRIER_RING_SPRITE
    | (typeof BUBBLE_SPRITES)[number]
    | (typeof BULLET_IDS)[number]
    | (typeof DRILL_IDS)[number]
    | (typeof MISSILE_IDS)[number]
    | (typeof SHIP_IDS)[number][number]
    | PickupArtId
    | (typeof POP_SMALL_IDS)[number]
    | (typeof POP_BIG_IDS)[number]
    | typeof BOMB_SPRITE
    | typeof DROP_SPRITE
    | typeof LIFE_SPRITE
    | typeof PATH_DOT_SPRITE
    | typeof HOOK_DOT_SPRITE
    | typeof CHEVRON_SPRITE
    | (typeof ARROW_SPRITES)[number];

/** Every id, each once. Built from the families above, so it cannot miss one. */
export const ALL_SPRITE_IDS: readonly SpriteId[] = [
    ...ENEMY_TIERS.map(t => ENEMY_SPRITE[t]),
    ...ENEMY_TIERS.map(t => ENEMY_FLASH_SPRITE[t]),
    ...ENEMY_TIERS.map(t => ENEMY_ICED_SPRITE[t]),
    CARRIER_RING_SPRITE,
    ...BUBBLE_SPRITES,
    ...BULLET_IDS,
    ...DRILL_IDS,
    ...MISSILE_IDS,
    ...SHIP_IDS.flat(),
    ...PICKUP_ART_IDS,
    ...POP_SMALL_IDS,
    ...POP_BIG_IDS,
    BOMB_SPRITE,
    DROP_SPRITE,
    LIFE_SPRITE,
    PATH_DOT_SPRITE,
    HOOK_DOT_SPRITE,
    CHEVRON_SPRITE,
    ...ARROW_SPRITES,
];

/** Drawn frames per pop; they are spread evenly over the simulation's pop lifetime (config POP_FRAMES). */
export const POP_ART_FRAMES = POP_SMALL_IDS.length;
