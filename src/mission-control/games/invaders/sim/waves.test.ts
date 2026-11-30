// Weapons v2, WP3: waves (design-v2-weapons.md D18, D21, D22 and 9). A rung's
// waves come one at a time, top rows first as the ladder lists them, each
// invader at ENEMY_HP of its tier plus its bubble; the next one flies in
// WAVE_ENTRY_FRAMES after one is cleared, never while a bomb is alive, at the
// formation's offset of that moment (the descent carries). The level is
// clear only after the last wave. B6 (the hits invariance) runs here too.
import { describe, it, expect } from 'vitest';
import type { Input, WeaponLevels, World } from '../types';
import { createRng } from '../rng';
import { LADDER_LENGTH, rungSpec } from '../levels';
import {
    BULLET_POWER, BUBBLE_HP, ENEMY_HP, FORMATION_COLS, FORMATION_LEFT_X, FORMATION_PITCH, FORMATION_TOP_Y,
    FORMATION_TOP_Y_5, HP_EPSILON, LEVEL_CAP, WAVE_ENTRY_FRAMES,
} from '../config';
import { landWave } from '../__tests__/flightRig';
import { createWorld } from './world';
import { step } from './step';
import { movePaths } from './paths';
import { advanceWaves, levelCleared } from './waves';
import { damageEnemy } from './combat';

const BASE: WeaponLevels = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };
const IDLE: Input = { left: false, right: false };
const rng = createRng(41);

/** A world played at `rung`, with a ship nothing can hurt. */
function makeWorld(level: number, rung = level): World {
    const world = createWorld(level, rung, BASE, 3, 0, createRng(level * 13 + rung));
    world.ship.invulnerable = 1e9;
    return world;
}

/** The wave on screen gone at once (and every bomb), as if the last shot of a tick had killed it. */
function clearWave(world: World): void {
    for (const e of world.enemies) e.active = false;
    for (const b of world.bombs) b.active = false;
}

/** Steps with no input, clearing every signal but level-clear (a pickup or a lost life just goes on). */
function run(world: World, frames: number): void {
    for (let i = 0; i < frames; i++) {
        step(world, IDLE, rng);
        for (const s of world.shots) s.active = false;
        if (world.signal !== null && world.signal.type !== 'level-clear') world.signal = null;
    }
}

const alive = (world: World) => world.enemies.filter(e => e.active);

/** The live invaders match wave `w` of the rung: tier, bubble, shield and HP of every row. */
function expectWave(world: World, w: number, label: string): void {
    const rows = rungSpec(world.rung).waves[w];
    const live = alive(world);
    expect(live, `${label} count`).toHaveLength(rows.length * FORMATION_COLS);
    for (const e of live) {
        const row = rows[e.row];
        expect([e.tier, e.bubble], `${label} row ${e.row}`).toEqual([row.tier, row.bubble]);
        expect(e.maxHp, `${label} ${e.tier}`).toBe(ENEMY_HP[e.tier]);
        expect(e.hp).toBe(e.maxHp);
        expect(e.shield).toBe(BUBBLE_HP[e.bubble]);
    }
}

describe('waves — one at a time, in the ladder\'s order (D21)', () => {
    it('spawns every wave of the rung in order with its tiers and bubbles, WAVE_ENTRY_FRAMES after the last was cleared', () => {
        const world = makeWorld(9);
        expect(rungSpec(9).waves).toHaveLength(3);
        expectWave(world, 0, 'wave 0');
        for (let w = 1; w < 3; w++) {
            clearWave(world);
            run(world, WAVE_ENTRY_FRAMES - 1);
            expect(alive(world), `gap before wave ${w}`).toHaveLength(0);
            expect(world.wave).toBe(w - 1);
            run(world, 1);
            expect(world.wave).toBe(w);
            expect(world.waveDelay).toBe(0);
            expectWave(world, w, `wave ${w}`);
        }
    });

    it('a 4-row wave starts at y 170 and a 5-row wave at y 100, 85 px apart, 5 columns from x 130', () => {
        for (const [rung, top] of [[8, FORMATION_TOP_Y], [9, FORMATION_TOP_Y_5]] as const) {
            const world = makeWorld(Math.min(rung, LEVEL_CAP), rung);
            landWave(world);
            for (const e of alive(world)) {
                expect(e.x).toBe(FORMATION_LEFT_X + e.col * FORMATION_PITCH);
                expect(e.y, `r${rung} row ${e.row}`).toBe(top + e.row * FORMATION_PITCH);
            }
        }
    });

    it('a new wave settles at the level\'s current offset: the sway and the descent carry across waves (D22)', () => {
        const world = makeWorld(9);
        world.formation.offsetX = 12;
        world.formation.offsetY = 40;
        world.formation.dir = -1;
        clearWave(world);
        advanceWaves(world, rng);
        for (let i = 1; i < WAVE_ENTRY_FRAMES; i++) advanceWaves(world, rng);
        expect(world.wave).toBe(1);
        expect(world.formation).toEqual({ offsetX: 12, offsetY: 40, dir: -1 });
        // It flies in first (L9); its flights end in the slots at that offset.
        for (let i = 0; i < 2000 && world.entering; i++) movePaths(world);
        expect(world.entering).toBe(false);
        for (const e of alive(world)) {
            expect(e.x).toBe(FORMATION_LEFT_X + e.col * FORMATION_PITCH + 12);
            expect(e.y).toBe(FORMATION_TOP_Y_5 + e.row * FORMATION_PITCH + 40);
        }
    });

    it('level-clear never fires while waves remain; it fires once the last wave is cleared (negative)', () => {
        const world = makeWorld(15);
        const waves = rungSpec(15).waves.length;
        expect(waves).toBe(4);
        for (let w = 0; w < waves - 1; w++) {
            clearWave(world);
            for (let i = 0; i < WAVE_ENTRY_FRAMES; i++) {
                expect(levelCleared(world), `wave ${w} gap frame ${i}`).toBe(false);
                run(world, 1);
                expect(world.signal, `wave ${w} gap frame ${i}`).toBeNull();
            }
            expect(world.wave).toBe(w + 1);
        }
        clearWave(world);
        expect(levelCleared(world)).toBe(true);
        run(world, 1);
        expect(world.signal).toEqual({ type: 'level-clear' });
    });

    it('a new wave never spawns while a bomb is alive: the delay holds at 1 until the last bomb is gone (G7)', () => {
        const world = makeWorld(7);
        clearWave(world);
        const b = world.bombs[0];
        b.active = true; b.kind = 'toxin'; b.x = 20; b.y = 10; b.vx = 0; b.vy = 0;
        run(world, WAVE_ENTRY_FRAMES * 4);
        expect(world.wave).toBe(0);
        expect(world.waveDelay).toBe(1);
        expect(alive(world)).toHaveLength(0);
        b.active = false;
        run(world, 1);
        expect(world.wave).toBe(1);
        expectWave(world, 1, 'wave 1');
    });

    it('the last wave cleared leaves nothing pending: no wave index past the rung, no delay', () => {
        const world = makeWorld(4);
        expect(rungSpec(4).waves).toHaveLength(2);
        clearWave(world);
        run(world, WAVE_ENTRY_FRAMES);
        clearWave(world);
        for (let i = 0; i < 300; i++) advanceWaves(world, rng);
        expect(world.wave).toBe(1);
        expect(world.waveDelay).toBe(0);
        expect(alive(world)).toHaveLength(0);
    });
});

describe('bubbles (D18): the shield drains first, the leftover goes into the germ', () => {
    it('a bubble takes the first 2, a big bubble the first 6; a hit that bursts it hurts the germ with the rest, and it pops', () => {
        const world = makeWorld(LEVEL_CAP, 24); // wave 0: D+2 G+1 C+1 C+1 C+1
        const i = world.enemies.findIndex(e => e.active && e.bubble === 1);
        const e = world.enemies[i];
        expect(e.shield).toBe(2);
        damageEnemy(world, i, 1.5);
        expect([e.shield, e.hp]).toEqual([0.5, ENEMY_HP[e.tier]]);
        expect(world.pops.some(p => p.active)).toBe(false);
        damageEnemy(world, i, 1.5);
        expect(e.shield).toBe(0);
        expect(e.hp).toBeCloseTo(ENEMY_HP[e.tier] - 1, 9);
        expect(world.pops.filter(p => p.active)).toHaveLength(1);
        expect(e.active).toBe(true);
        const big = world.enemies.find(en => en.active && en.bubble === 2);
        expect(big?.shield).toBe(6);
    });

    it('hits to kill = ceil((tier HP + bubble HP) / power) for every tier, bubble and bullet power', () => {
        const world = makeWorld(1);
        const e = world.enemies[0];
        for (const tier of ['A', 'B', 'C', 'D', 'E', 'G'] as const) {
            for (const bubble of [0, 1, 2] as const) {
                for (const power of BULLET_POWER) {
                    e.active = true; e.tier = tier; e.hp = ENEMY_HP[tier]; e.maxHp = e.hp;
                    e.bubble = bubble; e.shield = BUBBLE_HP[bubble]; e.carrier = false;
                    let hits = 0;
                    while (e.active && hits < 100) { damageEnemy(world, 0, power); hits++; }
                    const expected = Math.ceil((ENEMY_HP[tier] + BUBBLE_HP[bubble]) / power - HP_EPSILON);
                    expect(hits, `${tier}+${bubble} at power ${power}`).toBe(expected);
                }
            }
        }
    });
});

describe('B6 — the hits invariance (structural)', () => {
    it('every wave of every level 1-20 at every rung it can plan spawns at ENEMY_HP of its tier, its shield 0, 2 or 6', () => {
        for (let level = 1; level <= LEVEL_CAP; level++) {
            for (let rung = Math.max(1, level - 2); rung <= Math.min(LADDER_LENGTH, level + 6); rung++) {
                const world = createWorld(level, rung, BASE, 3, 0, createRng(level * 31 + rung));
                const waves = rungSpec(rung).waves.length;
                for (let w = 0; w < waves; w++) {
                    expect(world.wave, `L${level} r${rung}`).toBe(w);
                    expectWave(world, w, `L${level} r${rung} w${w}`);
                    for (const e of alive(world)) expect([0, 2, 6]).toContain(e.shield);
                    clearWave(world);
                    for (let i = 0; i < WAVE_ENTRY_FRAMES; i++) advanceWaves(world, rng);
                }
                expect(world.wave).toBe(waves - 1);
            }
        }
        // ~5 s alone (it walks every planned rung of 20 levels): 30 s keeps it green when the machine is busy.
    }, 30_000);

    it('nothing but damage changes an invader\'s HP or shield: 600 frames of sway and descent with no hit', () => {
        const world = makeWorld(12);
        landWave(world);
        // Held, with no dive in these 600 frames: a germ flying above the nose could meet a fresh bolt in the
        // tick it is fired. Flight's own invariance is sim/flight.test.ts.
        world.diveTimer = -10_000;
        const before = alive(world).map(e => [e.hp, e.maxHp, e.shield, e.bubble]);
        run(world, 600);
        expect(alive(world).map(e => [e.hp, e.maxHp, e.shield, e.bubble])).toEqual(before);
        expect(world.formation.offsetY).toBeGreaterThan(0);
    });
});

describe('waves — lifecycle', () => {
    it('the continue flow keeps the world: after lives-out and lives given back, the same wave plays on', () => {
        const world = makeWorld(7);
        clearWave(world);
        run(world, WAVE_ENTRY_FRAMES);
        expect(world.wave).toBe(1);
        const live = alive(world).length;
        world.lives = 1;
        world.ship.invulnerable = 0;
        const b = world.bombs[0];
        b.active = true; b.kind = 'toxin'; b.x = world.ship.x; b.y = world.ship.y; b.vx = 0; b.vy = 0;
        step(world, IDLE, rng);
        expect(world.signal).toEqual({ type: 'lives-out' });
        world.signal = null;
        world.lives = 3;
        run(world, 1);
        expect(world.wave).toBe(1);
        expect(alive(world)).toHaveLength(live);
    });
});
