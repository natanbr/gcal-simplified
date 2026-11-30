// Same-frame signal priority, determinism and pool exhaustion.
//
// PRIORITY (one signal per step, never overwritten): when several things
// happen in ONE step the sim reports, in this order,
//   1. pickup      — the capsule is not lost; the kid gets the quiz
//   2. level-clear — a bomb or the formation touching the ship in the same
//                    frame as the last kill is forgiven (no life lost)
//   3. life-lost / lives-out
// A lower-priority condition that still holds is reported by a later step
// (an empty formation, a bomb still on the hull), so nothing is dropped
// except a hit forgiven by the level clear.
//
// The tick's own order (design-v2-weapons.md 9, WP3 and WP3b) is pinned
// from the source at the end of this file: the flight phases, movePaths and
// updateDives, run right after moveFormation.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Input, Rng, WeaponId, WeaponLevels, World } from '../types';
import { createRng } from '../rng';
import { SHOT_SPEED, WAVE_ENTRY_FRAMES } from '../config';
import { createWorld } from './world';
import { step } from './step';

const BASE: WeaponLevels = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };
const LOADOUT: WeaponLevels = { cannon: 3, split: 3, pierce: 2, missile: 3, electric: 3, laser: 3 };
const MAXED: WeaponLevels = { cannon: 6, split: 3, pierce: 3, missile: 5, electric: 5, laser: 5 };
const IDLE: Input = { left: false, right: false };
const LEFT: Input = { left: true, right: false };
const RIGHT: Input = { left: false, right: true };
const rng = createRng(17);

/** One tier-A invader (hp 1) left, bottom centre; a shot that kills it during the next step. Rung 1 has one wave. */
function lastKillNextStep(level = 1, rung = 1): World {
    const world = createWorld(level, rung, BASE, 3, 0, createRng(3));
    for (const e of world.enemies) e.active = e.active && e.col === 2 && e.row === 3;
    const target = world.enemies.find(e => e.active);
    if (!target) throw new Error('no target');
    const s = world.shots[0];
    s.active = true; s.kind = 'bullet'; s.x = target.x; s.y = target.y + 10;
    s.vx = 0; s.vy = -SHOT_SPEED; s.damage = 5; s.pierce = 0; s.target = -1;
    return world;
}

function bombOnShip(world: World): void {
    const b = world.bombs[0];
    b.active = true; b.kind = 'toxin'; b.x = world.ship.x; b.y = world.ship.y; b.vy = 0;
}

function capsuleOnShip(world: World, weapon: WeaponId): void {
    const p = world.pickups[0];
    p.active = true; p.capsule = weapon; p.x = world.ship.x; p.y = world.ship.y;
}

describe('step — same-frame signal priority', () => {
    it('pickup and the last kill in one frame: pickup first, level-clear on the next step', () => {
        const world = lastKillNextStep();
        capsuleOnShip(world, 'split');
        step(world, IDLE, rng);
        expect(world.signal).toEqual({ type: 'pickup', capsule: 'split' });
        expect(world.enemies.some(e => e.active)).toBe(false);
        world.signal = null;
        step(world, IDLE, rng);
        expect(world.signal).toEqual({ type: 'level-clear' });
    });

    it('the last kill and a bomb on the hull in one frame: level-clear, no life lost', () => {
        const world = lastKillNextStep();
        bombOnShip(world);
        step(world, IDLE, rng);
        expect(world.signal).toEqual({ type: 'level-clear' });
        expect(world.lives).toBe(3);
    });

    it('a capsule and a bomb in one frame: pickup now, the hit on the next step', () => {
        const world = createWorld(1, 1, BASE, 3, 0, createRng(3));
        for (const e of world.enemies) e.hp = 1e9;
        capsuleOnShip(world, 'missile');
        bombOnShip(world);
        step(world, IDLE, rng);
        expect(world.signal).toEqual({ type: 'pickup', capsule: 'missile' });
        expect(world.lives).toBe(3);
        world.signal = null;
        step(world, IDLE, rng);
        expect(world.signal).toEqual({ type: 'life-lost', livesLeft: 2 });
    });
});

describe('step — waves and drops (WP3)', () => {
    it('the last kill of the last wave drops its carrier\'s capsule in that frame, then says level-clear (the capsule carries)', () => {
        const world = lastKillNextStep();
        const target = world.enemies.find(e => e.active);
        if (!target) throw new Error('no target');
        target.carrier = true;
        const [x, y] = [target.x, target.y];
        step(world, IDLE, rng);
        expect(world.signal).toEqual({ type: 'level-clear' });
        expect(world.pickups.filter(p => p.active).map(p => [p.x, p.y])).toEqual([[x, y]]);
    });

    it('the last kill of a wave that is not the last: no level-clear; the next wave flies in WAVE_ENTRY_FRAMES later', () => {
        const world = lastKillNextStep(2, 4); // rung 4: two waves, an A at row 3
        // The cannon keeps firing up the empty field; a bullet in flight could hit the new wave the frame it lands.
        const clearShots = (): void => { for (const s of world.shots) s.active = false; };
        step(world, IDLE, rng);
        expect(world.signal).toBeNull();
        expect(world.enemies.some(e => e.active)).toBe(false);
        for (let i = 1; i < WAVE_ENTRY_FRAMES; i++) { step(world, IDLE, rng); clearShots(); }
        expect([world.wave, world.enemies.some(e => e.active)]).toEqual([0, false]);
        step(world, IDLE, rng);
        expect([world.wave, world.enemies.filter(e => e.active).length]).toEqual([1, 20]);
        expect(world.signal).toBeNull();
    });
});

describe('step — the order of the calls (structural)', () => {
    const EXPECTED_ORDER = [
        'levelCleared',
        'tickTimers', 'moveShip', 'updateBeams', 'advanceWaves',
        'moveFormation', 'movePaths', 'updateDives',
        'fireWeapons', 'steerMissiles', 'moveShots', 'dropBombs', 'moveBombs',
        'tickCarrier', 'moveCapsules',
        'resolveShotHits', 'resolveBeamHits', 'spawnDrops', 'catchPickup',
        'levelCleared', 'resolveShipHazards',
    ];

    it('step() calls the tick\'s phases in the order of design-v2-weapons.md 9 (WP3, WP3b)', () => {
        const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'step.ts'), 'utf8');
        const start = source.indexOf('export function step(');
        expect(start).toBeGreaterThan(0);
        const known = new Set(EXPECTED_ORDER);
        const calls = [...source.slice(start).matchAll(/\b([A-Za-z]+)\s*\(/g)].map(m => m[1]).filter(name => known.has(name));
        expect(calls).toEqual(EXPECTED_ORDER);
    });
});

const pattern = (frame: number): Input => (frame % 40 < 20 ? RIGHT : LEFT);
const snapshot = (world: World): string => JSON.stringify(world);

describe('step — determinism (lifecycle)', () => {
    it('a 5-step catch-up in one rendered frame equals 5 single steps', () => {
        const a = createWorld(6, 6, LOADOUT, 3, 0, createRng(21));
        const ra = createRng(99);
        for (let frame = 0; frame < 120; frame++) {
            const input = pattern(frame);
            for (let k = 0; k < 5; k++) { step(a, input, ra); a.signal = null; }
        }
        const b = createWorld(6, 6, LOADOUT, 3, 0, createRng(21));
        const rb = createRng(99);
        for (let i = 0; i < 600; i++) { step(b, pattern(Math.floor(i / 5)), rb); b.signal = null; }
        expect(a.frame).toBeGreaterThan(0);
        expect(snapshot(a)).toBe(snapshot(b));
    });

    it('two worlds stepped in turn end exactly as each stepped alone (no shared state)', () => {
        const make = (seed: number): [World, Rng] =>
            [createWorld(7, 7, LOADOUT, 3, 0, createRng(seed)), createRng(seed + 100)];
        const [x1, rx1] = make(1);
        const [y1, ry1] = make(2);
        for (let i = 0; i < 600; i++) {
            step(x1, pattern(i), rx1); x1.signal = null;
            step(y1, pattern(i + 7), ry1); y1.signal = null;
        }
        const [x2, rx2] = make(1);
        const [y2, ry2] = make(2);
        for (let i = 0; i < 600; i++) { step(x2, pattern(i), rx2); x2.signal = null; }
        for (let i = 0; i < 600; i++) { step(y2, pattern(i + 7), ry2); y2.signal = null; }
        expect(snapshot(x1)).toBe(snapshot(x2));
        expect(snapshot(y1)).toBe(snapshot(y2));
    });
});

describe('step — pool exhaustion (negative)', () => {
    it('full pools never throw, never grow and never swap a slot for a new object', () => {
        const world = createWorld(20, 26, MAXED, 9, 0, createRng(5));
        for (const e of world.enemies) { e.hp = 1e9; e.maxHp = 1e9; }
        for (const s of world.shots) {
            s.active = true; s.kind = 'bullet'; s.x = 4; s.y = 790; s.vx = 0; s.vy = 0; s.damage = 0;
        }
        for (const b of world.bombs) { b.active = true; b.x = 596; b.y = 20; b.vy = 0; }
        for (const a of world.arcs) { a.active = true; a.ttl = 1e9; }
        for (const p of world.pops) { p.active = true; p.age = 0; }
        for (const p of world.pickups) { p.active = true; p.x = 4; p.y = 300; }
        const pools = [world.enemies, world.shots, world.bombs, world.pickups, world.beams, world.arcs, world.pops];
        const before = pools.map(pool => pool.slice());
        expect(() => {
            for (let i = 0; i < 600; i++) { step(world, pattern(i), rng); world.signal = null; }
        }).not.toThrow();
        pools.forEach((pool, p) => {
            expect(pool).toHaveLength(before[p].length);
            pool.forEach((slot, i) => expect(slot).toBe(before[p][i]));
        });
        expect(world.frame).toBe(600);
    });
});
