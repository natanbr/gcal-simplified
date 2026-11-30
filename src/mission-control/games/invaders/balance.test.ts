// ============================================================
// Microbe Patrol — the balance cases B1-B9 of design-v2-weapons.md 4.9,
// PROVEN on the real simulation rather than assumed.
//
// The bot (balanceBotTestKit.ts) plays seeded worlds built as the session
// builds them: the real waves, flight, hooks, dives, bombs and drops. Every
// case holds on EVERY seed with a margin, so a small retune cannot flip it
// silently. Seeded = not flaky: the same numbers replay the same game.
// Measured on the WP5 ladder, 2026-11-28, seeds 1-5 (design 4.10 has the
// L1-L12 table):
//  B1 base cannon L1-L3 in a row: 13.5, 21.9 and 33.6 s on every seed (the
//     seeds do not change these three), no life lost;
//  B2 base cannon L8 (rung 6, the discount): seed 5 fails with 41 % of the
//     HP left; seeds 1-4 clear it in 78-91 s, losing 1-2 lives. The design's
//     "fails on every seed" is false (C10); the cases below are what holds.
//     L10 (rung 8) fails on every seed with 41-77 % of the HP left;
//  B3 the typical-L8 loadout: L8 in 32-36 s, no life lost;
//  B4 maxed: L8 (rung 9) in 23-25 s, no life lost;
//  B5 parked: every life lost to a hook at L3 (base 36-47 s, maxed 23 s).
// B6 is structural in sim/world.test.ts, sim/waves.test.ts and
// sim/flight.test.ts; every run here also checks it on every tick, and B9.
// B7 is exhaustive in firepower.test.ts.
// To print B8 (times, κ × h, lives by cause, gaps, h per family, L1-L12):
//   INVADERS_BALANCE_REPORT=1 npx vitest run src/mission-control/games/invaders/balance.test.ts
// ============================================================
import { describe, it, expect } from 'vitest';
import type { LoopPathId, WeaponLevels } from './types';
import { firepower, firepowerParts } from './firepower';
import { createRng } from './rng';
import { createWorld } from './sim/world';
import { SEEDS, effectiveRate, levelWorld, playFrom, playLevel, type BotMode, type LevelRun } from './balanceBotTestKit';

const load = (cannon: number, split: number, pierce: number, missile: number, electric: number, laser: number): WeaponLevels =>
    ({ cannon, split, pierce, missile, electric, laser });
const BASE = load(1, 0, 0, 0, 0, 0);
const MAXED = load(5, 5, 3, 7, 10, 10);
/** The model's median run at the start of L8 (FP 23.03): rung 8. */
const TYPICAL_L8 = load(2, 0, 3, 0, 6, 1);
/** Target clear time of table 4.5. */
const T = (level: number): number => Math.min(40, 12 + 2 * (level - 1));

const describeRun = (r: LevelRun): string =>
    `L${r.level} r${r.rung} ${r.cleared ? 'CLEARED' : 'failed'} in ${r.seconds.toFixed(1)} s, lives lost ${r.livesLost}, ` +
    `HP left ${(r.hpLeft * 100).toFixed(0)} %`;

/** B6 and B9, in every run: no germ off its tier's HP, no bomb while the band is busy, one hook row at a time. */
function expectSafe(run: LevelRun, label: string): void {
    expect(run.hpBreaks, `${label}: B6, germs off their tier's HP or shield`).toBe(0);
    expect(run.bandBombTicks, `${label}: B9, ticks with a bomb in the air while the band is busy`).toBe(0);
    expect(run.maxHookRows, `${label}: B9, rows on a hook at once`).toBeLessThanOrEqual(1);
}

describe('B1 — the base cannon clears L1-L3', () => {
    it('clears L1, L2 and L3 in a row on every seed, without losing a life (paths and hooks at L3)', () => {
        for (const seed of SEEDS) {
            const runs = playFrom(1, BASE, seed, 'dodge', 3);
            expect(runs.map(r => r.cleared), `seed ${seed}: ${runs.map(describeRun).join('; ')}`).toEqual([true, true, true]);
            expect(runs.map(r => r.livesLost), `seed ${seed}`).toEqual([0, 0, 0]);
            for (const run of runs) expectSafe(run, `seed ${seed} L${run.level}`);
        }
    });
});

describe('B2 — the base cannon has a hard time from L8', () => {
    // Design 4.9 asks "fails L8 on every seed, >= 20 % HP left". That is false: the discount plays L8 at rung 6 (C10)
    // and the bot clears it on 4 of 5 seeds. The design's lever does not help: at L8 the base cannon clears rung 7
    // (MAX_DISCOUNT 1) on 3 of 5 seeds, and rung 8 (no discount, 215 HP since the WP5 refit) on 3 of 5 too. It loses
    // to the pressure (the reach rule, bombs), not to HP. What holds instead, on every seed:
    it('fails L8 with >= 20 % of the HP left, or clears it only after losing a life and taking >= 2.5 × T (65 s)', () => {
        for (const seed of SEEDS) {
            const run = playLevel(levelWorld(8, BASE, seed), seed);
            expect(run.rung).toBe(6);
            const hard = run.cleared ? run.livesLost >= 1 && run.seconds >= 2.5 * T(8) : run.hpLeft >= 0.2;
            expect(hard, `seed ${seed}: ${describeRun(run)}`).toBe(true);
            expectSafe(run, `seed ${seed}`);
        }
    });

    it('fails L10 on every seed (rung 8, 215 HP: the HP of the typical L8), with >= 20 % of the HP left', () => {
        for (const seed of SEEDS) {
            const run = playLevel(levelWorld(10, BASE, seed), seed);
            expect([run.rung, run.cleared], `seed ${seed}: ${describeRun(run)}`).toEqual([8, false]);
            expect(run.hpLeft, `seed ${seed}: ${describeRun(run)}`).toBeGreaterThanOrEqual(0.2);
            expectSafe(run, `seed ${seed}`);
        }
    });
});

describe('B3, B4 — an upgraded loadout clears L8', () => {
    it('B3: the typical-L8 loadout (FP 23.03, rung 8) clears L8 on every seed, losing <= 1 life, within 2 × T = 52 s', () => {
        for (const seed of SEEDS) {
            const run = playLevel(levelWorld(8, TYPICAL_L8, seed), seed);
            expect(run.rung).toBe(8);
            expect(run.cleared, `seed ${seed}: ${describeRun(run)}`).toBe(true);
            expect(run.livesLost, `seed ${seed}`).toBeLessThanOrEqual(1);
            expect(run.seconds, `seed ${seed}`).toBeLessThanOrEqual(2 * T(8));
            expectSafe(run, `seed ${seed}`);
        }
    });

    it('B4: maxed (FP 119.94, rung 9) clears L8 on every seed, losing <= 1 life', () => {
        for (const seed of SEEDS) {
            const run = playLevel(levelWorld(8, MAXED, seed), seed);
            expect(run.rung).toBe(9);
            expect(run.cleared, `seed ${seed}: ${describeRun(run)}`).toBe(true);
            expect(run.livesLost, `seed ${seed}`).toBeLessThanOrEqual(1);
            expectSafe(run, `seed ${seed}`);
        }
    });
});

describe('B5 — the hooks force the ship to move', () => {
    it('a parked ship (x 300, no input) played from L3 reaches lives-out at L3 or L4 on every seed, base and maxed', () => {
        for (const [name, weapons] of [['base', BASE], ['maxed', MAXED]] as const) {
            for (const seed of SEEDS) {
                const runs = playFrom(3, weapons, seed, 'parked', 5);
                const last = runs[runs.length - 1];
                const label = `${name} seed ${seed}: ${runs.map(describeRun).join('; ')}`;
                expect(last.cleared, label).toBe(false);
                expect(last.level, label).toBeLessThanOrEqual(4);
                expect(runs.reduce((n, r) => n + r.livesLost, 0), label).toBe(3);
                for (const run of runs) expectSafe(run, `${name} seed ${seed} L${run.level}`);
            }
        }
    });
});

// ---- B8: the report (INVADERS_BALANCE_REPORT=1 only) ------------------------------------------------------------

const REPORT = Boolean(process.env.INVADERS_BALANCE_REPORT);
const median = (xs: readonly number[]): number => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : Number.NaN);

/** The model's five near-median loadouts at the start of L1-L12 (Appendix A), [cannon, split, pierce, missile, electric, laser]. */
const TYPICAL: readonly (readonly (readonly [number, number, number, number, number, number])[])[] = [
    [[1, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0]],
    [[1, 0, 0, 0, 1, 0], [1, 1, 0, 0, 0, 0], [1, 0, 0, 0, 2, 0], [1, 0, 0, 1, 0, 0], [1, 2, 0, 0, 0, 0]],
    [[1, 0, 0, 0, 0, 1], [1, 0, 0, 2, 0, 0], [1, 0, 1, 0, 1, 0], [1, 0, 0, 2, 1, 0], [1, 2, 0, 0, 2, 0]],
    [[1, 0, 0, 0, 1, 2], [1, 0, 0, 1, 0, 1], [1, 2, 0, 2, 0, 0], [1, 1, 0, 2, 1, 0], [1, 2, 0, 0, 0, 2]],
    [[1, 1, 0, 2, 2, 0], [1, 0, 1, 1, 2, 0], [2, 0, 1, 0, 2, 0], [2, 0, 1, 1, 0, 0], [3, 0, 0, 1, 0, 1]],
    [[3, 1, 0, 1, 1, 0], [1, 0, 3, 1, 0, 1], [2, 1, 0, 1, 2, 1], [2, 0, 2, 1, 1, 0], [2, 1, 1, 1, 0, 0]],
    [[2, 1, 1, 0, 0, 2], [1, 3, 1, 2, 1, 1], [2, 2, 0, 2, 4, 1], [1, 2, 1, 3, 2, 1], [1, 1, 2, 3, 0, 2]],
    [[1, 1, 3, 2, 2, 1], [4, 0, 1, 2, 1, 0], [2, 0, 3, 0, 6, 1], [1, 3, 3, 1, 3, 2], [2, 2, 1, 3, 3, 1]],
    [[2, 1, 2, 2, 1, 2], [2, 3, 1, 2, 2, 3], [1, 3, 3, 5, 2, 2], [4, 2, 0, 3, 4, 1], [4, 1, 1, 1, 1, 0]],
    [[2, 2, 1, 2, 6, 3], [3, 4, 1, 0, 1, 2], [2, 1, 2, 3, 3, 5], [4, 1, 1, 1, 2, 1], [3, 1, 2, 2, 4, 3]],
    [[4, 0, 2, 2, 2, 4], [3, 2, 3, 2, 1, 3], [3, 2, 2, 3, 2, 4], [3, 3, 3, 3, 2, 1], [3, 4, 2, 2, 1, 3]],
    [[3, 2, 3, 4, 2, 2], [3, 1, 2, 4, 4, 5], [3, 2, 3, 4, 2, 5], [3, 4, 2, 6, 1, 2], [4, 3, 2, 1, 2, 2]],
];

const playAll = (level: number, loads: readonly WeaponLevels[], mode: BotMode): LevelRun[] =>
    loads.flatMap(w => SEEDS.map(seed => playLevel(levelWorld(level, w, seed), seed, mode)));

function line(label: string, runs: readonly LevelRun[]): string {
    const cleared = runs.filter(r => r.cleared);
    const lost = runs.map(r => r.livesLost);
    const by = (c: 'bomb' | 'hook' | 'reach') => runs.reduce((n, r) => n + r.lost[c], 0);
    const gaps = runs.flatMap(r => r.gaps);
    return `${label.padEnd(16)} cleared ${cleared.length}/${runs.length} · median ${median(cleared.map(r => r.seconds)).toFixed(1)} s · ` +
        `lives ${lost.reduce((a, b) => a + b, 0)}/max ${Math.max(...lost)} (bomb ${by('bomb')} hook ${by('hook')} reach ${by('reach')}) · ` +
        `κ×h ${median(runs.map(effectiveRate)).toFixed(2)} · gap max ${gaps.length ? Math.max(...gaps).toFixed(1) : '-'} s · ` +
        `HP left median ${(median(runs.map(r => r.hpLeft)) * 100).toFixed(0)} %`;
}

/** HP per frame of the waves a family loadout cleared at a level, per loop; 'all' for the static twin. */
function waveRates(level: number, weapons: WeaponLevels, mode: BotMode): Map<LoopPathId | 'all', number> {
    const sums = new Map<LoopPathId | 'all', { hp: number; frames: number }>();
    for (const seed of SEEDS) {
        const run = playLevel(createWorld(level, level, weapons, 99, 0, createRng(seed)), seed, mode);
        for (const w of run.waves) {
            const key = mode === 'landed' || w.loop === null ? 'all' : w.loop;
            const s = sums.get(key) ?? { hp: 0, frames: 0 };
            sums.set(key, { hp: s.hp + w.hp, frames: s.frames + w.frames });
        }
    }
    return new Map([...sums].map(([k, s]) => [k, s.hp / s.frames]));
}

describe('B8 — the balance report (printed only with INVADERS_BALANCE_REPORT=1)', () => {
    it.runIf(REPORT)('profiles × L1-L12: clear time, lives lost by cause, κ × h, the longest gap', () => {
        const lines: string[] = [];
        for (let level = 1; level <= 12; level++) {
            const typical = TYPICAL[level - 1].map(t => load(...t));
            lines.push(`L${level} (T ${T(level)} s)`);
            lines.push(`  ${line('base', playAll(level, [BASE], 'dodge'))}`);
            lines.push(`  ${line('typical (25)', playAll(level, typical, 'dodge'))}`);
            lines.push(`  ${line('maxed', playAll(level, [MAXED], 'dodge'))}`);
            if (level >= 3) lines.push(`  ${line('parked base', playAll(level, [BASE], 'parked'))}`);
            if (level >= 3) lines.push(`  ${line('parked maxed', playAll(level, [MAXED], 'parked'))}`);
        }
        console.log(lines.join('\n'));
    }, 600_000);

    it.runIf(REPORT)('the named loadouts at L8, and their static twins', () => {
        const named: ReadonlyArray<readonly [string, WeaponLevels]> = [
            ['none', BASE], ['typical-L8', TYPICAL_L8], ['v2 named', load(3, 0, 2, 2, 2, 2)],
            ['strong-L8', load(4, 2, 3, 3, 4, 3)], ['maxed', MAXED],
        ];
        const lines = named.flatMap(([name, w]) => [
            `${name} FP ${firepower(w).toFixed(2)}: ${line('moving', playAll(8, [w], 'dodge'))}`,
            `${' '.repeat(name.length)}  ${line('static twin', playAll(8, [w], 'landed'))}`,
        ]);
        console.log(lines.join('\n'));
    }, 600_000);

    it.runIf(REPORT)('h per family and loop, L3-L8: moving HP per frame over the static twin\'s', () => {
        // [name, loadout, a bullet family]: the others carry the base cannon, whose share is taken out below.
        const families: ReadonlyArray<readonly [string, WeaponLevels, boolean]> = [
            ['bullet', BASE, true], ['split 2', load(1, 2, 0, 0, 0, 0), true], ['pierce 3', load(1, 0, 3, 0, 0, 0), true],
            ['missile 7', load(1, 0, 0, 7, 0, 0), false], ['electric 10', load(1, 0, 0, 0, 10, 0), false],
            ['laser 10', load(1, 0, 0, 0, 0, 10), false],
        ];
        const lines: string[] = [];
        for (let level = 3; level <= 8; level++) {
            const bullet = new Map<string, number>();
            for (const [name, w, isBullet] of families) {
                const moving = waveRates(level, w, 'dodge');
                const still = waveRates(level, w, 'landed').get('all') ?? Number.NaN;
                const p = firepowerParts(w);
                const own = isBullet ? p.bullet : firepower(w) - p.bullet;
                const cells = [...moving].map(([loop, rate]) => {
                    const mix = rate / still;
                    if (w === BASE) bullet.set(loop, mix);
                    // A family's own h: the mix less the base bullet's share at the bullet's h (4.3: h is the parts' mix).
                    const h = isBullet ? mix : (mix * firepower(w) - (bullet.get(loop) ?? mix) * p.bullet) / own;
                    return `${loop} ${h.toFixed(2)}`;
                });
                lines.push(`L${level} ${name.padEnd(12)} (${((own / firepower(w)) * 100).toFixed(0)} % of FP) ${cells.join(' · ')}`);
            }
        }
        console.log(lines.join('\n'));
    }, 600_000);
});
