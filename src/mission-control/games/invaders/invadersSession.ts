// ============================================================
// Microbe Patrol — the game session around the simulation (pure)
// The screens the React glue moves between, and what it does to the
// world at each move: a fresh game, the next level, another round,
// resuming after a pause, an upgrade, and the HUD numbers React
// shows. No React, no DOM, no timers: useInvadersGame.ts calls these.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import {
    START_LIVES, STEP_MS, WEAPON_IDS, type CapsuleKind, type Rng, type WeaponId, type WeaponLevels, type World,
} from './types';
import { createWorld, type WorldCarry } from './sim/world';
import { refreshCapsules } from './sim/drops';
import { firepower } from './firepower';
import { planRung } from './levelPlan';

/** Most simulation steps one animation frame may run: a long stall is dropped, never caught up. */
export const MAX_STEPS_PER_FRAME = 5;
/** A frame this close to a whole number of steps counts as exactly that many (vsync jitter). */
export const SNAP_MS = 2;

/**
 * The play time one frame adds, from the gap between two frame timestamps: never negative,
 * at most MAX_STEPS_PER_FRAME steps (a stall is dropped, not caught up), and snapped to a
 * whole number of steps when within SNAP_MS of one. Unsnapped, a 60 Hz display whose frames
 * arrived 16.1 then 17.3 ms apart ran 0 steps then 2: a visible stutter.
 */
export function frameTime(gap: number): number {
    if (!(gap > 0)) return 0;
    const capped = gap < MAX_STEPS_PER_FRAME * STEP_MS ? gap : MAX_STEPS_PER_FRAME * STEP_MS;
    const whole = Math.round(capped / STEP_MS);
    return whole >= 1 && Math.abs(capped - whole * STEP_MS) < SNAP_MS ? whole * STEP_MS : capped;
}
/** HUD numbers reach React at most every this many animation frames (and only when they changed). */
export const HUD_EVERY_FRAMES = 6;
/** How long the "level cleared" banner stays before the next level starts. */
export const LEVEL_CLEAR_MS = 1500;
/** Frames of ship invulnerability at least, when play resumes after a quiz or a new round (1 s). */
export const RESUME_GRACE_FRAMES = 60;

/**
 * Where the game stands. One state, so a screen's data travels with it.
 *   waiting        the start screen (a fresh world drawn behind it)
 *   playing        the loop runs
 *   upgrade-quiz   a capsule was caught: the 4-question quiz for `capsule` (a weapon, or the star)
 *   upgrade-pick   4 of 4: `weapon` already has its +1; one more +1 on 1 of the 1-2 path cards in `choices`, or "No thanks"
 *   level-clear    the banner; then the next level
 *   continue-offer the last life is gone: "Another round?" (`retry` after a failed quiz)
 *   continue-quiz  the continue quiz
 *   closed         the overlay is shut (or shutting)
 */
export type InvadersScreen =
    | { readonly phase: 'waiting' }
    | { readonly phase: 'playing' }
    | { readonly phase: 'upgrade-quiz'; readonly capsule: CapsuleKind }
    | { readonly phase: 'upgrade-pick'; readonly weapon: WeaponId; readonly choices: readonly WeaponId[] }
    | { readonly phase: 'level-clear'; readonly level: number }
    | { readonly phase: 'continue-offer'; readonly retry: boolean }
    | { readonly phase: 'continue-quiz' }
    | { readonly phase: 'closed' };

export type InvadersPhase = InvadersScreen['phase'];

/** The loadout a new game starts with: the base cannon only. */
export const BASE_WEAPONS: Readonly<WeaponLevels> = Object.freeze({
    cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0,
});

/**
 * A world for `level`, played at the rung its loadout plans (levelPlan.ts, design-v2-weapons.md 4.4).
 * The plan is made here, at level start, with the loadout of that moment; a capsule caught mid-level
 * does not replan the level.
 */
function plannedWorld(
    level: number, weapons: Readonly<WeaponLevels>, lives: number, score: number, rng: Rng, carry?: WorldCarry,
): World {
    return createWorld(level, planRung(level, firepower(weapons)), weapons, lives, score, rng, carry);
}

export function newGameWorld(rng: Rng): World {
    return plannedWorld(1, BASE_WEAPONS, START_LIVES, 0, rng);
}

/**
 * What a level hands on to the next world: the capsules still falling (one in the air at a
 * level clear or at the last life is not lost) and the background scroll.
 */
function carryOf(world: World): WorldCarry {
    return { pickups: world.pickups, scroll: world.scroll };
}

function grantGrace(world: World): void {
    if (world.ship.invulnerable < RESUME_GRACE_FRAMES) world.ship.invulnerable = RESUME_GRACE_FRAMES;
}

/** The next level's world: weapons, lives and score carried over, the rung planned from those weapons. */
export function nextLevelWorld(world: World, rng: Rng): World {
    return plannedWorld(world.level + 1, world.weapons, world.lives, world.score, rng, carryOf(world));
}

/**
 * Another round (a passed continue quiz): the same level rebuilt fresh, full lives, upgrades and score
 * kept, replanned with the loadout it has now.
 */
export function anotherRoundWorld(world: World, rng: Rng): World {
    const next = plannedWorld(world.level, world.weapons, START_LIVES, world.score, rng, carryOf(world));
    grantGrace(next);
    return next;
}

/** Back to play after a quiz: the consumed signal cleared, and a moment of safety to find the ship again. */
export function resumePlay(world: World): void {
    world.signal = null;
    grantGrace(world);
}

/**
 * Writes `next` into the world's own weapons object (the sim keeps reading that one), and turns every
 * capsule still falling into what 3 right gives now (6.5): a quiz may max the cannon or take the path head.
 */
export function setWeapons(world: World, next: Readonly<WeaponLevels>): void {
    for (const id of WEAPON_IDS) world.weapons[id] = next[id];
    refreshCapsules(world);
}

export interface InvadersHud {
    readonly score: number;
    readonly lives: number;
    readonly level: number;
    readonly weapons: Readonly<WeaponLevels>;
}

function sameWeapons(a: Readonly<WeaponLevels>, b: Readonly<WeaponLevels>): boolean {
    for (let i = 0; i < WEAPON_IDS.length; i++) {
        const id = WEAPON_IDS[i];
        if (a[id] !== b[id]) return false;
    }
    return true;
}

/**
 * The HUD numbers of `world`. `prev`'s weapons object is handed on while the levels are the
 * same, so the memoised weapon strip (and anything keyed on it) skips a score-only change.
 */
export function hudOf(world: World, prev?: InvadersHud): InvadersHud {
    const weapons = prev !== undefined && sameWeapons(prev.weapons, world.weapons) ? prev.weapons : { ...world.weapons };
    return { score: world.score, lives: world.lives, level: world.level, weapons };
}

/** True when the HUD already shows the world's numbers. Reads only: it runs every 6th frame. */
export function hudMatches(hud: InvadersHud, world: World): boolean {
    if (hud.score !== world.score || hud.lives !== world.lives || hud.level !== world.level) return false;
    return sameWeapons(hud.weapons, world.weapons);
}
