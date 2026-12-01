// ============================================================
// Microbe Patrol — the development path, L1-L20 (owner, 2026-11-30).
// devPathTestKit.ts builds the path from the real config; this file checks
// what the path must be, and renders docs/tasks/space-invaders/
// development-path.md. With DEV_PATH_WRITE=1 it also plays the max and half
// loadouts on the balance bot (seeds 1-5, about a minute) and writes the
// file. Without it, the plan tables in the committed file must still match
// the config: a retune that moves them fails here until the file is
// regenerated:
//   DEV_PATH_WRITE=1 npx vitest run src/mission-control/games/invaders/devPath.test.ts
// ============================================================
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { WeaponLevels } from './types';
import { BUBBLE_HP, CARRIERS_EARLY, CARRIERS_LATE, ENEMY_HP } from './config';
import { levelSpec } from './levels';
import { FP_REF, planRung } from './levelPlan';
import { firepower } from './firepower';
import { scoreUpgradeQuiz } from './upgradeRules';
import { SEEDS, levelWorld, playLevel } from './balanceBotTestKit';
import {
    BASE_LOADOUT, PROFILES, afterCapsule, attackLine, bulletsFor, cardsText, devPath, enemiesOf, loadoutText,
    modelSeconds, movementLine, stepName, targetSeconds, type DevPathLevel, type ProfileId,
} from './devPathTestKit';

const WRITE = process.env.DEV_PATH_WRITE === '1';
const DOC = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../docs/tasks/space-invaders/development-path.md');
const MAXED: WeaponLevels = { cannon: 6, split: 3, pierce: 3, missile: 5, electric: 5, laser: 5 };
const steps = (w: Readonly<WeaponLevels>): number => w.cannon - 1 + w.split + w.pierce + w.missile + w.electric + w.laser;
const path = devPath();

// ---- The markdown ----------------------------------------------------------------------------------------------

const s1 = (n: number): string => n.toFixed(1);

function profileTable(profile: 'max' | 'half'): string {
    const head = '| L | Loadout at the start | FP | Rung | Bullets | Time, model | 1 right gives | 3 right then offers |\n' +
        '|---|---|---|---|---|---|---|---|\n';
    return head + path.map(({ level, profiles }) => {
        const p = profiles[profile];
        return `| ${level} | ${loadoutText(p.weapons)} | ${p.fp.toFixed(2)} | ${p.rung} | ${p.bullets} | ${s1(p.modelSeconds)} s | ` +
            `${stepName(p.weapons, p.baseStep)} | ${cardsText(p.weapons, p)} |`;
    }).join('\n');
}

function noneTable(): string {
    return '| L | Rung | Bullets | Time, model |\n|---|---|---|---|\n' + path.map(({ level, profiles: { none } }) =>
        `| ${level} | ${none.rung} | ${none.bullets} | ${s1(none.modelSeconds)} s |`).join('\n');
}

/** The tables that follow from the config alone: the committed file must hold them unchanged. */
function planTables(): string {
    return '### max: every capsule 3 or 4 right, the first card\n\n' + profileTable('max') + '\n\n' +
        '### half: every capsule 1 or 2 right\n\n' + profileTable('half') + '\n\n' +
        `### none: ${loadoutText(BASE_LOADOUT)}, FP ${firepower(BASE_LOADOUT).toFixed(2)} at every level\n\n` + noneTable() + '\n';
}

const germ = (tier: string, bubble: number): string => (bubble === 0 ? tier : `${tier} in a ${bubble === 2 ? 'big ' : ''}bubble`);

function levelSection({ level, target, profiles }: DevPathLevel): string {
    const spec = levelSpec(level);
    const rungs = [...new Set(PROFILES.map(p => profiles[p].rung))];
    const who = (rung: number): string => PROFILES.filter(p => profiles[p].rung === rung).join(', ');
    const kinds = new Map<string, { tier: string; bubble: number; cells: Map<number, string> }>();
    for (const rung of rungs) {
        for (const k of enemiesOf(rung, level)) {
            const key = germ(k.tier, k.bubble);
            const row = kinds.get(key) ?? { tier: k.tier, bubble: k.bubble, cells: new Map<number, string>() };
            row.cells.set(rung, k.throwers > 0 ? `${k.count} (${k.throwers} throw)` : `${k.count}`);
            kinds.set(key, row);
        }
    }
    const head = `| Germ | HP | Bubble | ${rungs.map(r => `${who(r)}: rung ${r}`).join(' | ')} |\n|---|---|---|${rungs.map(() => '---|').join('')}\n`;
    const rows = [...kinds.entries()].map(([name, k]) =>
        `| ${name} | ${ENEMY_HP[k.tier as keyof typeof ENEMY_HP]} | ${k.bubble === 0 ? '-' : BUBBLE_HP[k.bubble]} | ` +
        `${rungs.map(r => k.cells.get(r) ?? '-').join(' | ')} |`);
    return `### L${level} (target ${target} s)\n\n- Movement: ${movementLine(spec)}.\n- Attack: ${attackLine(spec)}.\n\n` +
        head + rows.join('\n') + '\n';
}

function enemySections(): string {
    return path.map(levelSection).join('\n');
}

interface BotCell { readonly cleared: number; readonly median: number; readonly livesLost: number }

const median = (sorted: readonly number[]): number =>
    sorted.length % 2 === 1 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;

function playBot(level: number, weapons: Readonly<WeaponLevels>): BotCell {
    const runs = SEEDS.map(seed => playLevel(levelWorld(level, weapons, seed), seed));
    const times = runs.filter(r => r.cleared).map(r => r.seconds).sort((a, b) => a - b);
    return { cleared: times.length, median: times.length > 0 ? median(times) : Number.NaN, livesLost: Math.max(...runs.map(r => r.livesLost)) };
}

function botText(cell: BotCell): string {
    if (cell.cleared === 0) return `fails on all ${SEEDS.length} seeds`;
    const failed = cell.cleared < SEEDS.length ? `, cleared ${cell.cleared}/${SEEDS.length}` : '';
    const lives = cell.livesLost > 0 ? `, up to ${cell.livesLost} ${cell.livesLost === 1 ? 'life' : 'lives'} lost` : '';
    return `${s1(cell.median)} s${failed}${lives}`;
}

type Measured = Readonly<Record<ProfileId, readonly BotCell[]>>;

function timesTable(measured: Measured): string {
    const head = `| L | Target | ${PROFILES.map(p => `${p}, model | ${p}, bot`).join(' | ')} |\n|---|---|${PROFILES.map(() => '---|---|').join('')}\n`;
    return head + path.map(({ level, target, profiles }, i) =>
        `| ${level} | ${target} s | ${PROFILES.map(p => `${s1(profiles[p].modelSeconds)} s | ${botText(measured[p][i])}`).join(' | ')} |`)
        .join('\n') + '\n';
}

const HEADER = `# Microbe Patrol: the development path, L1-L20

Generated from the game's real config by \`devPathTestKit.ts\` and \`devPath.test.ts\`; do not edit by hand.
To regenerate (the bot takes about a minute):

    DEV_PATH_WRITE=1 npx vitest run src/mission-control/games/invaders/devPath.test.ts

Without \`DEV_PATH_WRITE\` the test checks that the plan tables and the level sections below still match the config,
so a retune that changes them fails until this file is regenerated.

## How to read it

- One capsule a level (\`CARRIERS_EARLY\` and \`CARRIERS_LATE\` are 1), always caught. Its upgrade counts from the next
  level's start, when the game plans the rung: L1 is the base cannon for every profile.
- The reward rule is the owner's of 2026-12-01 (\`upgradeRules.ts\`): all 4 questions are asked; 0 right earns
  nothing, 1 or 2 right the base step (the Power Cannon +1, then the next step of the path), 3 or 4 right the base
  step and then a pick of the path's next 2 cards.
- **max**: every capsule answered 3 or 4 right: the base step, then the first card. All 26 steps by the start of L14.
- **half**: every capsule answered 1 or 2 right: the base step only, one step a level (max takes two).
- Until 2026-12-01, max was 4 of 4 and half 3 of 4 (a wrong first answer ended the quiz). The profiles take the same
  steps as then, so no number below moved.
- **none**: never upgrades: the base cannon.
- **FP**: the loadout's firepower score (\`firepower.ts\`). **Rung**: what \`planRung\` makes of it at that level.
- **Bullets**: the cannon bolts it takes to kill every germ of the rung, one germ a bolt: the sum of
  ceil((HP + bubble) / the bolt's power). Split, drill, rockets, lightning and laser make the real count lower.
- **Time, model**: the ladder's fit. The reference loadout (\`FP_REF\`) clears rung r in the target time T(r); the
  killing part scales with its FP over this loadout's FP, and the 1.5 s between two waves stays. No bombs, hooks or
  lost lives in it.
- **Time, bot**: the balance bot (\`balanceBotTestKit.ts\`) on the real simulation, each level played on its own with
  3 lives: the median clear time of the seeds (1-5) that cleared it, how many cleared when not all 5 did, and the most
  lives one seed lost.
- A germ "throws" when it sits in a throwing row: bombs come from rows, not tiers (design D20).
`;

function documentText(measured: Measured): string {
    return `${HEADER}\n## Times side by side\n\n${timesTable(measured)}\n## The profiles, level by level\n\n${planTables()}\n` +
        `## What each level sends\n\nThe movement and the attack belong to the level; the germs belong to the rung each ` +
        `profile plays.\n\n${enemySections()}`;
}

// ---- The checks --------------------------------------------------------------------------------------------------

describe('the development path (devPathTestKit)', () => {
    it('rests on one capsule a level', () => {
        expect([CARRIERS_EARLY, CARRIERS_LATE]).toEqual([1, 1]);
    });

    it('max gains 2 steps a level and is maxed at the start of L14; half gains 1; none stays the base cannon', () => {
        for (const { level, profiles } of path) {
            expect(steps(profiles.max.weapons), `L${level} max`).toBe(Math.min(26, 2 * (level - 1)));
            expect(steps(profiles.half.weapons), `L${level} half`).toBe(level - 1);
            expect(profiles.none.weapons, `L${level} none`).toEqual(BASE_LOADOUT);
        }
        expect(path[13].profiles.max.weapons).toEqual(MAXED);
    });

    it('each level starts with the loadout the last capsule left: the upgrade counts from the next level', () => {
        for (let i = 1; i < path.length; i++) {
            for (const p of PROFILES) expect(path[i].profiles[p].weapons).toEqual(afterCapsule(p, path[i - 1].profiles[p].weapons));
        }
    });

    it('FP never falls along a profile, and max >= half >= none at every level', () => {
        for (let i = 0; i < path.length; i++) {
            const { max, half, none } = path[i].profiles;
            expect(max.fp).toBeGreaterThanOrEqual(half.fp);
            expect(half.fp).toBeGreaterThanOrEqual(none.fp);
            if (i > 0) for (const p of PROFILES) expect(path[i].profiles[p].fp).toBeGreaterThanOrEqual(path[i - 1].profiles[p].fp);
        }
    });

    it('each profile plays the rung planRung gives its FP at that level', () => {
        for (const { level, profiles } of path) {
            for (const p of PROFILES) expect(profiles[p].rung, `L${level} ${p}`).toBe(planRung(level, firepower(profiles[p].weapons)));
        }
    });

    it('the base step and the 3-right cards are what the reward rule gives that loadout', () => {
        for (const { profiles } of path) {
            for (const p of ['max', 'half'] as ProfileId[]) {
                const { weapons, baseStep, cards } = profiles[p];
                const one = scoreUpgradeQuiz([false, false, true, false], weapons);
                const three = scoreUpgradeQuiz([false, true, true, true], weapons);
                if (baseStep === null) {
                    expect([one.kind, three.kind]).toEqual(['none', 'none']);
                    continue;
                }
                expect(one).toEqual({ kind: 'plus1', weapon: baseStep });
                if (three.kind === 'plus1-pick') expect([three.weapon, three.choices]).toEqual([baseStep, cards]);
                else expect([three, cards]).toEqual([{ kind: 'plus1', weapon: baseStep }, []]);
            }
        }
    });

    it('counts bullets by hand: ceil((HP + bubble) / bolt power), germ by germ', () => {
        expect(bulletsFor(1, 1)).toBe(10 * 2 + 10 * 1);                         // B B A A, power 1
        expect(bulletsFor(3, 3)).toBe(5 * 3 + 10 * 2 + 5 * 1);                  // C B B A, power 1.34
        expect(bulletsFor(12, 4)).toBe(5 * 2 + 5 * 10 + 15 * 2 + 2 * (5 * 4 + 5 * 3 + 15 * 2)); // D G B B B, 2 × D+1 C B B B, power 1.6
    });

    it('the model gives the reference loadout its target time at every fitted rung', () => {
        for (let rung = 1; rung <= 20; rung++) expect(modelSeconds(rung, FP_REF[rung - 1])).toBeCloseTo(targetSeconds(rung), 9);
    });

    it.skipIf(WRITE)('development-path.md still holds the plan the config gives (else: rerun with DEV_PATH_WRITE=1)', () => {
        const doc = readFileSync(DOC, 'utf8').replace(/\r\n/g, '\n');
        expect(doc).toContain(planTables());
        expect(doc).toContain(enemySections());
    });

    it.runIf(WRITE)('writes development-path.md, with the bot\'s times for every profile', () => {
        const play = (p: ProfileId): BotCell[] => path.map(({ level, profiles }) => playBot(level, profiles[p].weapons));
        const measured: Measured = { max: play('max'), half: play('half'), none: play('none') };
        writeFileSync(DOC, documentText(measured));
    }, 600_000);
});
