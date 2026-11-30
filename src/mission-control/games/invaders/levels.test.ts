import { describe, it, expect, vi, afterEach } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { EnemyTier, WeaponLevels } from './types';
import { LADDER_LENGTH, levelSpec, rungSpec, type RungSpec } from './levels';
import { LADDER_SOURCE } from './ladder';
import {
    AIMED_DROP_FIRST_LEVEL, BOMB_FIRST_LEVEL, BOMB_INTERVAL_MIN_SPREAD, BUBBLE_HP, DESCEND_STEP_MAX, DROP_FIRST_LEVEL,
    ENEMY_HP, FORMATION_COLS, LEVEL_CAP, MAX_FORMATION_ROWS,
} from './config';
import { createRng } from './rng';
import { createWorld } from './sim/world';

const BASE: WeaponLevels = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };
const GAME_DIR = dirname(fileURLToPath(import.meta.url));

/** Table 4.5: [waves, rows per wave, enemies, bubbled, HP] of rungs 1-26. */
const TABLE_4_5: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [1, 4, 20, 0, 30], [2, 4, 40, 0, 50], [1, 4, 20, 0, 60], [2, 4, 40, 0, 75], [2, 4, 40, 0, 130], [2, 4, 40, 0, 190],
    [3, 4, 60, 10, 205], [3, 4, 60, 15, 215], [3, 5, 75, 55, 395], [3, 5, 75, 75, 535], [3, 5, 75, 75, 675],
    [4, 5, 100, 100, 720], [4, 5, 100, 100, 1060], [4, 5, 100, 100, 1320], [4, 5, 100, 100, 1660], [4, 5, 100, 100, 1820],
    [5, 5, 125, 125, 1905], [5, 5, 125, 125, 1985], [6, 5, 150, 150, 2070], [6, 5, 150, 150, 2190], [6, 5, 150, 150, 2390],
    [6, 5, 150, 150, 2590], [6, 5, 150, 150, 2830], [6, 5, 150, 150, 2910], [6, 5, 150, 150, 2910], [6, 5, 150, 150, 2910],
];
const RUNGS = Array.from({ length: LADDER_LENGTH }, (_, i) => i + 1);
const LEVELS = Array.from({ length: LEVEL_CAP }, (_, i) => i + 1);

/** A parsed wave written back as the ladder writes it: "D+1 C B". */
const waveText = (spec: RungSpec, wave: number): string =>
    spec.waves[wave].map(row => (row.bubble === 0 ? row.tier : `${row.tier}+${row.bubble}`)).join(' ');
const rowsOf = (spec: RungSpec) => spec.waves.flat();

describe('rungSpec — the ladder of table 4.5', () => {
    it('parses into 26 rungs, each with its own number', () => {
        expect(LADDER_LENGTH).toBe(26);
        expect(LADDER_SOURCE).toHaveLength(LADDER_LENGTH);
        for (const r of RUNGS) expect(rungSpec(r).rung).toBe(r);
    });

    it('every rung has the waves, rows per wave, enemies, bubbled count and HP of the table', () => {
        for (const r of RUNGS) {
            const spec = rungSpec(r);
            const [waves, rows, enemies, bubbled, hp] = TABLE_4_5[r - 1];
            expect(spec.waves, `r${r} waves`).toHaveLength(waves);
            for (const wave of spec.waves) expect(wave, `r${r} rows`).toHaveLength(rows);
            expect(rowsOf(spec).length * FORMATION_COLS, `r${r} enemies`).toBe(enemies);
            expect(rowsOf(spec).filter(row => row.bubble > 0).length * FORMATION_COLS, `r${r} bubbled`).toBe(bubbled);
            expect(spec.hp, `r${r} HP`).toBe(hp);
        }
    });

    it('a rung\'s HP is its 5-invader rows summed: tier HP plus bubble HP, nothing scaled', () => {
        for (const r of RUNGS) {
            const sum = rowsOf(rungSpec(r)).reduce((acc, row) => acc + FORMATION_COLS * (ENEMY_HP[row.tier] + BUBBLE_HP[row.bubble]), 0);
            expect(rungSpec(r).hp, `r${r}`).toBe(sum);
        }
    });

    it('holds the rows top first as table 4.5 writes them (spot checks), and every wave round-trips to ladder.ts', () => {
        expect(waveText(rungSpec(1), 0)).toBe('B B A A');
        expect(waveText(rungSpec(3), 0)).toBe('C C B B');
        expect([0, 1, 2].map(w => waveText(rungSpec(7), w))).toEqual(['D E B B', 'D+1 C B B', 'D+1 C B B']);
        expect(waveText(rungSpec(12), 1)).toBe('D+2 E+1 C+1 C+1 C+1');
        expect([0, 5].map(w => waveText(rungSpec(23), w))).toEqual(['D+2 G+2 G+2 G+2 G+2', 'D+2 G+2 G+2 G+2 E+2']);
        for (const r of RUNGS) {
            rungSpec(r).waves.forEach((_, w) => expect(waveText(rungSpec(r), w)).toBe(LADDER_SOURCE[r - 1][w]));
        }
    });

    it('a tier appears only from its first rung (B 1, C 3, D 5, E 6, G 10), bubbles from 7, big bubbles from 12', () => {
        const first: Readonly<Record<EnemyTier, number>> = { A: 1, B: 1, C: 3, D: 5, E: 6, G: 10 };
        for (const r of RUNGS) {
            for (const row of rowsOf(rungSpec(r))) {
                expect(r, `r${r} has ${row.tier}`).toBeGreaterThanOrEqual(first[row.tier]);
                if (row.bubble === 1) expect(r, `r${r} has a bubble`).toBeGreaterThanOrEqual(7);
                if (row.bubble === 2) expect(r, `r${r} has a big bubble`).toBeGreaterThanOrEqual(12);
            }
        }
        for (const [tier, r] of Object.entries(first)) {
            expect(rowsOf(rungSpec(r)).some(row => row.tier === tier), `${tier} at r${r}`).toBe(true);
        }
        expect(rowsOf(rungSpec(7)).some(row => row.bubble === 1)).toBe(true);
        expect(rowsOf(rungSpec(12)).some(row => row.bubble === 2)).toBe(true);
    });

    it('clamps to 1..26 and returns the same frozen object on every call (it is read per tick)', () => {
        expect(rungSpec(0)).toBe(rungSpec(1));
        expect(rungSpec(-3)).toBe(rungSpec(1));
        expect(rungSpec(Number.NaN)).toBe(rungSpec(1));
        expect(rungSpec(27)).toBe(rungSpec(26));
        expect(rungSpec(999)).toBe(rungSpec(26));
        expect(rungSpec(4.8)).toBe(rungSpec(4));
        expect(rungSpec(9)).toBe(rungSpec(9));
        expect(Object.isFrozen(rungSpec(9))).toBe(true);
        expect(Object.isFrozen(rungSpec(9).waves)).toBe(true);
        expect(Object.isFrozen(rungSpec(9).waves[0])).toBe(true);
        expect(Object.isFrozen(rungSpec(9).waves[0][0])).toBe(true);
    });
});

describe('levels.ts — a bad ladder token throws at import', () => {
    afterEach(() => {
        vi.doUnmock('./ladder');
        vi.resetModules();
    });

    const importWith = async (source: readonly (readonly string[])[]): Promise<unknown> => {
        vi.resetModules();
        vi.doMock('./ladder', () => ({ LADDER_SOURCE: source }));
        return import('./levels');
    };
    const good = (): string[][] => LADDER_SOURCE.map(rung => [...rung]);

    it('loads with the real ladder (the control)', async () => {
        await expect(importWith(good())).resolves.toBeDefined();
    });

    // '' is a doubled space: "B  A A".
    for (const bad of ['X', 'E+3', 'e', 'B+', 'B+1+1', 'AB', '']) {
        it(`refuses the token "${bad}"`, async () => {
            const source = good();
            source[0][0] = `B ${bad} A A`;
            await expect(importWith(source)).rejects.toThrow(/ladder/i);
        });
    }

    it('refuses a ladder that is not 26 rungs long, and a wave of more than 5 rows', async () => {
        await expect(importWith(good().slice(0, 25))).rejects.toThrow(/ladder/i);
        const tall = good();
        tall[0][0] = 'B B A A A A';
        await expect(importWith(tall)).rejects.toThrow(/ladder/i);
    });
});

describe('levelSpec — flight of table 5.3', () => {
    /** [loops, laps, loop px/f, hook px/f, dive every s] of levels 3-20. */
    const ALL = ['circle', 'ellipse', 'snake', 'figure8', 'wide', 'loops'];
    const TABLE_5_3: ReadonlyArray<readonly [readonly string[], number, number, number, number]> = [
        [['circle'], 1, 2.6, 3.0, 11.0], [['circle', 'ellipse'], 1, 2.7, 3.1, 10.6], [['ellipse', 'snake'], 1, 2.8, 3.2, 10.2],
        [['snake', 'figure8'], 1, 2.9, 3.3, 9.8], [['figure8', 'wide'], 1, 3.0, 3.4, 9.4], [['wide', 'loops'], 1, 3.1, 3.5, 9.0],
        [ALL, 1, 3.2, 3.6, 8.6], [ALL, 2, 3.3, 3.7, 8.2], [ALL, 2, 3.4, 3.8, 7.8], [ALL, 2, 3.5, 3.9, 7.4],
        [ALL, 2, 3.6, 4.0, 7.0], [ALL, 2, 3.7, 4.1, 6.6], [ALL, 2, 3.8, 4.2, 6.2], [ALL, 2, 3.9, 4.3, 5.8],
        [ALL, 2, 4.0, 4.4, 5.4], [ALL, 2, 4.0, 4.5, 5.0], [ALL, 2, 4.0, 4.5, 5.0], [ALL, 2, 4.0, 4.5, 5.0],
    ];

    it('L1 and L2 stay static: flight is null', () => {
        expect(levelSpec(1).flight).toBeNull();
        expect(levelSpec(2).flight).toBeNull();
    });

    it('L3-L20 fly the loops, laps, speeds and dive interval of the table; past L20 plays like L20', () => {
        for (let level = 3; level <= LEVEL_CAP; level++) {
            const [loops, laps, pathSpeed, hookSpeed, diveSeconds] = TABLE_5_3[level - 3];
            expect(levelSpec(level).flight, `L${level}`).toEqual({ loops, laps, pathSpeed, hookSpeed, diveFrames: Math.round(diveSeconds * 60) });
            expect(Object.isFrozen(levelSpec(level).flight)).toBe(true);
        }
        expect(levelSpec(21).flight).toBe(levelSpec(20).flight);
    });

    it('the hook gives at least 123 frames of notice at every level (710 px of path / hook speed)', () => {
        for (let level = 3; level <= LEVEL_CAP; level++) {
            const flight = levelSpec(level).flight;
            expect(flight).not.toBeNull();
            expect(710 / (flight?.hookSpeed ?? Number.POSITIVE_INFINITY), `L${level}`).toBeGreaterThanOrEqual(123);
        }
    });
});

describe('levelSpec — bombs by row, aimed drops and the descent cap (D20, D22)', () => {
    it('bomberRows: row 0 throws toxin from L5, row 1 drops from L7, rows 2-4 never; one frozen entry per row', () => {
        for (const level of LEVELS) {
            const rows = levelSpec(level).bomberRows;
            expect(rows, `L${level}`).toHaveLength(MAX_FORMATION_ROWS);
            expect(Object.isFrozen(rows)).toBe(true);
            expect(rows[0], `L${level} row 0`).toBe(level >= BOMB_FIRST_LEVEL ? 'toxin' : null);
            expect(rows[1], `L${level} row 1`).toBe(level >= DROP_FIRST_LEVEL ? 'drop' : null);
            expect(rows.slice(2), `L${level} rows 2-4`).toEqual([null, null, null]);
        }
        expect([BOMB_FIRST_LEVEL, DROP_FIRST_LEVEL]).toEqual([5, 7]);
    });

    it(`drops aim at the ship from L${AIMED_DROP_FIRST_LEVEL} (10), never before`, () => {
        expect(AIMED_DROP_FIRST_LEVEL).toBe(10);
        for (const level of LEVELS) expect(levelSpec(level).aimedDrops, `L${level}`).toBe(level >= AIMED_DROP_FIRST_LEVEL);
    });

    it(`the descent is 0 to L5, 16 at L6, then +4 a level, never more than DESCEND_STEP_MAX (${DESCEND_STEP_MAX}) from L7`, () => {
        expect(DESCEND_STEP_MAX).toBe(20);
        const expected = LEVELS.map(level => (level < 6 ? 0 : level === 6 ? 16 : 20));
        expect(LEVELS.map(level => levelSpec(level).descendStep)).toEqual(expected);
    });
});

describe('levelSpec — the bomb and sway ramp (unchanged)', () => {
    it('L1 and L2: no sway, no descent, nothing throws', () => {
        for (const level of [1, 2]) {
            const spec = levelSpec(level);
            expect(spec.swaySpeed).toBe(0);
            expect(spec.descendStep).toBe(0);
            expect(spec.bomberRows.every(kind => kind === null)).toBe(true);
        }
    });

    it('L3 sways slowly, L4 faster; nothing throws before L5, where row 0 throws toxin', () => {
        expect(levelSpec(3).swaySpeed).toBeGreaterThan(0);
        expect(levelSpec(4).swaySpeed).toBeGreaterThan(levelSpec(3).swaySpeed);
        expect(levelSpec(4).bomberRows.every(kind => kind === null)).toBe(true);
        expect(levelSpec(5).bomberRows[0]).toBe('toxin');
        expect(levelSpec(5).bombSpeed).toBeGreaterThan(0);
        expect(levelSpec(5).descendStep).toBe(0);
    });

    it('L6+: the formation steps down; bombs, bomb speed and sway grow until L20', () => {
        expect(levelSpec(6).descendStep).toBeGreaterThan(0);
        for (let level = 6; level < LEVEL_CAP; level++) {
            const a = levelSpec(level);
            const b = levelSpec(level + 1);
            expect(b.bombSpeed).toBeGreaterThanOrEqual(a.bombSpeed);
            expect(b.bombIntervalMax).toBeLessThanOrEqual(a.bombIntervalMax);
            expect(b.descendStep).toBeGreaterThanOrEqual(a.descendStep);
            expect(b.swaySpeed).toBeGreaterThanOrEqual(a.swaySpeed);
        }
    });

    // From L17 both ends used to floor at 60: every thrower rolled 60, so they all dropped together, forever.
    it(`every bombing level keeps its interval at least ${BOMB_INTERVAL_MIN_SPREAD} frames wide, so throwers fall out of step`, () => {
        for (let level = BOMB_FIRST_LEVEL; level <= LEVEL_CAP; level++) {
            const spec = levelSpec(level);
            expect(spec.bombIntervalMax - spec.bombIntervalMin, `L${level}`).toBeGreaterThanOrEqual(BOMB_INTERVAL_MIN_SPREAD);
            const world = createWorld(level, level, BASE, 3, 0, createRng(level));
            const first = new Set(world.enemies.filter(e => e.active && spec.bomberRows[e.row] !== null).map(e => e.bombCooldown));
            expect(first.size, `L${level} distinct initial bomb cooldowns ${[...first].join(',')}`).toBeGreaterThanOrEqual(2);
        }
    });

    it('caps at L20 and reads a bad level as a sane one; the same frozen object every call', () => {
        expect(levelSpec(21)).toBe(levelSpec(LEVEL_CAP));
        expect(levelSpec(999)).toBe(levelSpec(LEVEL_CAP));
        expect(levelSpec(0)).toBe(levelSpec(1));
        expect(levelSpec(Number.NaN)).toBe(levelSpec(1));
        expect(levelSpec(Number.POSITIVE_INFINITY)).toBe(levelSpec(1));
        expect(levelSpec(5.7)).toBe(levelSpec(5));
        expect(levelSpec(7)).toBe(levelSpec(7));
        expect(Object.isFrozen(levelSpec(7))).toBe(true);
        for (const level of LEVELS) expect(levelSpec(level).level).toBe(level);
    });
});

describe('the hits rule is structural: no level scaling anywhere in the game', () => {
    // Built from halves, so this file does not match itself (a constant's own name would).
    const SCALE_NAME = 'hp' + 'Scale';
    const GROWTH_NAME = 'HP_' + 'GROWTH';

    function filesUnder(dir: string): string[] {
        return readdirSync(dir).flatMap(name => {
            const path = join(dir, name);
            return statSync(path).isDirectory() ? filesUnder(path) : [path];
        });
    }

    it(`no file of the game folder contains "${SCALE_NAME}" or "${GROWTH_NAME}"`, () => {
        const files = filesUnder(GAME_DIR).filter(f => /\.(ts|tsx)$/.test(f));
        expect(files.length).toBeGreaterThan(40);
        const bad = files.filter(f => {
            const text = readFileSync(f, 'utf8');
            return text.includes(SCALE_NAME) || text.includes(GROWTH_NAME);
        });
        expect(bad).toEqual([]);
    });
});
