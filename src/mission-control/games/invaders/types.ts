// ============================================================
// Microbe Patrol (invaders) — shared contract
// The data shapes sim/, render/, upgradeRules.ts and the React glue agree
// on. Plain data only, no functions on the objects: the sim mutates the
// world in place every frame, so a shape change is a contract change.
// Weapons v2: docs/tasks/space-invaders/design-v2-weapons.md, 2.1.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

/** Logical play-field, portrait 3:4. The canvas scales this to the screen. */
export const WORLD_W = 600;
export const WORLD_H = 800;

/** Fixed simulation step. The loop accumulates real time and steps in these. */
export const STEP_MS = 1000 / 60;
export const START_LIVES = 3;

/**
 * Invader tiers: A coccus, B shelled rod, C armoured virus, D toxin amoeba, E spiked phage, G giant colony.
 * The hits to kill a tier never change (owner rule, 2026-11-27): its HP is ENEMY_HP[tier] at every level.
 */
export type EnemyTier = 'A' | 'B' | 'C' | 'D' | 'E' | 'G';
export const ENEMY_TIERS: readonly EnemyTier[] = ['A', 'B', 'C', 'D', 'E', 'G'];

/** Bubble shield: 0 none, 1 bubble, 2 big bubble. Its HP is BUBBLE_HP[size]. */
export type BubbleSize = 0 | 1 | 2;

/**
 * Weapons, all firing at once. `cannon` is the bullet a game starts with; `split` and `pierce` shape
 * its bullets and never fire alone; `missile`, `electric` and `laser` fire on their own.
 */
export type WeaponId = 'cannon' | 'split' | 'pierce' | 'missile' | 'electric' | 'laser';
export const WEAPON_IDS: readonly WeaponId[] = ['cannon', 'split', 'pierce', 'missile', 'electric', 'laser'];
/** The weapons that fire on their own (one firing phase each). */
export type FiringWeaponId = Exclude<WeaponId, 'split' | 'pierce'>;
/** What a capsule holds: one weapon's +1, or (every weapon maxed) a gold star for bonus points. */
export type CapsuleKind = WeaponId | 'star';

/** One level of a weapon: a main step (its own strength) or a sub step (its add-on). */
export type TrackStep = 'main' | 'sub';

/**
 * Every weapon's levels, level 1 first; the length is its max level, and a +1 is always the next entry (v4,
 * review-brief-v2 7.2). cannon: main n = VOLLEY_INTERVAL / BULLET_POWER row n; split: main n = n + 1 bolts; pierce: main n =
 * a drill volley passes n; missile: main n = n rockets, sub 1 = Aim, sub 2 = Freeze; electric: main n =
 * ELECTRIC_STRENGTH[n - 1], sub n = n jumps; laser: main n = LASER_PULSE[n - 1], sub n = n + 1 beams.
 */
export const WEAPON_TRACK = {
    cannon: ['main', 'main', 'main', 'main', 'main', 'main'],
    split: ['main', 'main', 'main'],
    pierce: ['main', 'main', 'main'],
    missile: ['main', 'main', 'sub', 'main', 'sub'],
    electric: ['main', 'sub', 'main', 'sub', 'sub'],
    laser: ['main', 'main', 'sub', 'main', 'sub'],
} as const satisfies Readonly<Record<WeaponId, readonly TrackStep[]>>;

/** Levels per weapon: 0 = not owned, else 1 .. WEAPON_TRACK[id].length. `cannon` is never below 1. */
export type WeaponLevels = Record<WeaponId, number>;

/** The flight paths (section 5). Loops bring a wave in; the hook sweeps the ship's row. */
export type LoopPathId = 'circle' | 'ellipse' | 'snake' | 'figure8' | 'wide' | 'loops';
export type PathId = LoopPathId | 'hook';
/** hold = in its formation slot; path = flying a path table; settle = easing into its slot; leave = easing out to dive. */
export type FlightMode = 'hold' | 'path' | 'settle' | 'leave';

// ---- Pooled entities (preallocated; `active=false` slots are free) ----

export interface Enemy {
    active: boolean;
    tier: EnemyTier;
    /** Grid slot, stable for the formation's life. */
    col: number;
    row: number;
    /** World position of the sprite centre (formation offset already applied). */
    x: number;
    y: number;
    hp: number;
    /** Always ENEMY_HP[tier]: no level scaling (the hits rule). */
    maxHp: number;
    /** Bubble HP left. Damage drains it before hp. 0 = no bubble, or popped. */
    shield: number;
    /** The bubble it spawned with: the drawn size while shield > 0. */
    bubble: BubbleSize;
    /** Frames left of the white "hit" flash, and until it may drop its next bomb. */
    hitFlash: number;
    bombCooldown: number;
    /** Frames its bomb timer stays stopped (a missile with Freeze hit it). Drawn iced while > 0. */
    frozen: number;
    /** Carries a capsule: the capsule drops where this enemy dies. */
    carrier: boolean;
    /** How it moves this tick. Spawned 'hold' at L1-L2, 'path' from FLIGHT_FIRST_LEVEL. */
    flight: FlightMode;
    /** The table it flies while flight === 'path'. */
    path: PathId;
    /** px along the path (negative = still queued at sample 0, off the field), and px of path per frame. */
    pathPos: number;
    pathSpeed: number;
    /** 1 = the table as built (left-handed), -1 = mirrored: x is read as WORLD_W - x. */
    pathSign: 1 | -1;
    /** Laps of a closed loop still to fly before it settles. */
    loopsLeft: number;
    /** Frames into a settle or a leave, and where it started. */
    flightT: number;
    fromX: number;
    fromY: number;
    /**
     * Centre inside the field and above the ship's nose: only then can it be hit, aimed at or chained to,
     * throw, or run a carrier's pity timer. Written by spawnWave and movePaths alone.
     */
    targetable: boolean;
}

export type ShotKind = 'bullet' | 'missile';

export interface Shot {
    active: boolean;
    kind: ShotKind;
    x: number;
    y: number;
    vx: number;
    vy: number;
    damage: number;
    /** Bullets: enemies it may still pass through (a drill volley: the Drill level, 1-3; else 0). 0 = stops at its next hit. */
    pierce: number;
    /** Bullets: fired in a drill volley (drawn as a drill bolt). Kept when its passes run out; `pierce` counts down. */
    drill: boolean;
    /** Bullets: index of the enemy it hit last, which this shot never hits again. -1 = none. */
    lastHit: number;
    /** Missiles: index into `enemies` it homes on. -1 = flies straight. */
    target: number;
    /** Missiles: fired with Aim. When its target dies or stops being targetable it may take a new one inside MISSILE_AIM_WINDOW_X. */
    aimed: boolean;
    /** Missiles: fired with Freeze. A bomb thrower it hits stops throwing for MISSILE_FREEZE_FRAMES. */
    freezes: boolean;
}

export type BombKind = 'toxin' | 'drop';

export interface Bomb {
    active: boolean;
    kind: BombKind;
    x: number;
    y: number;
    /** Sideways px per frame. 0 = straight down; aimed drops from AIMED_DROP_FIRST_LEVEL. */
    vx: number;
    vy: number;
}

/** A falling capsule. `carried`: it came over from the level before (WorldCarry), so its miss arms no spare (6.7). */
export interface Pickup { active: boolean; x: number; y: number; capsule: CapsuleKind; carried: boolean }

/** A laser beam: a strip from the ship's nose to the top of the field, tilted by `slope`. */
export interface Beam {
    active: boolean;
    /** x at the ship's nose when fired. */
    x: number;
    /** Sideways px per px of height: the tan of its fan angle. 0 = straight up. */
    slope: number;
    /** Frames left, and the drawn thickness in px. */
    ttl: number;
    width: number;
    /** Damage per frame to each targetable invader in its strip. */
    damage: number;
}

/** A lightning arc between two points, drawn for a few frames. */
export interface Arc {
    active: boolean;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    ttl: number;
}

/** A pop / explosion sprite animation. `age` counts frames; size 1 = small (enemy), 2 = big (ship hit). */
export interface Pop {
    active: boolean;
    x: number;
    y: number;
    age: number;
    size: 1 | 2;
}

export interface Ship {
    x: number;
    y: number;
    /** Frames of invulnerability left after a hit or a respawn (the sprite blinks). */
    invulnerable: number;
    /** -1 left, 0 still, 1 right: drives the sprite tilt. */
    heading: -1 | 0 | 1;
}

export interface Formation {
    /** Offset of the whole grid from its home position (sway and descent), and the sway direction. */
    offsetX: number;
    offsetY: number;
    dir: -1 | 1;
}

/** Where a capsule is due this tick. damageEnemy writes it and drops.ts spawns the capsule with the rng. */
export interface DropSlot { x: number; y: number }

/** The one hook in play (an entry or a dive). Preallocated in World by createWorld, never replaced. */
export interface HookState {
    active: boolean;
    /** The wall it comes down: 1 = left (x 50, the table as built), -1 = right (x 550, mirrored). Locked when it starts. */
    side: 1 | -1;
    /** The formation row flying it. */
    row: number;
}

/** What the sim tells the React layer: set by `step`, read and cleared by the hook; never overwritten unread. */
export type WorldSignal =
    | { type: 'pickup'; capsule: CapsuleKind }
    | { type: 'level-clear' }
    | { type: 'life-lost'; livesLeft: number }
    | { type: 'lives-out' };

export interface World {
    level: number;
    /** The ladder rung this level is played at (levelPlan.planRung): level - MAX_DISCOUNT ... level + MAX_SURCHARGE. */
    rung: number;
    /** The wave on screen, 0-based. The rung's wave count is rungSpec(rung).waves.length. */
    wave: number;
    /** Frames until the next wave flies in (WAVE_ENTRY_FRAMES after a wave is cleared). 0 = none pending. */
    waveDelay: number;
    /** Simulated frames since the level started. */
    frame: number;
    lives: number;
    score: number;
    weapons: WeaponLevels;
    ship: Ship;
    formation: Formation;
    enemies: Enemy[];
    shots: Shot[];
    bombs: Bomb[];
    pickups: Pickup[];
    beams: Beam[];
    arcs: Arc[];
    pops: Pop[];
    signal: WorldSignal | null;
    /** Frames the live carrier has been targetable since its wave arrived (the pity timer). */
    carrierWait: number;
    /** The next hard kill drops a capsule: pity reached, or a replacement is due. */
    dropArmed: boolean;
    /** Replacements left this level (SPARE_DROPS_PER_LEVEL). Used when a capsule is missed and none was caught. */
    spareDrops: number;
    /** Capsules caught this level. */
    caught: number;
    /** Capsules due this tick (MAX_DROPS_PER_TICK slots, preallocated), and how many are in use. */
    dropQueue: DropSlot[];
    dropCount: number;
    /** Background scroll distance in world px; the renderer wraps it per layer. */
    scroll: number;
    /** The wave on screen is still flying in: from its spawn until every live invader of it has settled once. No descent meanwhile. */
    entering: boolean;
    /** Frames since the wave on screen spawned (the loop preview). */
    waveAge: number;
    /** The loop the wave on screen flies in on; null at L1-L2. */
    waveLoop: LoopPathId | null;
    hook: HookState;
    /** Frames the held wave has waited for its next dive. Counts only while every live invader holds and no hook is in play. */
    diveTimer: number;
    /** From a flying wave spawning, or a dive being due, until its hook leaves the ship's band: nobody throws and bomb timers wait. */
    hush: boolean;
    /** A flying invader is inside the ship's band (y >= BAND_TOP): invulnerability does not count down. Written by movePaths. */
    bandBusy: boolean;
}

/** Held keys / touch zones. The only controls the game has. */
export interface Input { left: boolean; right: boolean }

/** Deterministic random source in [0,1). Injected so the simulation is testable. */
export type Rng = () => number;

// ---- Quiz outcomes (see upgradeRules.ts) ----

/** Per-question first-try correctness, in the order asked. */
export type QuizResults = readonly boolean[];

/** Questions per upgrade quiz and per continue quiz. */
export const QUIZ_LENGTH = 4;
/** Correct first-try answers needed to buy another round. */
export const CONTINUE_REQUIRED = 3;

/**
 * What a capsule's quiz earned (v4, review-brief-v2 6.1). none: the first answer wrong, or fewer than 3 right ·
 * plus1: `weapon` +1 (the cannon, once maxed the path head) · plus1-pick: 4 right, the +1 and 1 of the 1-2 path
 * cards in `choices` (never `weapon`) · star: `points` added to the score, weapons untouched.
 */
export type UpgradeOutcome =
    | { kind: 'none' }
    | { kind: 'plus1'; weapon: WeaponId }
    | { kind: 'plus1-pick'; weapon: WeaponId; choices: readonly WeaponId[] }
    | { kind: 'star'; points: number };
