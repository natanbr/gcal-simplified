// ============================================================
// Microbe Patrol — the balance bot (design-v2-weapons.md 4.9, WP5).
// A deterministic headless player of the REAL simulation: the real step(),
// the real waves, flight paths, hooks, dives, bombs and drops, on seeded
// rngs, worlds built as the session builds them (planRung at level start,
// nextLevelWorld to go on). It parks under the lowest targetable germ, with
// the four rules of 4.9:
//  1. hooks: while a hook is in play it holds the free lane's centre, x 473
//     for a hook on the left wall and 127 for one on the right;
//  2. targets: only targetable germs (a sweeping hook is never "the lowest");
//  3. bombs: it predicts where a bomb lands, x + vx × (shipY − y) / vy, and
//     steps away from one about to land on it;
//  4. between waves it waits.
// 'parked' never moves (B5). 'landed' is the static twin used to measure
// the moving hit rate h (B8): every wave is put in its slots the tick it
// spawns and never dives. Capsules are not chased; a caught one is answered
// at once and changes nothing (the loadout is the test's).
// Test-only: listed in TEST_SUPPORT (src/__tests__/test-kit-boundary.test.ts).
// ============================================================

import type { Input, LoopPathId, WeaponLevels, World } from './types';
import { WORLD_W } from './types';
import {
    BOMB_HALF, BUBBLE_HP, ENEMY_HP, FORMATION_COLS, FRAMES_PER_SECOND, SHIP_HIT_HALF_H, SHIP_HIT_HALF_W,
    SHIP_MAX_X, SHIP_MIN_X, SHIP_SPEED,
} from './config';
import { FREE_LANE_FROM } from './pathLibrary';
import { rungSpec, type WaveRow } from './levels';
import { createRng } from './rng';
import { firepower } from './firepower';
import { planRung } from './levelPlan';
import { nextLevelWorld } from './invadersSession';
import { createWorld } from './sim/world';
import { step } from './sim/step';
import { landWave } from './__tests__/flightRig';

export const SEEDS: readonly number[] = [1, 2, 3, 4, 5];
/** The free lane's centre for a hook on the left wall (x 473); WORLD_W minus it for the right wall. */
export const LANE_CENTRE = (FREE_LANE_FROM + SHIP_MAX_X) / 2;
/** 10 minutes of play: far longer than any level takes the dodging bot. */
export const MAX_FRAMES = 60 * 60 * 10;

/** How far above the ship the bot watches for bombs, and how close to its x a landing counts as a hit. */
const DODGE_LOOKAHEAD = 150;
const DODGE_HALF_W = SHIP_HIT_HALF_W + BOMB_HALF + 12;

export type BotMode = 'dodge' | 'parked' | 'landed';
export type Cause = 'bomb' | 'hook' | 'reach';

/** One wave as played: its loop (null when static), HP and the frames from its spawn to its last kill. */
export interface WaveRun {
    readonly loop: LoopPathId | null;
    readonly hp: number;
    readonly frames: number;
}

export interface LevelRun {
    readonly level: number;
    readonly rung: number;
    readonly fp: number;
    cleared: boolean;
    livesLost: number;
    seconds: number;
    /** Share of the rung's HP (bubbles included) still to kill: the live germs and the waves not yet spawned. */
    hpLeft: number;
    lost: Record<Cause, number>;
    /** B9: ticks with a germ in the ship's band and a bomb in the air, and the most rows on a hook in one tick. */
    bandBombTicks: number;
    maxHookRows: number;
    /** B6: germs that spawned off ENEMY_HP of their tier or off their bubble's shield, or ever held more. */
    hpBreaks: number;
    /** B8: seconds from a wave's last kill to the next wave's spawn. */
    gaps: number[];
    waves: WaveRun[];
}

/** The lowest targetable germ (ties within 1 px: the nearest to the ship), or -1. */
function lowestTarget(world: World): number {
    const ship = world.ship;
    let target = -1;
    for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (!e.active || !e.targetable) continue;
        if (target < 0) { target = i; continue; }
        const t = world.enemies[target];
        if (e.y > t.y + 1 || (Math.abs(e.y - t.y) <= 1 && Math.abs(e.x - ship.x) < Math.abs(t.x - ship.x))) target = i;
    }
    return target;
}

/** Where the most urgent bomb about to land on the ship will cross the ship's row, or NaN when none threatens. */
function threatX(world: World): number {
    const ship = world.ship;
    let landX = Number.NaN;
    let lowest = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < world.bombs.length; i++) {
        const b = world.bombs[i];
        if (!b.active || b.y > ship.y + SHIP_HIT_HALF_H + BOMB_HALF || b.y < ship.y - DODGE_LOOKAHEAD) continue;
        const x = b.vy > 0 ? b.x + (b.vx * (ship.y - b.y)) / b.vy : b.x;
        if (Math.abs(x - ship.x) < DODGE_HALF_W && b.y > lowest) { lowest = b.y; landX = x; }
    }
    return landX;
}

/** The dodging bot's input for this tick (rules 1-4 above). */
export function botInput(world: World, out: Input): void {
    const ship = world.ship;
    let dir = 0;
    if (world.hook.active) {
        const want = world.hook.side > 0 ? LANE_CENTRE : WORLD_W - LANE_CENTRE;
        const dx = want - ship.x;
        if (Math.abs(dx) > SHIP_SPEED / 2) dir = dx > 0 ? 1 : -1;
    } else {
        const land = threatX(world);
        if (!Number.isNaN(land)) {
            dir = land > ship.x ? -1 : land < ship.x ? 1 : ship.x < WORLD_W / 2 ? 1 : -1;
            if (dir < 0 && ship.x <= SHIP_MIN_X + 1) dir = 1;
            if (dir > 0 && ship.x >= SHIP_MAX_X - 1) dir = -1;
        } else {
            const target = lowestTarget(world);
            if (target >= 0) {
                const dx = world.enemies[target].x - ship.x;
                if (Math.abs(dx) > SHIP_SPEED / 2) dir = dx > 0 ? 1 : -1;
            }
        }
    }
    out.left = dir < 0;
    out.right = dir > 0;
}

/** A level's world as the session builds it: at the rung its loadout plans (levelPlan.planRung). */
export function levelWorld(level: number, weapons: Readonly<WeaponLevels>, seed: number, lives = 3): World {
    return createWorld(level, planRung(level, firepower(weapons)), weapons, lives, 0, createRng(seed));
}

const rowsHp = (rows: readonly WaveRow[]): number =>
    rows.reduce((sum, r) => sum + FORMATION_COLS * (ENEMY_HP[r.tier] + BUBBLE_HP[r.bubble]), 0);

function liveHp(world: World): number {
    let hp = 0;
    for (const e of world.enemies) if (e.active) hp += e.hp + e.shield;
    return hp;
}

const liveCount = (world: World): number => world.enemies.reduce((n, e) => n + (e.active ? 1 : 0), 0);

function hpLeftShare(world: World): number {
    const waves = rungSpec(world.rung).waves;
    let hp = liveHp(world);
    for (let w = world.wave + 1; w < waves.length; w++) hp += rowsHp(waves[w]);
    return hp / rungSpec(world.rung).hp;
}

/** Rows with a germ leaving for the hook or flying it, this tick. */
function hookRows(world: World): number {
    let mask = 0;
    for (const e of world.enemies) {
        if (e.active && (e.flight === 'leave' || (e.flight === 'path' && e.path === 'hook'))) mask |= 1 << e.row;
    }
    let rows = 0;
    for (; mask !== 0; mask &= mask - 1) rows++;
    return rows;
}

/**
 * B6 at a spawn: every germ at ENEMY_HP of its tier with its bubble's full shield. A germ hit in its
 * spawn tick (a bolt already in the air) flashes, and is checked against its ceiling only.
 */
function spawnBreaks(world: World): number {
    let breaks = 0;
    for (const e of world.enemies) {
        if (!e.active) continue;
        const full = e.hitFlash > 0 || (e.hp === e.maxHp && e.shield === BUBBLE_HP[e.bubble]);
        if (e.maxHp !== ENEMY_HP[e.tier] || !full) breaks++;
    }
    return breaks;
}

/** B6 on every tick: no germ ever holds more than its tier's HP or its bubble's shield. */
function tickBreaks(world: World): number {
    let breaks = 0;
    for (const e of world.enemies) {
        if (e.active && (e.maxHp !== ENEMY_HP[e.tier] || e.hp > e.maxHp || e.shield > BUBBLE_HP[e.bubble])) breaks++;
    }
    return breaks;
}

/** Bombs in the air and close to the ship before a tick: one of them gone after a lost life was the cause. */
const NEAR = new Uint8Array(64);
function markNearBombs(world: World): void {
    const ship = world.ship;
    for (let i = 0; i < world.bombs.length; i++) {
        const b = world.bombs[i];
        NEAR[i] = b.active && Math.abs(b.x - ship.x) < 60 && Math.abs(b.y - ship.y) < 60 ? 1 : 0;
    }
}

function causeOf(world: World, offsetYBefore: number): Cause {
    if (world.formation.offsetY < offsetYBefore) return 'reach';
    for (let i = 0; i < world.bombs.length; i++) if (NEAR[i] === 1 && !world.bombs[i].active) return 'bomb';
    return 'hook';
}

/** The static twin: a wave that just spawned is put in its slots, and the held wave never dives. */
function land(world: World): void {
    if (world.entering) landWave(world);
    world.diveTimer = -MAX_FRAMES;
}

/** Plays one level to its end: clear, lives out, or MAX_FRAMES. A lost life or a caught capsule is answered at once. */
export function playLevel(world: World, seed: number, mode: BotMode = 'dodge'): LevelRun {
    const rng = createRng(seed * 7919);
    const input: Input = { left: false, right: false };
    const startLives = world.lives;
    const run: LevelRun = {
        level: world.level, rung: world.rung, fp: firepower(world.weapons), cleared: false, livesLost: 0, seconds: 0,
        hpLeft: 1, lost: { bomb: 0, hook: 0, reach: 0 }, bandBombTicks: 0, maxHookRows: 0, hpBreaks: 0, gaps: [], waves: [],
    };
    if (mode === 'landed') land(world);
    run.hpBreaks += spawnBreaks(world);
    let wave = world.wave;
    let spawnedAt = 0;
    let loop = world.waveLoop;
    let clearedAt = -1;
    const waves = rungSpec(world.rung).waves;
    const endWave = (frame: number): void => {
        run.waves.push({ loop, hp: rowsHp(waves[wave]), frames: frame - spawnedAt });
    };
    for (let frame = 0; frame < MAX_FRAMES; frame++) {
        if (mode !== 'parked') botInput(world, input);
        const offsetY = world.formation.offsetY;
        markNearBombs(world);
        step(world, input, rng);
        if (mode === 'landed') land(world);
        if (world.bandBusy && world.bombs.some(b => b.active)) run.bandBombTicks++;
        run.maxHookRows = Math.max(run.maxHookRows, hookRows(world));
        run.hpBreaks += tickBreaks(world);
        if (clearedAt < 0 && liveCount(world) === 0) { clearedAt = world.frame; endWave(world.frame); }
        if (world.wave !== wave) {
            if (clearedAt >= 0) run.gaps.push((world.frame - clearedAt) / FRAMES_PER_SECOND);
            wave = world.wave;
            spawnedAt = world.frame;
            loop = world.waveLoop;
            clearedAt = -1;
            run.hpBreaks += spawnBreaks(world);
        }
        const signal = world.signal;
        if (signal === null) continue;
        if (signal.type === 'life-lost' || signal.type === 'lives-out') run.lost[causeOf(world, offsetY)]++;
        if (signal.type === 'level-clear' || signal.type === 'lives-out') {
            run.cleared = signal.type === 'level-clear';
            break;
        }
        world.signal = null;
    }
    run.livesLost = startLives - world.lives;
    run.seconds = world.frame / FRAMES_PER_SECOND;
    run.hpLeft = run.cleared ? 0 : hpLeftShare(world);
    return run;
}

/**
 * Plays from `level` on, each level's world built from the one before (nextLevelWorld: lives and score
 * carried, the rung replanned), until lives out or past `lastLevel`. Returns every level played.
 */
export function playFrom(
    level: number, weapons: Readonly<WeaponLevels>, seed: number, mode: BotMode, lastLevel: number,
): LevelRun[] {
    const runs: LevelRun[] = [];
    let world = levelWorld(level, weapons, seed);
    for (;;) {
        const run = playLevel(world, seed + world.level, mode);
        runs.push(run);
        if (!run.cleared || world.level >= lastLevel) return runs;
        world = nextLevelWorld(world, createRng(seed * 31 + world.level));
    }
}

/** Effective κ × h of a run: the HP it removed per second of FP while waves were on screen (gaps left out). */
export function effectiveRate(run: LevelRun): number {
    const hp = rungSpec(run.rung).hp * (1 - run.hpLeft);
    const seconds = run.seconds - run.gaps.reduce((a, g) => a + g, 0);
    return seconds > 0 && run.fp > 0 ? hp / (run.fp * seconds) : 0;
}
