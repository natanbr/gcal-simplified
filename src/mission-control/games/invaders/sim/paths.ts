// ============================================================
// Microbe Patrol (invaders) — how a row flies (design-v2-weapons.md 5.4).
//  * launchEntry (spawnWave, from FLIGHT_FIRST_LEVEL): the wave's bottom
//    row comes in by the hook down the wall nearer the ship, the other rows
//    in mirrored pairs along the loop rolled for the wave, each row a train
//    of germs TRAIN_GAP px of path apart. A negative pathPos is "queued":
//    the germ waits at sample 0, off the field, until its turn (no timers).
//  * movePaths (every tick, after moveFormation): a germ on a path follows
//    its table, laps a closed loop loopsLeft times, then eases into its slot
//    (settle), which may be swaying and descending meanwhile; a diving germ
//    eases from its slot to the top of its hook's wall (leave), then flies
//    the hook. Every flight ends in the germ's own slot: none leaves for good.
//    Then it writes `targetable` (D31) for every live germ, `bandBusy`, the
//    end of the hook (and of the hush with it), `entering` and `waveAge`.
// Per-tick code: no allocation here (sim-boundary.test.ts).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { Enemy, Rng, World } from '../types';
import { WORLD_W } from '../types';
import type { FlightSpec } from '../levels';
import { LEAVE_FRAMES, PAIR_LEAD, PAIR_STAGGER, SETTLE_FRAMES, SHIP_NOSE_DY, SHIP_Y, TRAIN_GAP } from '../config';
import { BAND_TOP, PATHS, PATH_STEP } from '../pathLibrary';
import { randInt } from '../rng';
import { homeX, homeY, waveRows } from './formation';

/** Below this y a germ is under the ship's nose: it cannot be hit, aimed at or chained to, and does not throw. */
const NOSE_Y = SHIP_Y + SHIP_NOSE_DY;

function smoothstep(t: number): number {
    return t * t * (3 - 2 * t);
}

/** Puts `e` where its table is `pathPos` px along (sample 0 while queued), x mirrored for pathSign -1. */
function readPath(e: Enemy): void {
    const t = PATHS[e.path];
    const idx = e.pathPos <= 0 ? 0 : e.pathPos / PATH_STEP;
    const i = Math.min(t.end - 1, Math.floor(idx));
    const f = Math.min(1, idx - i);
    const x = t.xs[i] + (t.xs[i + 1] - t.xs[i]) * f;
    e.x = e.pathSign > 0 ? x : WORLD_W - x;
    e.y = t.ys[i] + (t.ys[i + 1] - t.ys[i]) * f;
}

/**
 * Sets the wave on screen flying in (called by spawnWave on a flying level, once the slots are placed):
 * the loop is rolled with the world's rng, the hook comes down the wall nearer the ship, every germ
 * starts untargetable at sample 0, and the hush is on until the hook has left the ship's band.
 */
export function launchEntry(world: World, rng: Rng, flight: FlightSpec): void {
    const loop = flight.loops[randInt(rng, 0, flight.loops.length - 1)];
    const side = world.ship.x <= WORLD_W / 2 ? 1 : -1;
    const bottom = waveRows(world).length - 1;
    world.waveLoop = loop;
    world.waveAge = 0;
    for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (!e.active) continue;
        e.flight = 'path';
        e.flightT = 0;
        e.targetable = false;
        if (e.row === bottom) {
            e.path = 'hook';
            e.pathSign = side;
            e.pathPos = 0 - e.col * TRAIN_GAP;
            e.pathSpeed = flight.hookSpeed;
            e.loopsLeft = 0;
        } else {
            e.path = loop;
            e.pathSign = e.row % 2 === 0 ? 1 : -1;
            e.pathPos = -(PAIR_LEAD + PAIR_STAGGER * Math.floor(e.row / 2)) * flight.pathSpeed - e.col * TRAIN_GAP;
            e.pathSpeed = flight.pathSpeed;
            e.loopsLeft = flight.laps;
        }
        readPath(e);
    }
    world.hook.active = true;
    world.hook.side = side;
    world.hook.row = bottom;
    world.hush = true;
    world.entering = true;
    world.diveTimer = 0;
}

function startSettle(e: Enemy): void {
    e.flight = 'settle';
    e.flightT = 0;
    e.fromX = e.x;
    e.fromY = e.y;
}

/** One frame along the path; past the end a closed loop laps again or the germ starts to settle (this tick). */
function flyPath(e: Enemy): void {
    const t = PATHS[e.path];
    e.pathPos += e.pathSpeed;
    if (e.pathPos >= t.end * PATH_STEP) {
        if (t.closed && e.loopsLeft > 1) {
            e.loopsLeft -= 1;
            e.pathPos -= (t.end - t.loopStart) * PATH_STEP;
        } else {
            e.pathPos = t.end * PATH_STEP;
            readPath(e);
            startSettle(e);
            return;
        }
    }
    readPath(e);
}

/** A dive: from its slot to the top of the hook's wall in LEAVE_FRAMES, then on the hook (queued by its column). */
function leave(e: Enemy): void {
    e.flightT += 1;
    if (e.flightT >= LEAVE_FRAMES) {
        e.flight = 'path';
        e.path = 'hook';
        e.pathPos = 0 - e.col * TRAIN_GAP;
        readPath(e);
        return;
    }
    const hook = PATHS.hook;
    const toX = e.pathSign > 0 ? hook.xs[0] : WORLD_W - hook.xs[0];
    const s = smoothstep(e.flightT / LEAVE_FRAMES);
    e.x = e.fromX + (toX - e.fromX) * s;
    e.y = e.fromY + (hook.ys[0] - e.fromY) * s;
}

/** Eases into the slot as it is THIS tick (sway and descent included); lands on it exactly at SETTLE_FRAMES. */
function settle(world: World, e: Enemy): void {
    e.flightT += 1;
    const slotX = homeX(e.col) + world.formation.offsetX;
    const slotY = homeY(world, e.row) + world.formation.offsetY;
    if (e.flightT >= SETTLE_FRAMES) {
        e.flight = 'hold';
        e.x = slotX;
        e.y = slotY;
        return;
    }
    const s = smoothstep(e.flightT / SETTLE_FRAMES);
    e.x = e.fromX + (slotX - e.fromX) * s;
    e.y = e.fromY + (slotY - e.fromY) * s;
}

/** True while `e` keeps its row's hook in play: leaving for it, or on it and not yet out of the ship's band. */
function onHook(e: Enemy): boolean {
    if (e.flight === 'leave') return true;
    if (e.flight !== 'path' || e.path !== 'hook') return false;
    return e.pathPos < PATHS.hook.bandOut * PATH_STEP || e.y >= BAND_TOP;
}

/** Every live germ's flight for one tick, then the flags the rest of the tick reads (5.4 "Each tick"). */
export function movePaths(world: World): void {
    const hook = world.hook;
    let allHold = true;
    let busy = false;
    let hooked = false;
    for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (!e.active) continue;
        if (e.flight === 'path') flyPath(e);
        else if (e.flight === 'leave') leave(e);
        if (e.flight === 'settle') settle(world, e);
        if (e.flight !== 'hold') allHold = false;
        if (e.flight === 'path' && e.y >= BAND_TOP) busy = true;
        if (e.row === hook.row && onHook(e)) hooked = true;
        e.targetable = e.x >= 0 && e.x <= WORLD_W && e.y >= 0 && e.y < NOSE_Y;
    }
    world.bandBusy = busy;
    if (hook.active && !hooked) {
        hook.active = false;
        world.hush = false;
    }
    if (allHold) world.entering = false;
    world.waveAge += 1;
}
