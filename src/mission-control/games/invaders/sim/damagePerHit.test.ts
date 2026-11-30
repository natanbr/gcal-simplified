// What one hit does, on the real sim (review-brief-v2 7.4):
//  * B10: a weapon's damage per hit never falls when that weapon is upgraded.
//    v3 broke it twice (rockets 2 -> 1.9, a second laser beam at 0.63 of the
//    pulse); v4 keeps the damage and lets the volley rate absorb the share.
//  * The v4 cannon's hits to kill each tier (table 7.4.2): tier HP and
//    bubbles never change (B6), so this table is what the child feels.
import { describe, it, expect } from 'vitest';
import { ENEMY_TIERS, WEAPON_IDS, type EnemyTier, type WeaponId } from '../types';
import { ENEMY_HP, LASER_TTL } from '../config';
import { weaponMax } from '../weaponTree';
import { dropBullets, emptyWorld, put, spawnedDuring, taken, tick } from '../__tests__/weaponRig';

const FRAMES = 400;   // long enough for every weapon to fire at least once (the slowest, 2 laser beams, first at 181)

const BOLT_FAMILY: readonly WeaponId[] = ['cannon', 'split', 'pierce'];

/** The smallest damage one hit of `id` at `level` deals: a bolt, a rocket, a beam's pulse or a zap. */
function damagePerHit(id: WeaponId, level: number): number {
    const world = emptyWorld({ [id]: level });
    // A column above the nose for the lightning to strike: the strike and every jump hit a different germ.
    const column = [600, 510, 420, 330].map((y, i) => put(world, i, 300, y));
    for (const e of column) e.targetable = id === 'electric';
    let least = Number.POSITIVE_INFINITY;
    for (let i = 0; i < FRAMES; i++) {
        const fresh = spawnedDuring(world, () => tick(world));
        for (const s of fresh) {
            const own = id === 'missile' ? s.kind === 'missile' : BOLT_FAMILY.includes(id) && s.kind === 'bullet';
            if (own) least = Math.min(least, s.damage);
        }
        for (const beam of world.beams) if (beam.active && beam.ttl === LASER_TTL) least = Math.min(least, beam.damage * LASER_TTL);
        if (id !== 'electric') continue;
        dropBullets(world);   // the cannon's bolts are gone before they reach the column: only the zap hurts it
        if (world.arcs.some(a => a.active)) break;
    }
    if (id === 'electric') for (const e of column) if (taken(e) > 0) least = Math.min(least, taken(e));
    return least;
}

describe('B10 — no weapon hits softer after its own upgrade', () => {
    it.each(WEAPON_IDS)('%s: the damage of one hit never falls from one level to the next', id => {
        const byLevel = Array.from({ length: weaponMax(id) }, (_, i) => damagePerHit(id, i + 1));
        for (const d of byLevel) expect(Number.isFinite(d) && d > 0, `${id}: ${byLevel.join(', ')}`).toBe(true);
        for (let i = 1; i < byLevel.length; i++) {
            expect(byLevel[i], `${id} level ${i + 1} after ${i}: ${byLevel.join(', ')}`).toBeGreaterThanOrEqual(byLevel[i - 1] - 1e-9);
        }
    });

    it('the numbers: rockets 1.5 at every level, laser pulse 1/1.3/1.3/1.6/1.6 per beam, lightning 1/1/1.5/1.5/1.5', () => {
        expect([1, 2, 3, 4, 5].map(l => damagePerHit('missile', l))).toEqual([1.5, 1.5, 1.5, 1.5, 1.5]);
        [1, 1.3, 1.3, 1.6, 1.6].forEach((want, i) => expect(damagePerHit('laser', i + 1), `laser ${i + 1}`).toBeCloseTo(want, 9));
        [1, 1, 1.5, 1.5, 1.5].forEach((want, i) => expect(damagePerHit('electric', i + 1), `electric ${i + 1}`).toBeCloseTo(want, 9));
        expect([1, 2, 3, 4, 5, 6].map(l => damagePerHit('cannon', l))).toEqual([1, 1, 1.34, 1.6, 1.6, 2]);
    });
});

/** Table 7.4.2: hits to kill each tier, by cannon level 1-6 (bolts, split bolts and drill bolts alike). */
const HITS_TO_KILL: Readonly<Record<EnemyTier, readonly number[]>> = {
    A: [1, 1, 1, 1, 1, 1],
    B: [2, 2, 2, 2, 2, 1],
    C: [4, 4, 3, 3, 3, 2],
    D: [3, 3, 3, 2, 2, 2],
    E: [8, 8, 6, 5, 5, 4],
    G: [16, 16, 12, 10, 10, 8],
};

/** Bolts of the cannon at `cannon` that land on a germ of `tier` (its real HP, no bubble) until it dies. */
function boltsToKill(cannon: number, tier: EnemyTier): number {
    const world = emptyWorld({ cannon });
    const germ = put(world, 0, 300, 400, tier);
    germ.hp = ENEMY_HP[tier];
    germ.maxHp = ENEMY_HP[tier];
    let hits = 0;
    let before = germ.hp;
    for (let i = 0; i < 2000 && germ.active; i++) {
        tick(world);
        if (germ.hp < before) hits++;
        before = germ.hp;
    }
    expect(germ.active, `cannon ${cannon} tier ${tier}: still alive`).toBe(false);
    return hits;
}

describe('the v4 cannon\'s hits to kill (table 7.4.2)', () => {
    it('holds for every tier at every cannon level: the count changes only at cannon 3, 4 and 6', () => {
        for (const tier of ENEMY_TIERS) {
            const hits = [1, 2, 3, 4, 5, 6].map(cannon => boltsToKill(cannon, tier));
            expect(hits, `tier ${tier}`).toEqual(HITS_TO_KILL[tier]);
        }
    });

    it('covers every tier, and a bigger tier never dies in fewer hits than its HP over the strongest bolt', () => {
        expect(Object.keys(HITS_TO_KILL).sort()).toEqual([...ENEMY_TIERS].sort());
        for (const tier of ENEMY_TIERS) expect(HITS_TO_KILL[tier][5]).toBe(Math.ceil(ENEMY_HP[tier] / 2));
    });
});
