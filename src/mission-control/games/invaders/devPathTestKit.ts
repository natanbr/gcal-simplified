// ============================================================
// Microbe Patrol — the development path, L1-L20 (owner, 2026-11-30).
// A pure generator over the REAL config: the ladder, the level specs, the
// firepower score, planRung and the upgrade rules. It builds three
// loadout profiles level by level and what each one meets:
//  * max: every capsule answered 3 or 4 right, the base step and then
//    the FIRST card;
//  * half: every capsule answered 1 or 2 right, the base step only (1
//    step a level, max takes 2);
//  * none: the base cannon, no upgrade ever.
// One capsule a level (CARRIERS_* are 1), caught; its upgrade counts from
// the next level's start, when the session plans the rung.
// The times here are the MODEL's (modelSeconds); the bot's are measured by
// devPath.test.ts. devPathMarkdown renders development-path.md.
// Test-only: listed in TEST_SUPPORT (src/__tests__/test-kit-boundary.test.ts).
// ============================================================

import type { EnemyTier, QuizResults, WeaponId, WeaponLevels } from './types';
import { WEAPON_IDS } from './types';
import { BULLET_POWER, BUBBLE_HP, ENEMY_HP, FORMATION_COLS, FRAMES_PER_SECOND, LEVEL_CAP, WAVE_ENTRY_FRAMES } from './config';
import { levelSpec, rungSpec, type LevelSpec } from './levels';
import { FP_REF, planRung } from './levelPlan';
import { firepower } from './firepower';
import { stageOf } from './weaponTree';
import { mainStepOf } from './upgradePath';
import { applyPick, applyUpgrade, bonusChoices, scoreUpgradeQuiz } from './upgradeRules';
import { WEAPON_INFO } from './weaponInfo';

export type ProfileId = 'max' | 'half' | 'none';
export const PROFILES: readonly ProfileId[] = ['max', 'half', 'none'];
export const BASE_LOADOUT: Readonly<WeaponLevels> = { cannon: 1, split: 0, pierce: 0, missile: 0, electric: 0, laser: 0 };

/** Target clear time of table 4.5 (balance.test.ts uses the same). */
export const targetSeconds = (level: number): number => Math.min(40, 12 + 2 * (level - 1));
/** Seconds from a wave's last kill to the next wave. */
const GAP = WAVE_ENTRY_FRAMES / FRAMES_PER_SECOND;

export interface ProfileLevel {
    /** The loadout at the level's start. */
    readonly weapons: Readonly<WeaponLevels>;
    readonly fp: number;
    readonly rung: number;
    /** Cannon bolts to kill the rung one germ at a time: Σ ceil((HP + bubble) / the cannon's bolt power). */
    readonly bullets: number;
    readonly modelSeconds: number;
    /** The base step, what 1 right gives this level's capsule (null: a star capsule, everything maxed). */
    readonly baseStep: WeaponId | null;
    /** What 3 right then offers: the path's next 0-2 cards. */
    readonly cards: readonly WeaponId[];
}

export interface DevPathLevel {
    readonly level: number;
    readonly target: number;
    readonly profiles: Readonly<Record<ProfileId, ProfileLevel>>;
}

/** How max and half answer every capsule: the fewest right answers that earn their reward (one more earns the same). */
const ANSWERS: Readonly<Record<Exclude<ProfileId, 'none'>, QuizResults>> = {
    max: [true, true, true, false], // 3 right: the base step, then the pick
    half: [true, false, false, false], // 1 right: the base step alone
};

/** The loadout after one level's capsule, answered as the profile answers it. */
export function afterCapsule(profile: ProfileId, weapons: Readonly<WeaponLevels>): WeaponLevels {
    if (profile === 'none') return { ...weapons };
    const outcome = scoreUpgradeQuiz(ANSWERS[profile], weapons);
    const after = applyUpgrade(weapons, outcome);
    return outcome.kind === 'plus1-pick' ? applyPick(after, outcome.choices[0], outcome.choices) : after;
}

/** The owner's bullet estimate: every germ of the rung killed by cannon bolts alone, the bubble first. */
export function bulletsFor(rung: number, cannonLevel: number): number {
    const power = BULLET_POWER[stageOf('cannon', cannonLevel).main - 1];
    let bullets = 0;
    for (const wave of rungSpec(rung).waves) {
        for (const row of wave) bullets += FORMATION_COLS * Math.ceil((ENEMY_HP[row.tier] + BUBBLE_HP[row.bubble]) / power - 1e-9);
    }
    return bullets;
}

/** The loadout the ladder is fitted for at rung r: FP_REF to L20, then scaled by the rung's HP. */
function referenceFp(rung: number): number {
    return rung <= LEVEL_CAP ? FP_REF[rung - 1] : (FP_REF[LEVEL_CAP - 1] * rungSpec(rung).hp) / rungSpec(LEVEL_CAP).hp;
}

/**
 * The model's clear time: the reference loadout clears rung r in T(r), the gaps between its waves fixed,
 * and the killing part scales with reference FP / FP. It knows nothing of bombs, hooks or lost lives.
 */
export function modelSeconds(rung: number, fp: number): number {
    const gaps = GAP * (rungSpec(rung).waves.length - 1);
    return gaps + ((targetSeconds(rung) - gaps) * referenceFp(rung)) / fp;
}

function profileLevel(level: number, weapons: Readonly<WeaponLevels>): ProfileLevel {
    const fp = firepower(weapons);
    const rung = planRung(level, fp);
    return {
        weapons, fp, rung,
        bullets: bulletsFor(rung, weapons.cannon),
        modelSeconds: modelSeconds(rung, fp),
        baseStep: mainStepOf(weapons),
        cards: bonusChoices(weapons),
    };
}

/** L1 ... `last`, each profile starting on the base cannon. */
export function devPath(last = LEVEL_CAP): DevPathLevel[] {
    const loadouts: Record<ProfileId, Readonly<WeaponLevels>> = { max: BASE_LOADOUT, half: BASE_LOADOUT, none: BASE_LOADOUT };
    const levels: DevPathLevel[] = [];
    for (let level = 1; level <= last; level++) {
        const profiles = {
            max: profileLevel(level, loadouts.max),
            half: profileLevel(level, loadouts.half),
            none: profileLevel(level, loadouts.none),
        };
        levels.push({ level, target: targetSeconds(level), profiles });
        for (const p of PROFILES) loadouts[p] = afterCapsule(p, loadouts[p]);
    }
    return levels;
}

// ---- What the child meets --------------------------------------------------------------------------------------

export interface EnemyKind {
    readonly tier: EnemyTier;
    readonly bubble: number;
    readonly count: number;
    /** Of `count`, the germs in a row that throws at this level. */
    readonly throwers: number;
}

/** The rung's germs by tier and bubble, in ladder order, with how many sit in a throwing row at `level`. */
export function enemiesOf(rung: number, level: number): EnemyKind[] {
    const rows = levelSpec(level).bomberRows;
    const kinds: { tier: EnemyTier; bubble: number; count: number; throwers: number }[] = [];
    for (const wave of rungSpec(rung).waves) {
        wave.forEach((row, index) => {
            let kind = kinds.find(k => k.tier === row.tier && k.bubble === row.bubble);
            if (kind === undefined) {
                kind = { tier: row.tier, bubble: row.bubble, count: 0, throwers: 0 };
                kinds.push(kind);
            }
            kind.count += FORMATION_COLS;
            if (rows[index] !== null) kind.throwers += FORMATION_COLS;
        });
    }
    return kinds;
}

const secs = (frames: number): string => (frames / FRAMES_PER_SECOND).toFixed(1);
const ROW_NAMES = ['the top row', 'the second row', 'the third row', 'the fourth row', 'the fifth row'] as const;

/** How the level's waves move: the same for every rung. */
export function movementLine(spec: LevelSpec): string {
    if (spec.flight === null) return 'static: the formation stands still, no flight, no hook';
    const f = spec.flight;
    const down = spec.descendStep > 0 ? `, steps down ${spec.descendStep} px at each turn` : '';
    return `each wave flies in on a loop (${f.loops.join(', ')}; ${f.laps} lap${f.laps > 1 ? 's' : ''} at ${f.pathSpeed} px/frame), ` +
        `then sways ${spec.swaySpeed.toFixed(2)} px/frame${down}; after each ${secs(f.diveFrames)} s of calm one row dives ` +
        `down a wall on the hook at ${f.hookSpeed} px/frame`;
}

/** What the level throws: rows, not tiers (D20). */
export function attackLine(spec: LevelSpec): string {
    const throwing = spec.bomberRows.map((kind, row) => (kind === null ? '' : `${ROW_NAMES[row]} ${kind === 'toxin' ? 'throws toxin' : 'drops'}`))
        .filter(text => text !== '');
    if (throwing.length === 0) return 'no bombs';
    const aimed = spec.aimedDrops ? ' (aimed at the ship)' : '';
    return `${throwing.join(', ')}${aimed}; each thrower every ${secs(spec.bombIntervalMin)}-${secs(spec.bombIntervalMax)} s, ` +
        `falling ${spec.bombSpeed.toFixed(1)} px/frame`;
}

// ---- Words ---------------------------------------------------------------------------------------------------

const SHORT: Readonly<Record<WeaponId, string>> = {
    cannon: 'Cannon', split: 'Split', pierce: 'Drill', missile: 'Rockets', electric: 'Lightning', laser: 'Laser',
};

/** "Cannon 6, Drill 2, Rockets 2": the weapons owned, in WEAPON_IDS order. */
export function loadoutText(weapons: Readonly<WeaponLevels>): string {
    return WEAPON_IDS.filter(id => weapons[id] > 0).map(id => `${SHORT[id]} ${weapons[id]}`).join(', ');
}

/** "Drill Shot 1": the weapon at the level the +1 takes it to. */
export function stepName(weapons: Readonly<WeaponLevels>, weapon: WeaponId | null): string {
    return weapon === null ? 'star (bonus points)' : `${WEAPON_INFO[weapon].name} ${weapons[weapon] + 1}`;
}

/** The pick's cards (3 right), each at the level it would take its weapon to after the +1. */
export function cardsText(weapons: Readonly<WeaponLevels>, p: ProfileLevel): string {
    if (p.cards.length === 0) return 'no card';
    const after = p.baseStep === null ? weapons : applyUpgrade(weapons, { kind: 'plus1', weapon: p.baseStep });
    return p.cards.map(id => `${WEAPON_INFO[id].name} ${after[id] + 1}`).join(' or ');
}
